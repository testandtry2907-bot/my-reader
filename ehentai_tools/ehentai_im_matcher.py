"""Report-only matcher. It never merges or changes either catalogue."""
import re
import unicodedata

def normalize_text(value):
    value=unicodedata.normalize("NFKC",value or "").casefold()
    value=re.sub(r"\[[^\]]*\]|\([^)]*\)"," ",value)
    return " ".join(re.findall(r"[\w]+",value,flags=re.UNICODE))

def match_candidate(eh, im_records, min_title_length=5):
    title=normalize_text(eh.get("title"))
    artist=normalize_text(eh.get("artist"))
    if len(title)<min_title_length or not artist:
        return {"status":"insufficient_metadata","candidate":None,"auto_merge_allowed":False}
    candidates=[]
    for im in im_records:
        if str(im.get("source") or "").strip().casefold()!="imhentai.xxx":
            continue
        if normalize_text(im.get("title"))!=title or normalize_text(im.get("artist"))!=artist:
            continue
        ep,ip=eh.get("page_count"),im.get("page_count")
        try:
            page_ok=(ep is None or ip is None or int(ep)==int(ip))
        except (TypeError, ValueError, OverflowError):
            page_ok=False
        candidates.append((im,page_ok))
    if len(candidates)==1 and candidates[0][1]:
        return {"status":"strong_candidate","candidate":candidates[0][0],"auto_merge_allowed":False}
    if candidates:
        return {"status":"ambiguous_or_mismatched","candidate":None,"auto_merge_allowed":False}
    return {"status":"no_match","candidate":None,"auto_merge_allowed":False}
