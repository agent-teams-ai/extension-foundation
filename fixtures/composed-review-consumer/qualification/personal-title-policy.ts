import assert from "node:assert/strict";
import { join, isAbsolute } from "node:path";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";

/** Private TEST owner policy, not an LMU authority, history store or public runtime. */
export interface PersonalTitleBasis {
  readonly user: string;
  readonly workspace: string;
  readonly installation: string;
  readonly domainId: string;
  readonly artifacts: readonly string[];
  readonly policyRevision: string;
  readonly configurationRevision: string;
  readonly authorityRevision: string;
  readonly permission: "personal-title/button/self";
  readonly candidate: unknown;
}
export const personalTitleBasisKey = (value: PersonalTitleBasis): string => JSON.stringify([
  value.user, value.workspace, value.installation, value.domainId, [...value.artifacts].sort(), value.policyRevision,
  value.configurationRevision, value.authorityRevision, value.permission, value.candidate,
]);
const literal = (value: string): string => "'" + value.replaceAll("'", "''") + "'";
const identifier = (value: string) => {
  assert.match(value, /^[A-Za-z0-9/_-]{1,96}$/u, "personal.invalid-identity");
  return value;
};
interface Row { readonly basis: string; readonly confirmed: boolean; readonly revoked: boolean; readonly attempt: string | null }

/**
 * Only consent/trial/reservation live here. LMU remains the sole head, update,
 * receipt and reconciliation owner. Uses the existing disposable PG cluster.
 */
export function createPersonalTitlePolicy(input: {
  readonly socket: string;
  readonly bin: string;
  readonly current: () => PersonalTitleBasis;
}) {
  assert.ok(isAbsolute(input.bin));
  const finite = createProcessExecutor(createNodeProcessAdapter());
  const sql = async (statement: string): Promise<string> => {
    const result = await finite.run({ command: join(input.bin, "psql"), args: ["--no-psqlrc", "--no-password",
      "--quiet", "--tuples-only", "--no-align", "--host", input.socket, "--username", "ef_owner",
      "--dbname", "postgres", "--set", "ON_ERROR_STOP=1", "--command", statement],
    cwd: process.cwd(), timeoutMs: 10_000, maxCaptureBytesTotal: 65536, strictUtf8: true });
    if (result.exitCode !== 0 || result.signal !== null) throw new Error("personal.storage-unavailable");
    return result.stdout.trim();
  };
  const read = async (id: string): Promise<Row | undefined> => {
    const text = await sql("SELECT json_build_object('basis',basis,'confirmed',confirmed,'revoked',revoked,'attempt',attempt)::text " +
      "FROM ef_test_personal_title WHERE id=" + literal(identifier(id)));
    if (text === "") return undefined;
    const value: unknown = JSON.parse(text);
    assert.ok(value !== null && typeof value === "object" && "basis" in value && typeof value.basis === "string" &&
      "confirmed" in value && typeof value.confirmed === "boolean" && "revoked" in value && typeof value.revoked === "boolean" &&
      "attempt" in value && (value.attempt === null || typeof value.attempt === "string"), "personal.invalid-record");
    return value as Row;
  };
  const current = (key: string) => personalTitleBasisKey(input.current()) === key;
  return Object.freeze({
    install: () => sql("CREATE TABLE IF NOT EXISTS ef_test_personal_title (id text PRIMARY KEY, domain_id text NOT NULL, basis text NOT NULL, " +
      "confirmed boolean NOT NULL DEFAULT false, revoked boolean NOT NULL DEFAULT false, attempt text, UNIQUE(domain_id,attempt))"),
    /** Caller is the trusted TEST owner, never the author endpoint. Trial must close fully before this returns. */
    trial: async (id: string, basis: PersonalTitleBasis, run: () => Promise<{ readonly successful: boolean; readonly cleanupComplete: boolean }>) => {
      identifier(id);
      const key = personalTitleBasisKey(basis);
      const domainId = basis.domainId;
      if (!current(key)) return false;
      const result = await run();
      if (!result.successful || !result.cleanupComplete || !current(key)) return false;
      await sql("INSERT INTO ef_test_personal_title(id,domain_id,basis) VALUES(" + literal(id) + "," + literal(domainId) +
        "," + literal(key) + ") ON CONFLICT DO NOTHING");
      return (await read(id))?.basis === key;
    },
    confirm: async (id: string, basis: PersonalTitleBasis) => {
      const key = personalTitleBasisKey(basis);
      if (!current(key)) return false;
      return await sql("UPDATE ef_test_personal_title SET confirmed=true WHERE id=" + literal(identifier(id)) +
        " AND basis=" + literal(key) + " AND NOT revoked AND attempt IS NULL RETURNING id") === id;
    },
    revoke: (id: string) => sql("UPDATE ef_test_personal_title SET revoked=true WHERE id=" + literal(identifier(id))),
    inspect: read,
    /**
     * Commit a one-consent/one-attempt reservation before calling LMU. A prior
     * reservation only consults the original; unknown never authorizes a retry.
     * Reconcile is supplied by the same existing LMU owner, not implemented here.
     */
    begin: async <T, O>(id: string, attempt: string, basis: PersonalTitleBasis, ports: {
      readonly start: () => T;
      readonly original: (attempt: string) => Promise<O>;
      readonly reconcile: () => Promise<unknown>;
    }): Promise<{ readonly status: "started"; readonly result: T } | { readonly status: "observed"; readonly original: O } |
      { readonly status: "refused"; readonly reason: "stale-basis" | "consent-unavailable" | "consent-already-used" }> => {
      identifier(id); identifier(attempt);
      const key = personalTitleBasisKey(basis);
      if (!current(key)) return { status: "refused", reason: "stale-basis" };
      const reserved = await sql("UPDATE ef_test_personal_title SET attempt=" + literal(attempt) + " WHERE id=" + literal(id) +
        " AND basis=" + literal(key) + " AND confirmed AND NOT revoked AND attempt IS NULL RETURNING id");
      if (reserved === id) {
        if (!current(key)) return { status: "refused", reason: "stale-basis" };
        return { status: "started", result: ports.start() };
      }
      const row = await read(id);
      if (row === undefined || row.basis !== key || !row.confirmed || row.revoked) return { status: "refused", reason: "consent-unavailable" };
      if (row.attempt !== attempt) return { status: "refused", reason: "consent-already-used" };
      await ports.reconcile();
      return { status: "observed", original: await ports.original(attempt) };
    },
  });
}
