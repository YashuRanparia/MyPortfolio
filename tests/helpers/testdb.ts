import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { pushSchema } from 'drizzle-kit/api';
import * as schema from '../../src/db/schema';

// In-memory Postgres (WASM) with the real schema: integration tests never touch a real database.
export async function makeDb() {
  const db = drizzle(new PGlite(), { schema });
  const { apply } = await pushSchema(schema, db as never);
  await apply();
  return db;
}

// Typed loosely: the app's `db` is postgres-js in types but pglite at runtime under test.
export const resetDb = (db: { execute: (q: ReturnType<typeof sql>) => unknown }) =>
  db.execute(sql`truncate admins, nodes, settings, login_attempts, audit_log restart identity cascade`);
