# E-Hentai metadata tools (review branch)

This is an isolated, metadata-only toolkit. It does not change the reader UI, Worker routes, or IMHentai pipeline.

## What it does
- Extracts canonical E-Hentai gallery URLs from accessible listing HTML.
- Reads gallery metadata using the documented `gdata` API, in batches of at most 25.
- Supports checkpointed, resumable imports: progress is atomically saved after each successful batch, and restricted responses stop without retrying. Missing API results are reported separately.
- Classifies returned metadata into the configured date window, older records, and records with missing dates so none are silently discarded.
- Produces D1-compatible parameterized SQL records for the existing `eh_galleries` schema.
- Reports exact title/artist/page-count candidates against records whose source is exactly `imhentai.xxx`; it never merges records.

## Important coverage limitation
Listing pagination is not proof of complete coverage for the previous two years. This tool does not claim a complete historical import. A conservative coverage audit reports pagination status, resume URL, date-bucket counts, and explicit limitations. It always marks historical completeness as unverified, even when pagination ends, until current live listing behavior and historical coverage are independently validated. The date boundary is a configured target, not a guarantee.

## Safety
- Metadata only. No gallery page/image downloads.
- Stops on HTTP 403, 429, 503, or 509. No proxy rotation, CAPTCHA bypass, login bypass, or ban evasion.
- Keep any API access within the site's published rules and stop if access is restricted.
- Source attribution and private access do not grant image reproduction rights.

## Install and test locally
```bash
python -m pip install -r ehentai_tools/requirements.txt
pytest -q ehentai_tools/tests
```

The tests are offline unit/SQLite integration tests. They do not prove current live-site HTML selectors, API availability, or historical completeness.

## Resumable import

Use `import_urls_resumable(urls, checkpoint_path, ...)` when processing a discovered URL list. Keep the checkpoint file between runs. A completed batch is recorded before the next batch starts; if access is restricted, the function returns `status: restricted` and preserves the checkpoint. Run it again only after access is restored. `missing_pairs` identifies requested galleries not returned by the metadata API; investigate these separately rather than treating them as successfully imported. Protect the checkpoint because it contains gallery identifiers and metadata.

## Export
The exporter writes JSONL records containing parameterized SQL and values. Review the output before applying it to a D1 database. The existing migrations are in the repository's top-level `migrations/` directory. No D1 database is configured or migrated by this toolkit.

## Cloudflare D1 integration

The Worker-side API is implemented at `GET/POST /api/eh-catalog`. Reads are limited to private catalogue records; writes require the Worker secret `EH_CATALOG_ADMIN_TOKEN`. The D1 binding name is `EH_CATALOG`.

Before deployment, create a D1 database named `my-reader-ehentai-catalog` in the Cloudflare account, add its actual ID to the `[[d1_databases]]` section in `wrangler.toml`, set `EH_CATALOG_ADMIN_TOKEN` as a Worker secret, and apply migrations 0001 and 0002 in order. Never commit the real admin token. The API returns 503 while the binding is absent. Do not merge or deploy this branch until the database is provisioned and the migration/API smoke tests pass.
