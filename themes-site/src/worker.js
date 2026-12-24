// The soniv theme site: serves the catalog the app reads, and the gallery pages.
// The catalog and theme files are static assets synced from the community themes.

const ID = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const DEVICE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/;
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "cache-control": "public, max-age=60",
};

let cachedCatalog;
let cachedVersions;

async function jsonAsset(env, path) {
  const response = await env.ASSETS.fetch(new Request(`https://assets${path}`));
  if (!response.ok) return null;
  return response.json();
}

async function catalog(env) {
  cachedCatalog ??= jsonAsset(env, "/catalog.json").then((data) => data?.items ?? []);
  return cachedCatalog;
}

async function versions(env) {
  cachedVersions ??= jsonAsset(env, "/versions.json").then((data) => data?.items ?? []);
  return cachedVersions;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function validSlug(slug) {
  return ID.test(slug) && !DEVICE.test(slug);
}

export class Counters {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.ready = this.init();
  }

  async init() {
    this.state.storage.sql.exec("CREATE TABLE IF NOT EXISTS downloads (slug TEXT PRIMARY KEY, count INTEGER NOT NULL)");
    const items = await catalog(this.env);
    for (const item of items) {
      this.state.storage.sql.exec("INSERT OR IGNORE INTO downloads (slug, count) VALUES (?, ?)", item.slug, Math.max(0, item.downloads | 0));
    }
  }

  async fetch(request) {
    await this.ready;
    const { action, slug } = await request.json();
    if (action === "all") {
      const rows = this.state.storage.sql.exec("SELECT slug, count FROM downloads").toArray();
      return Response.json(Object.fromEntries(rows.map((r) => [r.slug, r.count])), { headers: { "access-control-allow-origin": "*" } });
    }
    if (action === "add" && validSlug(slug)) {
      this.state.storage.sql.exec("INSERT INTO downloads (slug, count) VALUES (?, 1) ON CONFLICT(slug) DO UPDATE SET count = count + 1", slug);
      return Response.json({ ok: true }, { headers: { "access-control-allow-origin": "*" } });
    }
    return new Response("Bad request", { status: 400 });
  }
}

async function counts(env) {
  const stub = env.COUNTERS.get(env.COUNTERS.idFromName("all"));
  const response = await stub.fetch("https://counters/", {
    method: "POST",
    body: JSON.stringify({ action: "all" }),
  });
  return response.ok ? response.json() : {};
}

async function addDownload(env, slug) {
  const stub = env.COUNTERS.get(env.COUNTERS.idFromName("all"));
  await stub.fetch("https://counters/", {
    method: "POST",
    body: JSON.stringify({ action: "add", slug }),
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, HEAD, OPTIONS",
          "access-control-allow-headers": "*",
        },
      });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405 });
    }

    if (path === "/api/versions") {
      return json({ items: await versions(env) });
    }

    if (path === "/api/themes") {
      const [items, downloaded] = await Promise.all([catalog(env), counts(env)]);
      const list = items.map((item) => ({ ...item, downloads: downloaded[item.slug] ?? item.downloads ?? 0 }));
      const sort = url.searchParams.get("sort");
      if (sort === "top_rated" || sort === "rating") {
        list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.ratings ?? 0) - (a.ratings ?? 0) || b.downloads - a.downloads);
      } else if (sort === "newest") {
        list.sort((a, b) => String(b.publishedAt ?? "").localeCompare(String(a.publishedAt ?? "")) || b.downloads - a.downloads);
      } else {
        list.sort((a, b) => b.downloads - a.downloads || a.slug.localeCompare(b.slug));
      }
      const page = Math.max(0, Number.parseInt(url.searchParams.get("page") ?? "0", 10) || 0);
      const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "30", 10) || 30));
      const start = page * limit;
      return json({ items: list.slice(start, start + limit), more: start + limit < list.length, page });
    }

    const download = path.match(/^\/api\/themes\/([^/]+)\/download$/);
    if (download) {
      const slug = decodeURIComponent(download[1]);
      if (!validSlug(slug)) return json({ error: "Not found" }, 404);
      const asset = await env.ASSETS.fetch(new Request(`https://assets/themes/${slug}.json`));
      if (!asset.ok) return json({ error: "Not found" }, 404);
      if (!url.searchParams.has("update")) await addDownload(env, slug);
      return new Response(asset.body, {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "access-control-allow-origin": "*",
          "cache-control": "no-store",
        },
      });
    }

    const single = path.match(/^\/api\/themes\/([^/]+)$/);
    if (single) {
      const slug = decodeURIComponent(single[1]);
      if (!validSlug(slug)) return json({ error: "Not found" }, 404);
      const [items, downloaded] = await Promise.all([catalog(env), counts(env)]);
      const theme = items.find((item) => item.slug === slug);
      if (!theme) return json({ error: "Not found" }, 404);
      return json({ theme: { ...theme, downloads: downloaded[slug] ?? theme.downloads ?? 0 } });
    }

    if (/^\/theme\/[a-z0-9-]+\/?$/.test(path)) {
      const page = await env.ASSETS.fetch(new Request("https://assets/theme.html"));
      return new Response(page.body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    }

    return env.ASSETS.fetch(request);
  },
};
