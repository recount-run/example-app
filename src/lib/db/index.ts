import "server-only";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { seed } from "./seed";

const INIT_SQL = `
create table if not exists workspaces (
  id text primary key,
  name text not null,
  sandbox boolean not null default false,
  run_id text,
  state jsonb not null,
  last_seq integer not null default 0,
  last_outputs jsonb not null default '[]'::jsonb,
  outputs_total integer not null default 0,
  promoted_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists users (
  id text primary key,
  workspace_id text not null,
  name text not null,
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  id text primary key,
  user_id text not null,
  expires_at timestamptz not null
);
create table if not exists sent_reminders (
  id text primary key,
  workspace_id text not null,
  invoice_id text not null,
  step integer not null,
  "to" text not null,
  sent_at timestamptz not null
);
create table if not exists join_tokens (
  token_hash text primary key,
  workspace_id text not null,
  email text not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
create table if not exists oldbooks_extra (
  id serial primary key,
  kind text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
`;

export type DB = PostgresJsDatabase<typeof schema>;

const g = globalThis as unknown as { __ledgerlyDb?: Promise<DB> };

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  let db: DB;
  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = postgres(url, { prepare: false, max: 5 });
    await client.unsafe(INIT_SQL);
    db = drizzle(client, { schema });
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { mkdirSync } = await import("node:fs");
    mkdirSync("./.data", { recursive: true });
    const client = new PGlite("./.data/pglite");
    await client.exec(INIT_SQL);
    db = drizzle(client, { schema }) as unknown as DB;
  }
  await seed(db);
  return db;
}

export function getDb(): Promise<DB> {
  if (!g.__ledgerlyDb) {
    g.__ledgerlyDb = connect().catch((e) => {
      g.__ledgerlyDb = undefined;
      throw e;
    });
  }
  return g.__ledgerlyDb;
}

export { schema };
