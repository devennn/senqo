import pg from "pg";

/**
 * Integration tests receive DATABASE_URL with the docker-network hostname
 * (`@postgres:`) from .env, which only resolves inside the compose network. On the
 * host that name is unreachable, so tests rewrite it to the published 127.0.0.1
 * port — but *inside* a container 127.0.0.1 is wrong and the original hostname
 * works. Resolve by reachability: keep the original URL unless the rewritten one
 * actually accepts a connection.
 */
export async function resolveIntegrationDatabaseUrl(): Promise<string | undefined> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !databaseUrl.includes("@postgres:")) return databaseUrl;

  const candidate = databaseUrl.replace("@postgres:", "@127.0.0.1:");
  if (await canConnect(candidate)) return candidate;
  return databaseUrl;
}

async function canConnect(connectionString: string): Promise<boolean> {
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
    await client.query("select 1");
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => undefined);
  }
}
