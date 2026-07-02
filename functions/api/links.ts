// Airtable proxy — hides the PAT and normalises requests so the frontend
// (and any bookmarklet) can talk to a same-origin, CORS-friendly endpoint.
interface Env {
  AIRTABLE_TOKEN: string;
  AIRTABLE_BASE_ID: string;
  AIRTABLE_TABLE?: string;
}

type IncomingRecord = { title?: string; magnet?: string };

const JSON_HEADERS = { "Content-Type": "application/json" };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function airtableBase(env: Env) {
  const table = encodeURIComponent(env.AIRTABLE_TABLE || "Links");
  return `https://api.airtable.com/v0/${env.AIRTABLE_BASE_ID}/${table}`;
}

function authHeaders(env: Env) {
  return { Authorization: `Bearer ${env.AIRTABLE_TOKEN}` };
}

function assertEnv(env: Env) {
  if (!env.AIRTABLE_TOKEN || !env.AIRTABLE_BASE_ID) {
    throw new Error("Server missing AIRTABLE_TOKEN or AIRTABLE_BASE_ID");
  }
}

function mapRecord(r: any) {
  return {
    id: r.id as string,
    title: (r.fields?.Title ?? "") as string,
    magnet: (r.fields?.Magnet ?? "") as string,
    created_date: r.createdTime as string | undefined,
    // Numeric auto-number field named `Id` in Airtable (optional).
    // Falls back to null if the field doesn't exist.
    number_id:
      typeof r.fields?.Id === "number"
        ? (r.fields.Id as number)
        : r.fields?.Id != null
          ? Number(r.fields.Id)
          : null,
  };
}

async function listAll(env: Env) {
  const out: any[] = [];
  let offset: string | undefined;
  do {
    const u = new URL(airtableBase(env));
    u.searchParams.set("pageSize", "100");
    // Sort newest first
    u.searchParams.set("sort[0][field]", "Created");
    u.searchParams.set("sort[0][direction]", "desc");
    if (offset) u.searchParams.set("offset", offset);
    const r = await fetch(u.toString(), { headers: authHeaders(env) });
    if (!r.ok) {
      // Fall back to no sort if the "Created" field doesn't exist yet
      if (r.status === 422 && !offset) {
        const u2 = new URL(airtableBase(env));
        u2.searchParams.set("pageSize", "100");
        const r2 = await fetch(u2.toString(), { headers: authHeaders(env) });
        if (!r2.ok) throw new Error(`Airtable list failed: ${r2.status} ${await r2.text()}`);
        const j2: any = await r2.json();
        out.push(...(j2.records || []));
        offset = j2.offset;
        continue;
      }
      throw new Error(`Airtable list failed: ${r.status} ${await r.text()}`);
    }
    const j: any = await r.json();
    out.push(...(j.records || []));
    offset = j.offset;
    if (out.length >= 10000) break;
  } while (offset);
  return out.map(mapRecord);
}

async function createMany(env: Env, records: IncomingRecord[]) {
  const created: any[] = [];
  for (let i = 0; i < records.length; i += 10) {
    const chunk = records.slice(i, i + 10).map((r) => ({
      fields: {
        Title: String(r.title ?? "").slice(0, 1000),
        Magnet: String(r.magnet ?? "").slice(0, 4000),
      },
    }));
    const r = await fetch(airtableBase(env), {
      method: "POST",
      headers: { ...authHeaders(env), "Content-Type": "application/json" },
      body: JSON.stringify({ records: chunk, typecast: true }),
    });
    if (!r.ok) throw new Error(`Airtable create failed: ${r.status} ${await r.text()}`);
    const j: any = await r.json();
    created.push(...(j.records || []));
  }
  return created.map(mapRecord);
}

async function deleteMany(env: Env, ids: string[]) {
  for (let i = 0; i < ids.length; i += 10) {
    const chunk = ids.slice(i, i + 10);
    const u = new URL(airtableBase(env));
    for (const id of chunk) u.searchParams.append("records[]", id);
    const r = await fetch(u.toString(), { method: "DELETE", headers: authHeaders(env) });
    if (!r.ok) throw new Error(`Airtable delete failed: ${r.status} ${await r.text()}`);
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    assertEnv(env);
    const list = await listAll(env);
    return json({ list });
  } catch (e: any) {
    return json({ error: e.message || String(e) }, 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  try {
    assertEnv(env);
    let body: any = null;
    try { body = await request.json(); } catch { body = null; }
    if (!body) return json({ error: "Missing JSON body" }, 400);

    let records: IncomingRecord[] = [];
    if (Array.isArray(body)) records = body;
    else if (Array.isArray(body.records)) records = body.records;
    else if (typeof body.magnet === "string") records = [body];
    else return json({ error: "Expected {title,magnet} or {records:[...]}" }, 400);

    records = records.filter((r) => typeof r?.magnet === "string" && r.magnet.trim().length);
    if (!records.length) return json({ error: "No valid records" }, 400);

    const created = await createMany(env, records);
    // Preserve legacy single-add contract used by the app.
    if (!Array.isArray(body) && !Array.isArray(body.records) && created.length === 1) {
      return json(created[0]);
    }
    return json({ list: created });
  } catch (e: any) {
    return json({ error: e.message || String(e) }, 500);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ env, request }) => {
  try {
    assertEnv(env);
    const url = new URL(request.url);
    let ids: string[] = url.searchParams.getAll("id");
    if (!ids.length) {
      try {
        const body: any = await request.json();
        if (Array.isArray(body?.ids)) ids = body.ids;
        else if (typeof body?.id === "string") ids = [body.id];
      } catch { /* no body */ }
    }
    ids = ids.filter(Boolean);
    if (!ids.length) return json({ error: "Missing id(s)" }, 400);
    await deleteMany(env, ids);
    return json({ deleted: ids.length });
  } catch (e: any) {
    return json({ error: e.message || String(e) }, 500);
  }
};
