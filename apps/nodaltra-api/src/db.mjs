import { Client } from "pg";

export class DatabaseUnavailableError extends Error {
  constructor(message = "PostgreSQL/Hyperdrive no está configurado.") {
    super(message);
    this.name = "DatabaseUnavailableError";
    this.code = "DATABASE_UNAVAILABLE";
    this.status = 503;
  }
}

/** Hyperdrive owns the origin pool. Never share a pg Client across Worker invocations. */
export function createPgPool(env) {
  return {
    async connect() {
      const connectionString = env?.HYPERDRIVE?.connectionString;
      if (typeof connectionString !== "string" || !connectionString) throw new DatabaseUnavailableError();
      const client = new Client({
        connectionString,
        connectionTimeoutMillis: 5000,
        statement_timeout: 7000,
        query_timeout: 8000,
        application_name: "nodaltra-edge-api"
      });
      await client.connect();
      let released = false;
      return {
        query: client.query.bind(client),
        release() {
          if (released) return;
          released = true;
          void client.end().catch(() => {});
        }
      };
    }
  };
}

export async function withTransaction(pool, handler) {
  const client = await pool.connect();
  let open = false;
  try {
    await client.query("BEGIN");
    open = true;
    const result = await handler(client);
    await client.query("COMMIT");
    open = false;
    return result;
  } catch (error) {
    if (open) { try { await client.query("ROLLBACK"); } catch {} }
    throw error;
  } finally {
    client.release();
  }
}

export async function checkDatabase(pool) {
  return withTransaction(pool, async client => {
    const result = await client.query("SELECT 1 AS ok");
    return result.rows?.[0]?.ok === 1;
  });
}