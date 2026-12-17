export const localDatabase = { host: "127.0.0.1", port: 55439, user: "viva", password: "local-only", name: "viva_local" };

export function localDatabaseUrl({ host, port, user, password, name } = localDatabase) {
  return `postgresql://${user}:${password}@${host}:${port}/${name}`;
}

/** The trial commands may only ever reach a database on this computer. */
export function requireLocal(value: string) {
  const { protocol, hostname, search } = new URL(value);
  // A "host" in the query would win over the one in the address.
  if (!/^postgres(ql)?:$/.test(protocol) || !["127.0.0.1", "localhost", "[::1]"].includes(hostname) || search) {
    throw new Error("The local trial only works with a database on this computer.");
  }
  return value;
}

/** Settings for the API and the worker. They win over `.env`, which still gives the keys. */
export function localSettings(url = localDatabaseUrl()) {
  requireLocal(url);
  return {
    DATABASE_URL: url, DIRECT_URL: url, QUEUE_DATABASE_URL: url,
    ASSIGNMENT_INTERVIEWS_ENABLED: "true", VIVA_RECORD_AUDIO: "true",
    // This database has its own job queue, so this worker has to prepare its assignments.
    VIVA_WORKER_PREPARES: "true",
  };
}
