# My Reader

An iPhone-first installable Progressive Web App for reading your personal manga, comics, doujinshi and image collections.

## Current scope
- Local image collections and CBZ/ZIP archive import (browser support dependent)
- IndexedDB library and reading progress
- OPDS catalogue support
- Vertical and paged reading modes
- Favorites and offline app shell

## Run
Serve over HTTPS and open in Safari. On iPhone choose Share → Add to Home Screen.

## Source policy
Remote sources must expose a permitted API, OPDS feed or user-controlled connector. This app does not bypass authentication, anti-bot, CORS, paywalls or other access controls. Do not store source passwords in the app.

## Status
Development build. Not yet production-certified; validate on real iPhone Safari before relying on offline storage and archive extraction.
