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
