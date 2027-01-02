"""Metadata-only client for the documented E-Hentai API."""
from __future__ import annotations
from datetime import datetime, timezone
import requests

API_URL="https://api.e-hentai.org/api.php"
class AccessRestricted(RuntimeError):
    pass

def chunks(items, size=25):
    if not 1 <= size <= 25:
        raise ValueError("E-Hentai gdata batch size must be between 1 and 25")
    for i in range(0,len(items),size):
        yield items[i:i+size]

def parse_gallery_url(url):
    from ehentai_discovery import canonical_gallery_url
    canonical=canonical_gallery_url(url)
    if not canonical:
        raise ValueError(f"Invalid E-Hentai gallery URL: {url}")
    parts=canonical.rstrip("/").split("/")
    return [int(parts[-2]),parts[-1]]

def extract_artist(tags):
    artists=[]
    for tag in tags or []:
        if isinstance(tag,str) and tag.startswith("artist:"):
            name=tag.split(":",1)[1].strip()
            if name and name not in artists:
                artists.append(name)
    return ", ".join(artists) or None

def _optional_number(value, cast):
    """Parse optional API numeric fields without aborting an entire batch."""
    if value in (None, ""):
        return None
    try:
        return cast(value)
    except (TypeError, ValueError, OverflowError):
        return None

def normalize_gallery(g):
    gid=str(g["gid"])
    token=str(g["token"])
    posted=g.get("posted")
    return {
      "gid":gid,"token":token,"title":g.get("title") or f"Gallery {gid}",
      "title_jpn":g.get("title_jpn") or None,"artist":extract_artist(g.get("tags")),
      "uploader":g.get("uploader") or None,"category":g.get("category") or None,
      "posted_at":_optional_number(posted, int),
      "page_count":_optional_number(g.get("filecount"), int),
      "file_size_bytes":None,"rating":_optional_number(g.get("rating"), float),
      "tags_json":__import__("json").dumps(g.get("tags") or [],ensure_ascii=False),
      "source_url":f"https://e-hentai.org/g/{gid}/{token}/"
    }

def split_by_date_window(records, start_unix):
    """Separate in-window, older, and undated records without dropping audit evidence."""
    included, older, undated = [], [], []
    for record in records:
        posted = record.get("posted_at")
        if posted is None:
            undated.append(record)
        elif int(posted) >= int(start_unix):
            included.append(record)
        else:
            older.append(record)
    return {"in_window": included, "older_than_window": older, "undated": undated}


def fetch_metadata(gid_tokens, session=None, timeout=20):
    if not gid_tokens:
        return []
    if len(gid_tokens)>25:
        raise ValueError("Maximum 25 galleries per gdata request")
    client=session or requests.Session()
    response=client.post(API_URL,json={"method":"gdata","gidlist":gid_tokens,"namespace":1},timeout=timeout)
    if response.status_code in (403,429,503,509):
        raise AccessRestricted(f"E-Hentai API restricted (HTTP {response.status_code}); stop without retry evasion.")
    response.raise_for_status()
    payload=response.json()
    if payload.get("error"):
        raise RuntimeError(str(payload["error"]))
    return [normalize_gallery(g) for g in payload.get("gmetadata",[]) if g.get("gid") is not None]

def import_urls(urls, session=None, batch_size=25, timeout=20):
    pairs=[]
    for url in urls:
        pair=parse_gallery_url(url)
        if pair not in pairs:
            pairs.append(pair)
    output=[]
    for batch in chunks(pairs,batch_size):
        output.extend(fetch_metadata(batch,session=session,timeout=timeout))
    return output

def coverage_audit(discovery, date_buckets):
    """Return a conservative audit; pagination exhaustion never proves historical completeness."""
    in_window = date_buckets.get("in_window", [])
    older = date_buckets.get("older_than_window", [])
    undated = date_buckets.get("undated", [])
    exhausted = bool(getattr(discovery, "pagination_exhausted", False))
    return {
        "status": "pagination_exhausted_unverified" if exhausted else "partial",
        "pages_read": int(getattr(discovery, "pages_read", 0)),
        "pagination_exhausted": exhausted,
        "resume_url": getattr(discovery, "next_url", None),
        "in_window_count": len(in_window),
        "older_than_window_count": len(older),
        "undated_count": len(undated),
        "historical_complete": False,
        "limitations": [
            "Listing selectors and pagination have not been validated against current live E-Hentai HTML.",
            "Pagination exhaustion alone does not prove that every gallery in the date window was discoverable.",
            "Undated metadata cannot be assigned confidently to the requested date window."
        ]
    }


def _load_checkpoint(path):
    """Load a resumable metadata checkpoint; an absent file starts a fresh run."""
    import json
    from pathlib import Path
    target = Path(path)
    if not target.exists():
        return {"completed_pairs": [], "records": {}, "missing_pairs": []}
    try:
        data = json.loads(target.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise ValueError("Checkpoint is not valid UTF-8 JSON") from exc
    if not isinstance(data, dict):
        raise ValueError("Checkpoint must contain a JSON object")
    for key in ("completed_pairs", "records", "missing_pairs"):
        if key not in data:
            data[key] = [] if key != "records" else {}
    if (not isinstance(data["completed_pairs"], list)
            or not isinstance(data["records"], dict)
            or not isinstance(data["missing_pairs"], list)):
        raise ValueError("Checkpoint has an invalid structure")

    for field in ("completed_pairs", "missing_pairs"):
        for pair in data[field]:
            if (not isinstance(pair, list) or len(pair) != 2
                    or any(not isinstance(value, str) or not value.strip() for value in pair)):
                raise ValueError(f"Checkpoint {field} contains an invalid gallery pair")

    for gid, item in data["records"].items():
        if (not isinstance(gid, str) or not gid.strip() or not isinstance(item, dict)
                or str(item.get("gid", "")) != gid
                or not isinstance(item.get("token"), str) or not item["token"].strip()):
            raise ValueError("Checkpoint records contain an invalid gallery record")

    audit = data.get("audit", {})
    if not isinstance(audit, dict):
        raise ValueError("Checkpoint audit must be an object")
    for key in ("token_mismatches", "restricted_batches"):
        value = audit.get(key, 0)
        if isinstance(value, bool) or not isinstance(value, int) or value < 0:
            raise ValueError(f"Checkpoint audit counter {key} must be a non-negative integer")
    data["audit"] = audit
    return data


def _save_checkpoint(path, data):
    """Atomically replace the checkpoint so an interrupted write won't corrupt it."""
    import json
    import os
    from pathlib import Path
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_name(target.name + ".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, sort_keys=True, indent=2), encoding="utf-8")
    os.replace(temporary, target)


def import_urls_resumable(urls, checkpoint_path, session=None, batch_size=25, timeout=20):
    """Import metadata in API batches and persist progress after each successful batch.

    Restricted responses stop the run and preserve the checkpoint. The function
    never retries a restricted request or attempts to evade access controls.
    """
    pairs = []
    for url in urls:
        pair = parse_gallery_url(url)
        if pair not in pairs:
            pairs.append(pair)

    # A gallery ID identifies one current token. Reject conflicting input tokens
    # rather than allowing one response to overwrite another in the checkpoint.
    tokens_by_gid = {}
    for gid, token in pairs:
        previous = tokens_by_gid.setdefault(str(gid), str(token))
        if previous != str(token):
            raise ValueError(f"Conflicting gallery tokens supplied for gid {gid}")

    state = _load_checkpoint(checkpoint_path)
    completed = {tuple(str(v) for v in x) for x in state["completed_pairs"]}
    records = state["records"]
    missing = {tuple(str(v) for v in x) for x in state["missing_pairs"]}
    requested = {(str(gid), str(token)) for gid, token in pairs}
    # Keep checkpoint results scoped to this input set; stale records from an
    # earlier, broader import must not appear in the current export.
    records = {
        str(gid): item for gid, item in records.items()
        if (str(item.get("gid", gid)), str(item.get("token", ""))) in requested
    }
    missing.intersection_update(requested)
    completed.intersection_update(requested)
    pending = [pair for pair in pairs if (str(pair[0]), str(pair[1])) not in completed]

    audit = state.get("audit", {})
    audit = {
        "requested_pairs": len(pairs),
        "completed_pairs": len(completed),
        "returned_records": len(records),
        "missing_pairs": len(missing),
        "token_mismatches": int(audit.get("token_mismatches", 0)),
        "restricted_batches": int(audit.get("restricted_batches", 0)),
    }
    processed = 0
    for batch in chunks(pending, batch_size):
        try:
            returned = fetch_metadata(batch, session=session, timeout=timeout)
        except AccessRestricted as exc:
            audit["restricted_batches"] += 1
            state.update({
                "completed_pairs": [list(x) for x in sorted(completed)],
                "records": records,
                "missing_pairs": [list(x) for x in sorted(missing)],
                "audit": audit,
            })
            _save_checkpoint(checkpoint_path, state)
            return {
                "status": "restricted",
                "records": list(records.values()),
                "missing_pairs": [list(x) for x in sorted(missing)],
                "remaining_pairs": len(pending) - processed,
                "audit": audit,
                "message": str(exc),
            }

        returned_by_gid = {str(item["gid"]): item for item in returned}
        for gid, token in batch:
            key = (str(gid), str(token))
            item = returned_by_gid.get(str(gid))
            if item is None or str(item.get("token")) != str(token):
                # A gid alone is not enough: reject stale or mismatched gallery tokens.
                missing.add(key)
                if item is not None:
                    audit["token_mismatches"] += 1
            else:
                records[str(gid)] = item
                missing.discard(key)
            completed.add(key)
        audit.update({
            "completed_pairs": len(completed),
            "returned_records": len(records),
            "missing_pairs": len(missing),
        })
        state.update({
            "completed_pairs": [list(x) for x in sorted(completed)],
            "records": records,
            "missing_pairs": [list(x) for x in sorted(missing)],
            "audit": audit,
        })
        _save_checkpoint(checkpoint_path, state)
        processed += len(batch)

    return {
        "status": "completed",
        "records": list(records.values()),
        "missing_pairs": [list(x) for x in sorted(missing)],
        "remaining_pairs": 0,
        "audit": audit,
        "message": None,
    }
