// Thin client that talks to the same-origin Cloudflare Pages Function
// (`/api/links`), which proxies Airtable. Because the API is same-origin
// for the app and CORS-open for bookmarklets, no browser CORS errors.

export type LinkRow = {
  id: string;
  title: string;
  magnet: string;
  created_date?: string;
  number_id?: number | null;
};

const API = "/api/links";

async function req<T>(input: string, init?: RequestInit): Promise<T> {
  const r = await fetch(input, init);
  const text = await r.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
  if (!r.ok) throw new Error(body?.error || `Request failed (${r.status})`);
  return body as T;
}

export async function dbListLinks(): Promise<{ list: LinkRow[] }> {
  return req<{ list: LinkRow[] }>(API);
}

export async function dbAddLink(title: string, magnet: string): Promise<LinkRow> {
  return req<LinkRow>(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, magnet }),
  });
}

export async function dbAddLinksBulk(
  records: { title: string; magnet: string }[],
): Promise<{ list: LinkRow[] }> {
  if (!records.length) return { list: [] };
  return req<{ list: LinkRow[] }>(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ records }),
  });
}

export async function dbDeleteLink(id: string): Promise<void> {
  await req(`${API}?id=${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function dbDeleteLinksBulk(ids: string[]): Promise<void> {
  if (!ids.length) return;
  // Chunk to keep URLs short.
  for (let i = 0; i < ids.length; i += 20) {
    const chunk = ids.slice(i, i + 20);
    const qs = chunk.map((id) => `id=${encodeURIComponent(id)}`).join("&");
    await req(`${API}?${qs}`, { method: "DELETE" });
  }
}
