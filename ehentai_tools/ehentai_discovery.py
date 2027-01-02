"""Conservative E-Hentai listing discovery. Does not bypass access controls."""
from __future__ import annotations
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import urljoin, urlparse
import re
import requests
from bs4 import BeautifulSoup

BASE = "https://e-hentai.org"
GALLERY_RE = re.compile(r"^/g/(\d+)/([0-9a-fA-F]+)/?$")

def _is_canonical_listing_url(url: str) -> bool:
    """Accept only ordinary HTTPS listing URLs on the canonical host."""
    try:
        parsed = urlparse(url)
        port = parsed.port
    except ValueError:
        return False
    return (
        parsed.scheme == "https"
        and parsed.hostname == "e-hentai.org"
        and parsed.username is None
        and parsed.password is None
        and port in (None, 443)
        and parsed.path.startswith("/")
    )


class AccessRestricted(RuntimeError):
    pass

@dataclass
class DiscoveryResult:
    gallery_urls: list[str]
    next_url: str | None
    pages_read: int
    reached_date_boundary: bool
    pagination_exhausted: bool

def canonical_gallery_url(url: str) -> str | None:
    p = urlparse(url)
    if p.scheme not in ("http", "https") or p.hostname not in ("e-hentai.org", "www.e-hentai.org"):
        return None
    m = GALLERY_RE.match(p.path)
    if not m:
        return None
    return f"{BASE}/g/{m.group(1)}/{m.group(2)}/"

def fetch_listing(url: str, session=None, timeout=20, user_agent="MyReaderMetadataResearch/1.0") -> str:
    if not _is_canonical_listing_url(url):
        raise ValueError("Only canonical HTTPS E-Hentai listing URLs are allowed")
    client = session or requests.Session()
    response = client.get(url, timeout=timeout, headers={"User-Agent": user_agent})
    if response.status_code in (403, 429, 503, 509):
        raise AccessRestricted(f"E-Hentai access restricted (HTTP {response.status_code}); stop and resume only when access returns.")
    response.raise_for_status()
    if not _is_canonical_listing_url(response.url):
        raise ValueError("Refusing redirect outside canonical e-hentai.org")
    return response.text

def parse_listing(html: str, base_url=BASE):
    soup = BeautifulSoup(html, "html.parser")
    found=[]
    for a in soup.select('a[href*="/g/"]'):
        value=canonical_gallery_url(urljoin(base_url, a.get("href","")))
        if value and value not in found:
            found.append(value)
    next_url=None
    parsed_base=urlparse(base_url)
    normalized_base=base_url if parsed_base.path else base_url.rstrip("/") + "/"
    for selector in ("a#dnext", 'a[rel="next"]'):
        node=soup.select_one(selector)
        if node and node.get("href"):
            candidate=urljoin(normalized_base,node["href"])
            p=urlparse(candidate)
            if _is_canonical_listing_url(candidate):
                next_url=candidate
                break
    if next_url is None:
        for a in soup.find_all("a", href=True):
            label=" ".join(a.get_text(" ",strip=True).lower().split())
            if label in ("next", "next >", "next »", ">"):
                candidate=urljoin(normalized_base,a["href"])
                p=urlparse(candidate)
                if _is_canonical_listing_url(candidate):
                    next_url=candidate
                    break
    return found,next_url

def posted_date_from_gallery(html: str):
    soup=BeautifulSoup(html,"html.parser")
    for row in soup.select("#gdd tr"):
        text=row.get_text(" ",strip=True)
        if "Posted:" in text:
            raw=text.split("Posted:",1)[1].strip()
            try:
                return datetime.strptime(raw,"%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc)
            except ValueError:
                return None
    return None

def discover(start_url: str, start_date_utc: datetime, max_pages=50, fetcher=fetch_listing):
    if start_date_utc.tzinfo is None or start_date_utc.utcoffset() is None:
        raise ValueError("start_date_utc must be timezone-aware")
    if not _is_canonical_listing_url(start_url):
        raise ValueError("start_url must be a canonical HTTPS E-Hentai listing URL")
    if not isinstance(max_pages, int) or isinstance(max_pages, bool) or max_pages < 1:
        raise ValueError("max_pages must be a positive integer")
    current=start_url
    seen_pages=set()
    galleries=[]
    for page in range(max_pages):
        if current in seen_pages:
            return DiscoveryResult(galleries,None,page,False,False)
        seen_pages.add(current)
        html=fetcher(current)
        links,next_url=parse_listing(html,current)
        galleries.extend(x for x in links if x not in galleries)
        if not next_url:
            return DiscoveryResult(galleries,None,page+1,False,True)
        current=next_url
    return DiscoveryResult(galleries,current,max_pages,False,False)
