import json, sqlite3, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from ehentai_discovery import canonical_gallery_url, parse_listing, discover
from ehentai_metadata_importer import chunks, extract_artist, normalize_gallery, split_by_date_window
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
