# My Reader

An iPhone-first personal gallery browser focused on E-Hentai.

## Current interface
- E-Hentai public latest/search listings
- Gallery pagination
- Public gallery thumbnail proxy for supported E-Hentai image hosts
- Favorites and browsing history stored locally
- Gallery detail preview with a link to the original public gallery

## Deployment
Cloudflare Workers serves the static files from `public/` and the API/image proxy routes from `worker.js`. The repository is connected to Cloudflare Workers Builds; deploy with `npx wrangler deploy`.

## Access and rate limits
The app uses normally accessible public pages only. It does not bypass login, CAPTCHA, IP bans, anti-bot challenges, paywalls, or other access controls. E-Hentai may temporarily rate-limit shared server IPs; if that happens, the app reports the restriction and must wait for access to be restored.

## Privacy
Favorites and history are stored in browser localStorage.

## E-Hentai catalogue provenance
- E-Hentai gallery records must identify E-Hentai as their source and retain the original gallery URL.
- The planned catalogue is private to the My Reader owner by default; do not expose stored files publicly.
- Source attribution and private access are transparency/access controls only. They do not grant permission to reproduce or store copyrighted gallery images. Full-page storage remains disabled unless the relevant rights or permission are verified.
- The IMHentai pipeline is separate and must not be changed by E-Hentai sync work.

## E-Hentai D1 catalogue API (review branch)

The Worker exposes a private metadata catalogue at `/api/eh-catalog` when the D1 binding is configured:
- `GET /api/eh-catalog?limit=30` lists private catalogue metadata (maximum 100 rows).
- `GET /api/eh-catalog?q=artist-or-title` searches title, artist, and uploader.
- `GET /api/eh-catalog?gid=12345` looks up one gallery.
- `POST /api/eh-catalog` upserts one metadata-only record and requires `Authorization: Bearer <EH_CATALOG_ADMIN_TOKEN>`.

Required Worker binding and secret:

```toml
[[d1_databases]]
binding = "EH_CATALOG"
database_name = "my-reader-ehentai-catalog"
database_id = "<YOUR_CLOUDFLARE_D1_DATABASE_ID>"
```

Set the Worker secret `EH_CATALOG_ADMIN_TOKEN` to a long random value. Do not commit the real database ID or secret. Apply migrations in order with Wrangler: `wrangler d1 migrations apply my-reader-ehentai-catalog --remote`. Until the D1 database is created, the binding is added, both migrations are applied, and the secret is configured, the API intentionally returns HTTP 503 (or 401 for an unauthenticated write). This review branch is not deployed to the live Worker.
