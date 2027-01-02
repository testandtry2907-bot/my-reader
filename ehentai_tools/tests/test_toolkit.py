import json, sqlite3, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from ehentai_discovery import canonical_gallery_url, parse_listing, discover
from ehentai_metadata_importer import chunks, extract_artist, normalize_gallery, split_by_date_window, coverage_audit
from ehentai_im_matcher import match_candidate
from ehentai_d1_export import export_sql

def test_canonical_url_rejects_other_hosts():
    assert canonical_gallery_url("https://e-hentai.org/g/123/abcdef/")=="https://e-hentai.org/g/123/abcdef/"
    assert canonical_gallery_url("https://evil.example/g/123/abcdef/") is None

def test_listing_extracts_gallery_and_next():
    html='<a href="/g/12/abcdef/">gallery</a><a id="dnext" href="?p=1">Next</a>'
    urls,nxt=parse_listing(html)
    assert urls==["https://e-hentai.org/g/12/abcdef/"]
    assert nxt=="https://e-hentai.org/?p=1"

def test_chunks_obey_api_limit():
    assert [len(x) for x in chunks(list(range(51)),25)]==[25,25,1]

def test_artist_only_uses_artist_namespace():
    assert extract_artist(["group:Circle","artist:Name"])=="Name"
    assert extract_artist(["group:Circle"]) is None

def test_normalize_gallery_shape():
    g=normalize_gallery({"gid":7,"token":"abc","title":"T","posted":100,"filecount":"4","rating":"4.5","tags":["artist:X"]})
    assert g["gid"]=="7" and g["page_count"]==4 and g["artist"]=="X"
    assert g["source_url"]=="https://e-hentai.org/g/7/abc/"

def test_matcher_is_report_only_and_source_scoped():
    eh={"title":"A Valid Title","artist":"Artist","page_count":8}
    ims=[{"source":"other.site","title":"A Valid Title","artist":"Artist","page_count":8},
         {"source":"imhentai.xxx","title":"A Valid Title","artist":"Artist","page_count":8}]
    result=match_candidate(eh,ims)
    assert result["status"]=="strong_candidate"
    assert result["auto_merge_allowed"] is False

def test_export_uses_existing_schema_and_preserves_user_fields():
    item=normalize_gallery({"gid":7,"token":"abc","title":"T","posted":100,"filecount":"4","tags":[]})
    exported=export_sql([item],now=123)[0]
    db=sqlite3.connect(":memory:")
    root=Path(__file__).resolve().parents[2]
    db.executescript((root/"migrations/0001_ehentai_catalog.sql").read_text())
    db.executescript((root/"migrations/0002_ehentai_provenance.sql").read_text())
    db.execute(exported["sql"],exported["params"])
    db.execute("UPDATE eh_galleries SET permission_status='licensed', permission_reference='proof', sync_status='paused' WHERE gid='7'")
    db.execute(exported["sql"],exported["params"])
    row=db.execute("SELECT permission_status,permission_reference,sync_status,first_seen_at,source_attribution,access_scope FROM eh_galleries WHERE gid='7'").fetchone()
    assert row==("licensed","proof","paused",123,"E-Hentai","private")

def test_export_has_no_unmigrated_cover_column():
    item=normalize_gallery({"gid":7,"token":"abc","title":"T","tags":[]})
    sql=export_sql([item])[0]["sql"]
    assert "cover_image_url" not in sql

def test_date_window_keeps_older_and_undated_records_visible():
    records=[
        {"gid":"1","posted_at":200},
        {"gid":"2","posted_at":99},
        {"gid":"3","posted_at":None},
    ]
    result=split_by_date_window(records,100)
    assert [x["gid"] for x in result["in_window"]]==["1"]
    assert [x["gid"] for x in result["older_than_window"]]==["2"]
    assert [x["gid"] for x in result["undated"]]==["3"]

def test_discovery_page_cap_returns_resume_cursor():
    pages = {
        "https://e-hentai.org/?page=1": '<a href="/g/1/aaaaaa/">one</a><a id="dnext" href="/?page=2">Next</a>',
        "https://e-hentai.org/?page=2": '<a href="/g/2/bbbbbb/">two</a><a id="dnext" href="/?page=3">Next</a>',
    }
    result = discover(
        "https://e-hentai.org/?page=1",
        __import__("datetime").datetime(2025, 1, 2, tzinfo=__import__("datetime").timezone.utc),
        max_pages=2,
        fetcher=lambda url: pages[url],
    )
    assert result.pages_read == 2
    assert result.next_url == "https://e-hentai.org/?page=3"
    assert result.pagination_exhausted is False
    assert result.reached_date_boundary is False
    assert len(result.gallery_urls) == 2

def test_discovery_stops_on_repeated_pagination_url():
    html = '<a href="/g/1/aaaaaa/">one</a><a id="dnext" href="/?page=1">Next</a>'
    result = discover(
        "https://e-hentai.org/?page=1",
        __import__("datetime").datetime(2025, 1, 2, tzinfo=__import__("datetime").timezone.utc),
        max_pages=5,
        fetcher=lambda url: html,
    )
    assert result.pages_read == 1
    assert result.pagination_exhausted is False
    assert result.next_url is None

def test_listing_rejects_external_next_link():
    html = '<a href="/g/12/abcdef/">gallery</a><a id="dnext" href="https://example.com/next">Next</a>'
    urls, nxt = parse_listing(html)
    assert urls == ["https://e-hentai.org/g/12/abcdef/"]
    assert nxt is None

def test_matcher_marks_duplicate_candidates_ambiguous():
    eh = {"title": "A Valid Title", "artist": "Artist", "page_count": 8}
    ims = [
        {"source": "imhentai.xxx", "title": "A Valid Title", "artist": "Artist", "page_count": 8},
        {"source": "imhentai.xxx", "title": "A Valid Title", "artist": "Artist", "page_count": 8},
    ]
    result = match_candidate(eh, ims)
    assert result["status"] == "ambiguous_or_mismatched"
    assert result["candidate"] is None
    assert result["auto_merge_allowed"] is False

def test_matcher_rejects_page_count_mismatch():
    eh = {"title": "A Valid Title", "artist": "Artist", "page_count": 8}
    ims = [{"source": "imhentai.xxx", "title": "A Valid Title", "artist": "Artist", "page_count": 9}]
    result = match_candidate(eh, ims)
    assert result["status"] == "ambiguous_or_mismatched"
    assert result["auto_merge_allowed"] is False

def test_discovery_requires_timezone_aware_cutoff():
    import pytest
    with pytest.raises(ValueError, match="timezone-aware"):
        discover("https://e-hentai.org/", __import__("datetime").datetime(2025, 1, 2), fetcher=lambda url: "")

def test_metadata_api_stops_on_rate_limit_without_retry():
    import pytest
    from ehentai_metadata_importer import fetch_metadata, AccessRestricted

    class Response:
        status_code = 429
        def raise_for_status(self):
            raise AssertionError("must stop before generic status handling")

    class Session:
        calls = 0
        def post(self, *args, **kwargs):
            self.calls += 1
            return Response()

    session = Session()
    with pytest.raises(AccessRestricted, match="stop without retry evasion"):
        fetch_metadata([[1, "abcdef"]], session=session)
    assert session.calls == 1

def test_coverage_audit_never_claims_historical_completeness():
    from types import SimpleNamespace
    discovery = SimpleNamespace(
        pages_read=4,
        pagination_exhausted=True,
        next_url=None,
    )
    buckets = {
        "in_window": [{"gid": "1"}],
        "older_than_window": [{"gid": "2"}],
        "undated": [{"gid": "3"}],
    }
    report = coverage_audit(discovery, buckets)
    assert report["status"] == "pagination_exhausted_unverified"
    assert report["pagination_exhausted"] is True
    assert report["in_window_count"] == 1
    assert report["older_than_window_count"] == 1
    assert report["undated_count"] == 1
    assert report["historical_complete"] is False
    assert report["resume_url"] is None

def test_coverage_audit_keeps_resume_url_when_partial():
    from types import SimpleNamespace
    discovery = SimpleNamespace(
        pages_read=50,
        pagination_exhausted=False,
        next_url="https://e-hentai.org/?page=51",
    )
    report = coverage_audit(discovery, {"in_window": [], "older_than_window": [], "undated": []})
    assert report["status"] == "partial"
    assert report["resume_url"] == "https://e-hentai.org/?page=51"
    assert report["historical_complete"] is False


def test_resumable_import_saves_progress_and_resumes(tmp_path):
    from ehentai_metadata_importer import import_urls_resumable

    class Response:
        def __init__(self, status, payload=None):
            self.status_code = status
            self.payload = payload or {}
        def raise_for_status(self):
            if self.status_code >= 400:
                raise RuntimeError("HTTP error")
        def json(self):
            return self.payload

    class FirstSession:
        def __init__(self):
            self.calls = 0
        def post(self, *args, **kwargs):
            self.calls += 1
            if self.calls == 1:
                return Response(200, {"gmetadata": [
                    {"gid": 1, "token": "aaaaaa", "title": "One", "tags": []}
                ]})
            return Response(429)

    urls = [
        "https://e-hentai.org/g/1/aaaaaa/",
        "https://e-hentai.org/g/2/bbbbbb/",
    ]
    checkpoint = tmp_path / "state" / "import.json"
    first = import_urls_resumable(urls, checkpoint, session=FirstSession(), batch_size=1)
    assert first["status"] == "restricted"
    assert len(first["records"]) == 1
    assert first["remaining_pairs"] == 1
    saved = json.loads(checkpoint.read_text(encoding="utf-8"))
    assert saved["completed_pairs"] == [["1", "aaaaaa"]]

    class ResumeSession:
        calls = 0
        def post(self, *args, **kwargs):
            self.calls += 1
            assert self.calls == 1
            return Response(200, {"gmetadata": [
                {"gid": 2, "token": "bbbbbb", "title": "Two", "tags": []}
            ]})

    resumed_session = ResumeSession()
    second = import_urls_resumable(urls, checkpoint, session=resumed_session, batch_size=1)
    assert second["status"] == "completed"
    assert [x["gid"] for x in second["records"]] == ["1", "2"]
    assert second["remaining_pairs"] == 0
    assert resumed_session.calls == 1


def test_normalize_gallery_tolerates_malformed_optional_numbers():
    item = normalize_gallery({
        "gid": 8, "token": "abcdef", "posted": "unknown",
        "filecount": "many", "rating": "not-a-rating", "tags": []
    })
    assert item["posted_at"] is None
    assert item["page_count"] is None
    assert item["rating"] is None


def test_resumable_import_rejects_mismatched_gallery_token(tmp_path):
    from ehentai_metadata_importer import import_urls_resumable

    class Response:
        status_code = 200
        def raise_for_status(self): pass
        def json(self):
            return {"gmetadata": [
                {"gid": 9, "token": "c0ffee", "title": "Wrong gallery", "tags": []}
            ]}

    class Session:
        def post(self, *args, **kwargs): return Response()

    result = import_urls_resumable(
        ["https://e-hentai.org/g/9/deadbeef/"],
        tmp_path / "checkpoint.json",
        session=Session()
    )
    assert result["records"] == []
    assert result["missing_pairs"] == [["9", "deadbeef"]]


def test_jsonl_export_replaces_file_with_complete_output(tmp_path):
    from ehentai_d1_export import write_jsonl
    path = tmp_path / "nested" / "export.jsonl"
    path.parent.mkdir()
    path.write_text("old content", encoding="utf-8")
    item = normalize_gallery({"gid": 10, "token": "abcdef", "title": "T", "tags": []})
    write_jsonl([item], path)
    lines = path.read_text(encoding="utf-8").splitlines()
    assert len(lines) == 1
    assert json.loads(lines[0])["params"][0] == "10"
    assert not path.with_name(path.name + ".tmp").exists()


def test_matcher_requires_exact_imhentai_source_identifier():
    eh = {"title": "A Valid Title", "artist": "Artist", "page_count": 8}
    records = [
        {"source": "imhentai xxx", "title": "A Valid Title", "artist": "Artist", "page_count": 8},
        {"source": "other.imhentai.xxx", "title": "A Valid Title", "artist": "Artist", "page_count": 8},
    ]
    result = match_candidate(eh, records)
    assert result["status"] == "no_match"
    assert result["candidate"] is None


def test_matcher_handles_malformed_page_count_without_crashing():
    eh = {"title": "A Valid Title", "artist": "Artist", "page_count": 8}
    records = [{
        "source": "imhentai.xxx", "title": "A Valid Title",
        "artist": "Artist", "page_count": "unknown"
    }]
    result = match_candidate(eh, records)
    assert result["status"] == "ambiguous_or_mismatched"
    assert result["auto_merge_allowed"] is False


def test_resumable_import_rejects_conflicting_tokens_for_same_gid(tmp_path):
    import pytest
    from ehentai_metadata_importer import import_urls_resumable

    with pytest.raises(ValueError, match="Conflicting gallery tokens"):
        import_urls_resumable([
            "https://e-hentai.org/g/11/aaaaaa/",
            "https://e-hentai.org/g/11/bbbbbb/",
        ], tmp_path / "checkpoint.json")


def test_resumable_import_scopes_old_checkpoint_records_and_reports_audit(tmp_path):
    from ehentai_metadata_importer import import_urls_resumable

    checkpoint = tmp_path / "checkpoint.json"
    checkpoint.write_text(json.dumps({
        "completed_pairs": [["1", "aaaaaa"], ["2", "bbbbbb"]],
        "records": {
            "1": {"gid": "1", "token": "aaaaaa", "title": "Keep"},
            "2": {"gid": "2", "token": "bbbbbb", "title": "Stale"},
        },
        "missing_pairs": [["2", "bbbbbb"]],
    }), encoding="utf-8")

    class Session:
        calls = 0
        def post(self, *args, **kwargs):
            self.calls += 1
            raise AssertionError("completed requested pair should be resumed from checkpoint")

    session = Session()
    result = import_urls_resumable(
        ["https://e-hentai.org/g/1/aaaaaa/"], checkpoint, session=session
    )
    assert result["status"] == "completed"
    assert [item["gid"] for item in result["records"]] == ["1"]
    assert result["missing_pairs"] == []
    assert result["audit"]["requested_pairs"] == 1
    assert result["audit"]["completed_pairs"] == 1
    assert result["audit"]["returned_records"] == 1
    assert result["audit"]["missing_pairs"] == 0
    assert session.calls == 0


def test_discovery_rejects_noncanonical_start_urls_and_invalid_page_caps():
    import pytest
    from ehentai_discovery import discover
    cutoff = __import__("datetime").datetime(2025, 1, 2, tzinfo=__import__("datetime").timezone.utc)
    for url in (
        "http://e-hentai.org/",
        "https://evil.example/",
        "https://user@e-hentai.org/",
        "https://e-hentai.org:444/",
    ):
        with pytest.raises(ValueError, match="canonical HTTPS"):
            discover(url, cutoff, fetcher=lambda value: "")
    for cap in (0, -1, True, 1.5):
        with pytest.raises(ValueError, match="positive integer"):
            discover("https://e-hentai.org/", cutoff, max_pages=cap, fetcher=lambda value: "")


def test_listing_fetch_rejects_credentials_and_nonstandard_ports():
    import pytest
    from ehentai_discovery import fetch_listing
    for url in ("https://user@e-hentai.org/", "https://e-hentai.org:444/"):
        with pytest.raises(ValueError, match="canonical HTTPS"):
            fetch_listing(url)


def test_d1_export_rejects_incomplete_and_duplicate_gallery_records():
    import pytest
    from ehentai_d1_export import export_sql
    with pytest.raises(ValueError, match="requires gid, token, title, and source_url"):
        export_sql([{"gid": "1", "token": "aaaaaa", "title": "Missing URL"}])
    item = normalize_gallery({"gid": 12, "token": "abcdef", "title": "T", "tags": []})
    with pytest.raises(ValueError, match="Duplicate gallery record"):
        export_sql([item, item])
    other = dict(item, token="fedcba", source_url="https://e-hentai.org/g/12/fedcba/")
    with pytest.raises(ValueError, match="Conflicting gallery tokens"):
        export_sql([item, other])


def test_d1_export_rejects_invalid_gallery_identity_and_source_url():
    import pytest
    from ehentai_d1_export import export_sql
    item = normalize_gallery({"gid": 13, "token": "abcdef", "title": "T", "tags": []})
    with pytest.raises(ValueError, match="source_url does not match"):
        export_sql([dict(item, source_url="https://e-hentai.org/g/14/abcdef/")])
    with pytest.raises(ValueError, match="numeric gid"):
        export_sql([dict(item, gid="../13")])
    with pytest.raises(ValueError, match="hexadecimal token"):
        export_sql([dict(item, token="not-a-token")])

def test_checkpoint_loader_rejects_malformed_pairs_records_and_audit(tmp_path):
    import pytest
    from ehentai_metadata_importer import _load_checkpoint

    cases = [
        {"completed_pairs": [["1"]], "records": {}, "missing_pairs": []},
        {"completed_pairs": [], "records": {"1": ["not", "a", "record"]}, "missing_pairs": []},
        {"completed_pairs": [], "records": {}, "missing_pairs": [], "audit": {"restricted_batches": -1}},
        {"completed_pairs": [], "records": {}, "missing_pairs": [], "audit": []},
    ]
    for index, payload in enumerate(cases):
        path = tmp_path / f"bad-{index}.json"
        path.write_text(json.dumps(payload), encoding="utf-8")
        with pytest.raises(ValueError, match="Checkpoint"):
            _load_checkpoint(path)


def test_checkpoint_loader_rejects_corrupt_json_without_overwriting(tmp_path):
    import pytest
    from ehentai_metadata_importer import _load_checkpoint

    path = tmp_path / "corrupt.json"
    path.write_text("{not-json", encoding="utf-8")
    with pytest.raises(ValueError, match="valid UTF-8 JSON"):
        _load_checkpoint(path)
    assert path.read_text(encoding="utf-8") == "{not-json"

