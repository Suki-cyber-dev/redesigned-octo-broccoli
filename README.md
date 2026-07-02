# ✦ Magnet Vault ✦ — Airtable + Cloudflare Pages edition

A tiny React app for organising, filtering, deduping and copying magnet
links. Storage lives in **Airtable**; the frontend never talks to Airtable
directly — a **Cloudflare Pages Function** proxies every request so:

- Your Airtable Personal Access Token stays server-side.
- The browser always talks to the same origin → no CORS errors.
- A **bookmarklet** can POST from any page on the web to your vault
  because the proxy sets `Access-Control-Allow-Origin: *` on `/api/*`.

## 1. Airtable setup

See [`airtable/SCHEMA.md`](./airtable/SCHEMA.md). You need a base with a
`Links` table (fields: `Title`, `Magnet`, and optionally `Created`), plus
a Personal Access Token scoped to that base.

## 2. Local development

```bash
cp .dev.vars.example .dev.vars       # then fill in your Airtable creds
npm install
# Frontend only (calls to /api/* will 404 without the Functions runtime):
npm run dev
# Frontend + Functions together (the real dev experience):
npx wrangler pages dev -- npm run dev
```

`wrangler pages dev` reads env vars from `.dev.vars`.

## 3. Deploy to Cloudflare Pages

```bash
npm run build
npx wrangler pages deploy dist
```

Then set the three secrets (dashboard → Pages project → Settings →
Environment variables, or CLI):

```bash
npx wrangler pages secret put AIRTABLE_TOKEN
npx wrangler pages secret put AIRTABLE_BASE_ID
npx wrangler pages secret put AIRTABLE_TABLE     # optional, defaults to "Links"
```

## 4. Bookmarklet

Open the deployed app, expand **Bookmarklet — Add from any page**, and drag
the pink button into your bookmarks bar. On any page containing a magnet
link, click the bookmarklet to send it straight to your vault.

The bookmarklet POSTs with `Content-Type: text/plain`, which is a CORS
"simple request" — the browser sends it directly, no preflight, and the
Cloudflare Function's wildcard `Access-Control-Allow-Origin` accepts the
response. The server still parses the body as JSON.

## API

Base URL: `<deployment-origin>/api/links`

| Method | Body                                          | Response                  |
| ------ | --------------------------------------------- | ------------------------- |
| GET    | —                                             | `{ list: LinkRow[] }`     |
| POST   | `{ title, magnet }` or `{ records: [...] }`   | `LinkRow` or `{ list }`   |
| DELETE | `?id=recXXX` (repeatable) or `{ ids: [...] }` | `{ deleted: number }`     |

`LinkRow = { id, title, magnet, created_date? }`.
