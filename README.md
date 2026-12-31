# My Reader

An iPhone-first online manga/gallery reader inspired by the browsing and reading experience of EhViewer/EhPanda. This build begins with a direct MangaDex provider integration.

## Implemented provider flow
- Latest manga discovery and title search via MangaDex API
- Manga details, tags, description and English chapter listing
- Chapter page list from MangaDex At-Home
- In-app chapter image reader and previous/next chapter controls
- Favorites and reading history stored in browser localStorage
- API and image proxy functions for Cloudflare Pages

## Deployment (free tier)
This app uses Cloudflare Pages so the static site and server-side Functions can be deployed together.

1. In Cloudflare Pages, connect `testandtry2907-bot/my-reader`.
2. Set the framework preset to **None**.
3. Leave **Root directory** blank (repository root).
4. Leave **Build command** blank.
5. Set **Build output directory** to `public`.
6. Deploy. Keep the `functions/` directory at the repository root; Cloudflare Pages will detect the Functions there.
7. Open the deployed URL in iPhone Safari and choose Share → Add to Home Screen.

The static website files are in `public/`; the API and image proxy remain in `functions/api/`. The Pages Functions route configuration is `public/_routes.json`.

## Provider rules
MangaDex's public API policy requires crediting MangaDex, crediting scanlation groups when reading chapters, honoring content-removal requests, and not running ads or paid services on the app. Review the current policy at https://api.mangadex.org/docs/ before public release. This app does not bypass authentication, anti-bot checks, paywalls or other access controls.

## Current limitations
- MangaDex is the first live provider; other gallery providers are not yet integrated.
- Live search and reading require a successful Cloudflare Pages deployment.
- No real iPhone Safari end-to-end test has been completed yet.
- The current chapter list requests English chapters by default.
