# soniv themes site

The theme marketplace at [themes.soniv.my.id](https://themes.soniv.my.id). It serves the
catalog that `src/themes_site.rs` reads, plus a small gallery for the browser.

## Where the themes come from

`sync.py` snapshots the community theme catalog, which publishes themes in the
same JSON format the app installs. It writes the sanitized
catalog, versions, theme files and preview images into `public/`, so deployment
doesn't depend on that site being up. All old branding is replaced with soniv,
and each theme's `source` ends with `soniv themes: https://themes.soniv.my.id/theme/<slug> v<N>`
so the app can offer updates (`src/ui/theme_updates.rs`).

To refresh the snapshot:

```sh
python themes-site/sync.py
```

## Deploy

You need Node (for `npx`) and a Cloudflare account with `soniv.my.id` in it.

```sh
cd themes-site
npx wrangler login
npx wrangler deploy
```

The worker also answers at `https://soniv-themes.<your-subdomain>.workers.dev`.
Set `YTM_THEMES_URL` to a local or staging address to point a test build at a
different copy of the site.

## Endpoints

- `GET /api/themes?sort=popular|top_rated|newest&page=0&limit=N`
- `GET /api/versions`
- `GET /api/themes/<slug>` — the card and its preview image path
- `GET /api/themes/<slug>/download[?update=1]` — the theme file; `update=1` doesn't count as a download
- `GET /media/<32 hex>.<png|jpg|webp>` — preview images

Download counts live in a SQLite-backed Durable Object (`Counters`), seeded from
the snapshot. The gallery is at `/` and each theme's page at `/theme/<slug>`.
