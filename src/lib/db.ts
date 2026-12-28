import fs from 'node:fs';
import path from 'node:path';

/**
 * Tiny database layer with one API for two engines:
 *  - PostgreSQL via `pg` when DATABASE_URL is set (production / Supabase)
 *  - PGlite (real Postgres compiled to WASM, in-process) otherwise, so the app runs with zero setup.
 * Both use $1, $2 ... parameters.
 */

export type Row = Record<string, any>;
export interface Db {
  query<T extends Row = any>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Run fn inside a transaction. Throwing rolls back. */
  tx<T>(fn: (q: Db) => Promise<T>): Promise<T>;
  /** Embedded database only: a compressed copy of the whole database, taken while the app keeps running. */
  backup?(): Promise<Uint8Array>;
}

type Engine = { db: Db; ready: Promise<void> };
const g = globalThis as unknown as { __ahadiDb?: Engine };

/** True when the app runs on Cloudflare Workers instead of a normal server. */
export const onWorkers = () => typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';

async function loadPg() {
  const pg = await import('pg');
  // BIGINT and NUMERIC come back as strings by default; amounts are safe as JS numbers here (< 2^53).
  pg.default.types.setTypeParser(20, (v: string) => Number(v));
  pg.default.types.setTypeParser(1700, (v: string) => Number(v));
  pg.default.types.setTypeParser(1082, (v: string) => v); // DATE stays 'YYYY-MM-DD'
  return pg.default;
}

const wrap = (client: { query: (s: string, p?: unknown[]) => Promise<{ rows: any[] }> }): Db => ({
  query: async (sql, params = []) => (await client.query(sql, params)).rows,
  tx: async () => {
    throw new Error('nested transactions are not supported');
  },
});

/**
 * PostgreSQL from a Cloudflare Worker, through Hyperdrive (which keeps the real database connections open).
 * A Worker may not share a connection between requests, so each request gets one of its own. Everything in that
 * request runs one after the other, so a query can never slip into another query's transaction; as with the
 * embedded database, use the `q` passed to tx() inside a transaction, never the outer db.
 * Migrations are not run here (a Worker has no migration files): run `npm run db:migrate` before deploying.
 */
async function makeWorkersPg(): Promise<Db> {
  const pg = await loadPg();
  const { getCloudflareContext } = await import('@opennextjs/cloudflare');
  type Conn = { client: Promise<InstanceType<typeof pg.Client>>; chain: Promise<unknown> };
  const perRequest = new WeakMap<object, Conn>();

  const run = async <T>(fn: (c: InstanceType<typeof pg.Client>) => Promise<T>): Promise<T> => {
    const { env, ctx } = await getCloudflareContext({ async: true });
    let conn = perRequest.get(ctx);
    if (!conn) {
      const connectionString = (env as Record<string, any>).HYPERDRIVE?.connectionString;
      if (!connectionString) throw new Error('Database not connected: add the HYPERDRIVE binding (see docs/cloudflare.md)');
      const client = new pg.Client({ connectionString });
      client.on('error', () => perRequest.delete(ctx)); // connection lost: the next query opens a new one
      conn = { client: client.connect().then(() => client), chain: Promise.resolve() };
      perRequest.set(ctx, conn);
    }
    const { client } = conn;
    const result = conn.chain.catch(() => undefined).then(async () => fn(await client));
    conn.chain = result;
    return result;
  };
  return {
    query: (sql, params = []) => run(async (c) => (await c.query(sql, params)).rows),
    tx: (fn) =>
      run(async (c) => {
        await c.query('BEGIN');
        try {
          const out = await fn(wrap(c));
          await c.query('COMMIT');
          return out;
        } catch (e) {
          await c.query('ROLLBACK').catch(() => undefined);
          throw e;
        }
      }),
  };
}

async function makePg(url: string): Promise<Db> {
  const pg = await loadPg();
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  return {
    query: async (sql, params = []) => (await pool.query(sql, params)).rows,
    tx: async (fn) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const out = await fn(wrap(client));
        await client.query('COMMIT');
        return out;
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

export async function makePglite(dataDir?: string): Promise<Db> {
  const { PGlite, types } = await import('@electric-sql/pglite');
  if (dataDir) fs.mkdirSync(dataDir, { recursive: true });
  const parsers = {
    [types.INT8]: (v: string) => Number(v),
    [types.NUMERIC]: (v: string) => Number(v),
    [types.DATE]: (v: string) => v,
  };
  const pgl = dataDir ? new PGlite(dataDir, { parsers }) : new PGlite({ parsers });
  // PGlite is single-connection; serialise transactions so they never interleave.
  let chain: Promise<unknown> = Promise.resolve();
  const inner = (t: { query: (s: string, p?: unknown[]) => Promise<{ rows: any[] }> }): Db => ({
    query: async (sql, params = []) => (await t.query(sql, params)).rows,
    tx: async () => {
      throw new Error('nested transactions are not supported');
    },
  });
  const db: Db = {
    query: async (sql, params = []) => {
      await chain.catch(() => undefined);
      return (await pgl.query(sql, params)).rows as any[];
    },
    backup: async () => {
      await chain.catch(() => undefined);
      const file = await pgl.dumpDataDir('gzip');
      return new Uint8Array(await file.arrayBuffer());
    },
    tx: (fn) => {
      const run = chain.catch(() => undefined).then(() => pgl.transaction((t) => fn(inner(t))));
      chain = run;
      return run;
    },
  };
  return db;
}

export async function migrate(db: Db, dir = path.join(process.cwd(), 'db', 'migrations')) {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const done = new Set((await db.query<{ name: string }>('SELECT name FROM schema_migrations')).map((r) => r.name));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    await db.tx(async (q) => {
      await execMulti(q, sql);
      await q.query('INSERT INTO schema_migrations(name) VALUES ($1)', [f]);
    });
  }
}

/** Execute a SQL file that contains several statements (handles $$ function bodies). */
async function execMulti(q: Db, sql: string) {
  const stmts: string[] = [];
  let cur = '';
  let inDollar = false;
  for (const line of sql.split('\n')) {
    const trimmed = line.trim();
    if (!inDollar && trimmed.startsWith('--')) continue;
    cur += line + '\n';
    const count = (line.match(/\$\$/g) || []).length;
    if (count % 2 === 1) inDollar = !inDollar;
    // A statement ends at ';' even when a trailing "-- comment" follows it on the same line.
    const code = inDollar ? trimmed : trimmed.replace(/\s*--.*$/, '');
    if (!inDollar && code.endsWith(';')) {
      stmts.push(cur);
      cur = '';
    }
  }
  if (cur.trim()) stmts.push(cur);
  for (const s of stmts) await q.query(s);
}

async function init(): Promise<Engine> {
  if (onWorkers()) return { db: await makeWorkersPg(), ready: Promise.resolve() };
  const url = process.env.DATABASE_URL;
  // PGLITE_DIR lets a second copy (e.g. the browser tests) use its own embedded database folder.
  const dir = process.env.PGLITE_DIR ? path.resolve(process.env.PGLITE_DIR) : path.join(process.cwd(), '.data', 'pglite');
  const db = url ? await makePg(url) : await makePglite(dir);
  const ready = migrate(db);
  return { db, ready };
}

let pending: Promise<Engine> | undefined;
export async function getDb(): Promise<Db> {
  if (!g.__ahadiDb) {
    pending ??= init();
    g.__ahadiDb = await pending;
  }
  await g.__ahadiDb.ready;
  return g.__ahadiDb.db;
}

/** For tests: install a specific database instance. */
export function setDbForTests(db: Db) {
  g.__ahadiDb = { db, ready: Promise.resolve() };
}
