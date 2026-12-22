type Row = Record<string, any>;
type Q = (text: string, params?: unknown[]) => Promise<Row[]>;

const SCHEMA = [
  `create table if not exists studios (id text primary key, key_hash text unique not null, created_at timestamptz not null default now())`,
  `create table if not exists mockups (id text primary key, studio_id text not null references studios(id) on delete cascade, share_token text unique not null,
    spec jsonb not null, version int not null default 1, status text not null default 'draft', approved_by text, approved_at timestamptz,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now())`,
  `create index if not exists mockups_studio on mockups(studio_id, updated_at desc)`,
  `create table if not exists versions (mockup_id text not null references mockups(id) on delete cascade, version int not null, spec jsonb not null,
    source text not null, created_at timestamptz not null default now(), primary key (mockup_id, version))`,
  `create table if not exists feedback (id bigint generated always as identity primary key, mockup_id text not null references mockups(id) on delete cascade,
    version int not null, kind text not null, author text not null, body text not null default '', created_at timestamptz not null default now())`,
  `create table if not exists models (id text primary key, studio_id text not null references studios(id) on delete cascade, name text not null,
    tris int not null, size jsonb not null, data bytea not null, created_at timestamptz not null default now())`,
  `create table if not exists images (id text primary key, studio_id text not null references studios(id) on delete cascade, name text not null,
    w int not null, h int not null, type text not null, data bytea not null, created_at timestamptz not null default now())`,
  `alter table models add column if not exists info jsonb`,
  `create index if not exists feedback_mockup on feedback(mockup_id, id)`,
];

async function connect(): Promise<Q> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  let q: Q;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    q = (t, p = []) => sql.query(t, p) as Promise<Row[]>;
  } else {
    if (process.env.VERCEL) throw new Error("DATABASE_URL is not set. Connect a Neon Postgres database to this Vercel project.");
    const { PGlite } = await import("@electric-sql/pglite");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(".data", { recursive: true });
    const pg = new PGlite(".data/pg");
    q = async (t, p = []) => (await pg.query<Row>(t, p as any[])).rows;
  }
  for (const s of SCHEMA) await q(s);
  return q;
}
const g = globalThis as unknown as { __pp?: Promise<Q> };
export const db: Q = async (t, p) => {
  g.__pp ??= connect().catch((e) => { g.__pp = undefined; throw e; });
  return (await g.__pp)(t, p);
};
