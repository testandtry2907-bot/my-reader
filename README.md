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
This app needs a server-side proxy because MangaDex does not provide third-party browser CORS access and its chapter images should not be hotlinked directly. Deploy with Cloudflare Pages, not GitHub Pages alone.

1. In Cloudflare Pages, create a project and connect `testandtry2907-bot/my-reader`.
2. Use the repository root as the project root, leave build command blank, and set build output directory to `/`.
3. Deploy. Cloudflare Pages automatically runs the functions in `functions/api/`.
4. Open the deployed URL in iPhone Safari and choose Share → Add to Home Screen.

## Provider rules
MangaDex's public API policy requires crediting MangaDex, crediting scanlation groups when reading chapters, honoring content-removal requests, and not running ads or paid services on the app. Review the current policy at https://api.mangadex.org/docs/ before public release. This app does not bypass authentication, anti-bot checks, paywalls or other access controls.

## Current limitations
- MangaDex is the first live provider; other gallery providers are not yet integrated.
- This repository is not yet deployed to Cloudflare Pages, so live search and reading will not work until deployment.
- No real iPhone Safari end-to-end test has been completed yet.
- The current chapter list requests English chapters by default.
