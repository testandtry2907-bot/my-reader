# My Reader provider registry

Purpose: personal-use source inventory and compatibility tracking. This file does not imply that listed sites share a database or that their pages are currently accessible.

## Integration rules

- Use public pages and documented/public APIs only.
- Do not bypass authentication, CAPTCHA, IP bans, paywalls, anti-bot challenges, or other access controls.
- Respect each site's terms, robots guidance, rate limits, and server responses.
- Do not download or mirror entire libraries by default; load gallery pages on demand.
- Store source URL and source gallery ID with each item. Deduplicate only when stable evidence matches (for example, identical source-independent gallery IDs or verified page hashes), not by title alone.
- Treat image hosts and CDN URLs as provider-specific data, not as proof of a shared database.

## Candidate sources

All entries below are candidates from the user's requested directory and prior discussion. Live availability, ownership, API access, and database relationships remain **unverified** until tested.

| Candidate | Domain | Initial adapter status | Notes |
|---|---|---|---|
| E-Hentai | e-hentai.org | Paused / rate-limited | Previously returned a temporary IP-rate-limit page. Do not retry until the restriction has expired. |
| IMHentai | imhentai.xxx | Research | User supplied gallery URL; inspect public gallery/reader structure when normally accessible. |
| IMHentai | imhentai.to | Research | Candidate alternate domain; relationship to .xxx unverified. |
| nHentai | nhentai.net | Research | Check official/public API availability and terms. |
| HentaiFox | hentaifox.com | Research | Independent compatibility check required. |
| Hentai2Read | hentai2read.com | Research | Independent compatibility check required. |
| Hitomi.la | hitomi.la | Research | Check public metadata and image delivery rules. |
| HentaiEra | hentaiera.com | Research | Independent compatibility check required. |
| HentaiRead | hentairead.com | Research | Independent compatibility check required. |
| Simply Hentai | simply-hentai.com | Research | Domain and current availability require confirmation. |
| HentaiRox | hentairox.com | Research | Independent compatibility check required. |
| AsmHentai | asmhentai.com | Research | Independent compatibility check required. |
| MultPorn | multiporn.net | Research | Independent compatibility check required. |
| HentaiHere | hentaihere.com | Research | Independent compatibility check required. |
| Doujin Moe | doujin-moe.us | Research | Domain and current availability require confirmation. |
| HentaiEnvy | hentaienvy.com | Research | Independent compatibility check required. |
| HentaiHand | hentaihand.com | Research | Independent compatibility check required. |
| HentaiZap | henteizap.com | Research | Spelling/domain requires confirmation. |
| EAHentai | eahentai.com | Research | Domain and current availability require confirmation. |
| HentaiClap | hentai-clap.com | Research | Domain and current availability require confirmation. |
| HentaiRun | hentairun.com | Research | Domain and current availability require confirmation. |
| Doujiva | doujiva.com | Research | Domain and current availability require confirmation. |
| HentaiDB | hentaidb.com | Research | Domain and current availability require confirmation. |
| YagaHentai | yagahentai.com | Research | Domain and current availability require confirmation. |
| TheManga | themanga.com | Research | Ambiguous name; verify exact domain. |
| X-Inkuro | x-inkuro.com | Research | Domain and current availability require confirmation. |

## Adapter interface target

Each provider adapter should eventually expose:

- `search(query, page)` — public catalog search, if available.
- `latest(page)` — public listing, if available.
- `getGallery(sourceGalleryId)` — title, tags, artists, language, page count, canonical URL.
- `getPages(sourceGalleryId)` — ordered public page URLs or a documented manifest.
- `normalizeGallery(raw)` — common My Reader metadata shape.

A provider is marked **working** only after a live, normal-access test confirms its listing, details, and reader flow. Do not infer a shared backend from similar page layouts or matching titles. Record evidence separately for shared IDs, metadata matches, and image hashes.
