import { getCloudflareContext } from '@opennextjs/cloudflare';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

type Db = ReturnType<typeof drizzle<typeof schema>>;
type HyperdriveEnv = { HYPERDRIVE?: { connectionString?: string } };

const make = (connectionString: string) =>
  drizzle(
    postgres(connectionString, {
      max: 5,
      // Do NOT use prepare: false with Hyperdrive; Cloudflare warns queries can hang.
      prepare: true,
      // The schema has no array columns, so skip the type round-trip.
      fetch_types: false,
    }),
    { schema },
  );

// Workers: one client per request. Sockets are bound to the request context, so reusing a
// module-level client across requests throws "Cannot perform I/O ... different request".
// Hyperdrive owns the real pool, so a client per request is cheap. The context object returned
// by getCloudflareContext() is the AsyncLocalStorage store, which is unique per request.
const perRequest = new WeakMap<object, Db>();
// Local Node (seed, db:push, next dev) has no request context, so a process-wide client is fine.
let nodeDb: Db | undefined;

function workerDb(): Db | null {
  try {
    const context = getCloudflareContext() as { env: HyperdriveEnv };
    const connectionString = context.env?.HYPERDRIVE?.connectionString;
    if (!connectionString) return null;
    let db = perRequest.get(context);
    if (!db) {
      db = make(connectionString);
      perRequest.set(context, db);
    }
    return db;
  } catch {
    return null;
  }
}

function localDb(): Db {
  if (!nodeDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('No HYPERDRIVE binding and no DATABASE_URL');
    nodeDb = make(url);
  }
  return nodeDb;
}

// Lazily resolve on first query so the Hyperdrive binding exists.
export const db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = workerDb() ?? localDb();
    return (real as never)[prop as keyof Db];
  },
});
