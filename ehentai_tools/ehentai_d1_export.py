"""Generate parameterized D1 SQL statements from metadata JSON; no network writes."""
import json, hashlib, time, re

COLUMNS=("gid","token","title","title_jpn","artist","uploader","category","posted_at","page_count","file_size_bytes","rating","tags_json","source_url","metadata_hash","content_version","permission_status","permission_reference","sync_status","first_seen_at","last_checked_at","updated_at","source_attribution","access_scope")

def export_sql(records, now=None):
    now=int(now if now is not None else time.time())
    statements=[]
    seen_gids = {}
    for item in records:
        if not isinstance(item, dict):
            raise ValueError("Each export record must be an object")
        gid = str(item.get("gid") or "").strip()
        token = str(item.get("token") or "").strip()
        title = str(item.get("title") or "").strip()
        source_url = str(item.get("source_url") or "").strip()
        if not gid or not token or not title or not source_url:
            raise ValueError("Export record requires gid, token, title, and source_url")
        if not gid.isdigit():
            raise ValueError("Export record requires a numeric gid")
        if not re.fullmatch(r"[0-9a-fA-F]+", token):
            raise ValueError("Export record requires a hexadecimal token")
        if gid in seen_gids:
            if seen_gids[gid] != token:
                raise ValueError(f"Conflicting gallery tokens for gid {gid}")
            raise ValueError(f"Duplicate gallery record for gid {gid}")
        expected_url = f"https://e-hentai.org/g/{gid}/{token}/"
        if source_url != expected_url:
            raise ValueError(f"source_url does not match gallery identity for gid {gid}")
        seen_gids[gid] = token
        row={k:item.get(k) for k in COLUMNS}
        row.update({"permission_status":"unverified","permission_reference":None,"sync_status":"metadata_only","first_seen_at":now,"last_checked_at":now,"updated_at":now,"source_attribution":"E-Hentai","access_scope":"private"})
        row["metadata_hash"]=hashlib.sha256(json.dumps(item,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
        columns=",".join(COLUMNS)
        placeholders=",".join("?" for _ in COLUMNS)
        updates=",".join(f"{c}=excluded.{c}" for c in COLUMNS if c not in ("gid","first_seen_at","permission_status","permission_reference","sync_status","source_attribution","access_scope"))
        sql=f"INSERT INTO eh_galleries ({columns}) VALUES ({placeholders}) ON CONFLICT(gid) DO UPDATE SET {updates};"
        statements.append({"sql":sql,"params":[row[c] for c in COLUMNS]})
    return statements

def write_jsonl(records,path):
    """Write a complete JSONL export atomically, preserving any prior good file."""
    import os
    from pathlib import Path
    target=Path(path)
    target.parent.mkdir(parents=True,exist_ok=True)
    temporary=target.with_name(target.name+".tmp")
    try:
        with open(temporary,"w",encoding="utf-8") as f:
            for record in export_sql(records):
                f.write(json.dumps(record,ensure_ascii=False)+chr(10))
            f.flush()
            os.fsync(f.fileno())
        os.replace(temporary,target)
    finally:
        if temporary.exists():
            temporary.unlink()
