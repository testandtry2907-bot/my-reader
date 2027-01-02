const UPSTREAM = "https://api.mangadex.org";
const ALLOWED_IMAGE_HOSTS = new Set(["uploads.mangadex.org", "mangadex.org"]);
function isAllowedImageHost(hostname) {
  return ALLOWED_IMAGE_HOSTS.has(hostname) || hostname === "mangadex.network" || hostname.endsWith(".mangadex.network") || hostname.endsWith(".mangadex.org");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/im-image") {
      const raw = url.searchParams.get("url");
      if (!raw) return new Response("Missing image URL", { status: 400 });
      let target;
      try { target = new URL(raw); } catch { return new Response("Invalid URL", { status: 400 }); }
      const host = target.hostname.toLowerCase();
      const allowed = target.protocol === "https:" && (host === "imhentai.xxx" || host.endsWith(".imhentai.xxx") || host === "imhentai.to" || host.endsWith(".imhentai.to"));
      if (!allowed) return new Response("Image host not allowed", { status: 403 });
      const upstream = await fetch(target, {
        headers: { Referer: "https://imhentai.xxx/", Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8" },
        cf: { cacheTtl: 86400, cacheEverything: true }
      });
      const headers = new Headers(upstream.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cache-Control", "public, max-age=86400");
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(upstream.body, { status: upstream.status, headers });
    }

    if (url.pathname === "/api/imhentai") {
      const path = url.searchParams.get("path") || "/";
      if (!path.startsWith("/") || path.startsWith("//") || path.includes("..")) {
        return new Response("Invalid IMHentai path", { status: 400 });
      }
      const target = new URL(path, "https://imhentai.xxx");
      if (target.hostname !== "imhentai.xxx" || target.protocol !== "https:") {
        return new Response("Host not allowed", { status: 403 });
      }
      const upstream = await fetch(target, {
        headers: { Accept: "text/html", "User-Agent": "MyReader/0.1 personal-reader" },
        cf: { cacheTtlByStatus: { "200-299": 900, "300-599": 0 } }
      });
      const headers = new Headers(upstream.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cache-Control", "public, max-age=60");
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(upstream.body, { status: upstream.status, headers });
    }

    if (url.pathname === "/api/eh-catalog") {
      // D1 is optional during local development; fail clearly until the binding is provisioned.
      if (!env.EH_CATALOG) {
        return Response.json({ error: "E-Hentai catalogue database is not configured" }, { status: 503, headers: { "Cache-Control": "no-store" } });
      }
      if (request.method === "GET") {
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 30)));
        const q = (url.searchParams.get("q") || "").trim().slice(0, 120);
        const gid = (url.searchParams.get("gid") || "").trim();
        if (gid && !/^\\d+$/.test(gid)) return Response.json({ error: "Invalid gallery ID" }, { status: 400 });
        let result;
        if (gid) {
          result = await env.EH_CATALOG.prepare(
            "SELECT gid, token, title, title_jpn, artist, uploader, category, posted_at, page_count, file_size_bytes, rating, tags_json, source_url, permission_status, sync_status, source_attribution, access_scope, updated_at FROM eh_galleries WHERE gid = ? AND access_scope = 'private' LIMIT 1"
          ).bind(gid).all();
        } else if (q) {
          const pattern = "%" + q.replace(/[\\\\%_]/g, "\\    if (url.pathname === "/api/eh-api") {") + "%";
          result = await env.EH_CATALOG.prepare(
            "SELECT gid, token, title, title_jpn, artist, uploader, category, posted_at, page_count, file_size_bytes, rating, tags_json, source_url, permission_status, sync_status, source_attribution, access_scope, updated_at FROM eh_galleries WHERE access_scope = 'private' AND (title LIKE ? ESCAPE '\\\\' OR artist LIKE ? ESCAPE '\\\\' OR uploader LIKE ? ESCAPE '\\\\') ORDER BY posted_at DESC LIMIT ?"
          ).bind(pattern, pattern, pattern, limit).all();
        } else {
          result = await env.EH_CATALOG.prepare(
            "SELECT gid, token, title, title_jpn, artist, uploader, category, posted_at, page_count, file_size_bytes, rating, tags_json, source_url, permission_status, sync_status, source_attribution, access_scope, updated_at FROM eh_galleries WHERE access_scope = 'private' ORDER BY posted_at DESC LIMIT ?"
          ).bind(limit).all();
        }
        return Response.json({ galleries: result.results || [] }, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
      }
      if (request.method !== "POST") {
        return new Response("GET or POST required", { status: 405, headers: { "Allow": "GET, POST" } });
      }
      const adminToken = env.EH_CATALOG_ADMIN_TOKEN;
      const suppliedToken = request.headers.get("Authorization") || "";
      if (!adminToken || suppliedToken !== "Bearer " + adminToken) {
        return Response.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
      }
      let item;
      try { item = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
      if (!item || typeof item !== "object" || Array.isArray(item)) return Response.json({ error: "A gallery metadata object is required" }, { status: 400 });
      const gid = String(item.gid || "").trim();
      const token = String(item.token || "").trim();
      const title = String(item.title || "").trim();
      const sourceUrl = String(item.source_url || "").trim();
      if (!/^\\d+$/.test(gid) || !/^[0-9a-f]+$/i.test(token) || !title || sourceUrl !== "https://e-hentai.org/g/" + gid + "/" + token + "/") {
        return Response.json({ error: "Invalid canonical E-Hentai gallery metadata" }, { status: 400 });
      }
      const now = Math.floor(Date.now() / 1000);
      const tags = Array.isArray(item.tags) ? JSON.stringify(item.tags.slice(0, 500).map(x => String(x).slice(0, 200))) : "[]";
      await env.EH_CATALOG.prepare(
        "INSERT INTO eh_galleries (gid, token, title, title_jpn, artist, uploader, category, posted_at, page_count, file_size_bytes, rating, tags_json, source_url, permission_status, sync_status, first_seen_at, last_checked_at, updated_at, source_attribution, access_scope) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unverified', 'metadata_only', ?, ?, ?, 'E-Hentai', 'private') ON CONFLICT(gid) DO UPDATE SET token=excluded.token, title=excluded.title, title_jpn=excluded.title_jpn, artist=excluded.artist, uploader=excluded.uploader, category=excluded.category, posted_at=excluded.posted_at, page_count=excluded.page_count, file_size_bytes=excluded.file_size_bytes, rating=excluded.rating, tags_json=excluded.tags_json, source_url=excluded.source_url, last_checked_at=excluded.last_checked_at, updated_at=excluded.updated_at"
      ).bind(
        gid, token, title, item.title_jpn || null, item.artist || null, item.uploader || null, item.category || null,
        Number.isFinite(Number(item.posted_at)) ? Number(item.posted_at) : null,
        Number.isFinite(Number(item.page_count)) ? Number(item.page_count) : null,
        Number.isFinite(Number(item.file_size_bytes)) ? Number(item.file_size_bytes) : null,
        Number.isFinite(Number(item.rating)) ? Number(item.rating) : null, tags, sourceUrl, now, now, now
      ).run();
      return Response.json({ ok: true, gid }, { headers: { "Cache-Control": "no-store" } });
    }

    if (url.pathname === "/api/eh-api") {
      if (request.method !== "POST") {
        return new Response("POST JSON required", { status: 405, headers: { "Allow": "POST" } });
      }
      let payload;
      try { payload = await request.json(); }
      catch { return new Response("Invalid JSON", { status: 400 }); }
      if (!payload || !["gdata", "gtoken"].includes(payload.method)) {
        return new Response("Only documented gdata and gtoken methods are supported", { status: 400 });
      }
      const list = payload.method === "gdata" ? payload.gidlist : payload.pagelist;
      if (!Array.isArray(list) || list.length < 1 || list.length > 25) {
        return new Response("Provide 1 to 25 entries", { status: 400 });
      }
      const upstream = await fetch("https://api.e-hentai.org/api.php", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
        cf: { cacheTtl: 0, cacheEverything: false }
      });
      const headers = new Headers(upstream.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cache-Control", "no-store");
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(upstream.body, { status: upstream.status, headers });
    }

    if (url.pathname === "/api/eh-image") {
      const raw = url.searchParams.get("url");
      if (!raw) return new Response("Missing image URL", { status: 400 });
      let target;
      try { target = new URL(raw); } catch { return new Response("Invalid URL", { status: 400 }); }
      const host = target.hostname.toLowerCase();
      const allowed = target.protocol === "https:" && (
        host === "ehgt.org" || host.endsWith(".ehgt.org") ||
        host === "e-hentai.org" || host.endsWith(".e-hentai.org") ||
        host === "ehentai.org" || host.endsWith(".ehentai.org")
      );
      if (!allowed) return new Response("Image host not allowed", { status: 403 });
      const upstream = await fetch(target, {
        headers: { Referer: "https://e-hentai.org/", Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8" },
        cf: { cacheTtl: 86400, cacheEverything: true }
      });
      const headers = new Headers(upstream.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cache-Control", "public, max-age=86400");
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(upstream.body, { status: upstream.status, headers });
    }

    if (url.pathname === "/api/ehentai") {
      const path = url.searchParams.get("path") || "/";
      if (!path.startsWith("/") || path.startsWith("//") || path.includes("..")) {
        return new Response("Invalid E-Hentai path", { status: 400 });
      }
      const target = new URL(path, "https://e-hentai.org");
      if (target.hostname !== "e-hentai.org" || target.protocol !== "https:") {
        return new Response("Host not allowed", { status: 403 });
      }
      const cacheKey = new Request("https://my-reader-cache.invalid/ehentai" + target.pathname + target.search, { method: "GET" });
      const cache = caches.default;
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      const upstream = await fetch(target, {
        headers: { Accept: "text/html", "User-Agent": "MyReader/0.1 personal-reader" },
        cf: { cacheTtl: 0, cacheEverything: false }
      });
      const body = await upstream.text();
      const banned = upstream.status === 429 || /temporarily banned due to an excessive request rate|IP address has been temporarily banned/i.test(body);
      const headers = new Headers(upstream.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("Content-Type", upstream.headers.get("Content-Type") || "text/html; charset=utf-8");
      // Never cache a rate-limit/ban response: doing so can make a temporary
      // upstream ban look permanent to this app even after E-Hentai recovers.
      headers.set("Cache-Control", banned ? "no-store" : "public, max-age=900");
      const response = new Response(body, { status: banned ? 429 : upstream.status, headers });
      if (!banned && upstream.ok) await cache.put(cacheKey, response.clone());
      return response;
    }

    if (url.pathname === "/api/mangadex") {
      const path = url.searchParams.get("path");
      if (!path || !path.startsWith("/") || path.startsWith("//") || path.includes("..")) {
        return new Response("Invalid API path", { status: 400 });
      }
      const target = new URL(UPSTREAM + path);
      for (const [key, value] of url.searchParams.entries()) {
        if (key !== "path") target.searchParams.append(key, value);
      }
      const upstream = await fetch(target, {
        headers: { Accept: "application/json", "User-Agent": "MyReader/0.1 personal-reader" },
        cf: { cacheTtl: 60, cacheEverything: true }
      });
      const headers = new Headers(upstream.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cache-Control", "public, max-age=60");
      return new Response(upstream.body, { status: upstream.status, headers });
    }

    if (url.pathname === "/api/md-image") {
      const raw = url.searchParams.get("url");
      if (!raw) return new Response("Missing image URL", { status: 400 });
      let target;
      try { target = new URL(raw); } catch { return new Response("Invalid URL", { status: 400 }); }
      if (target.protocol !== "https:" || !isAllowedImageHost(target.hostname)) {
        return new Response("Host not allowed", { status: 403 });
      }
      const upstream = await fetch(target, {
        headers: { Referer: "https://mangadex.org/" },
        cf: { cacheTtl: 86400, cacheEverything: true }
      });
      const headers = new Headers(upstream.headers);
      headers.set("Access-Control-Allow-Origin", "*");
      headers.set("Cache-Control", "public, max-age=86400");
      return new Response(upstream.body, { status: upstream.status, headers });
    }

    return env.ASSETS.fetch(request);
  }
};
