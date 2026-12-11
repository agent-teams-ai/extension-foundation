import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { request } from "node:https";
import { join } from "node:path";
import { createRegistryTls } from "./registry-tls.ts";

/** Real TLS and Distribution htpasswd configuration, owned by one disposable fixture. */
export async function createHttpsRegistryConfiguration(directory: string, address: string) {
  assert.match(address, /^127\.0\.0\.1:[1-9][0-9]{0,4}$/u);
  const tls = await createRegistryTls(directory, "127.0.0.1");
  const { caFile, wrongCaFile, keyFile, certificateFile } = tls;
  const registryConfig = join(directory, "registry-auth.json");
  const wrongCredentials = join(directory, "registry-auth-wrong.json");
  const missingCredentials = join(directory, "registry-auth-missing.json");
  const htpasswd = join(directory, "htpasswd");
  // Public test-only credential and its bcrypt hash. No product credential is used.
  const username = "fixture";
  const password = "disposable-fixture-only";
  await writeFile(htpasswd, `${username}:$2b$12$B0k2i0p0CMVqDXCtrcJ0VuomeHv1Qk8dFlntJkNKpdauCmf54FjLa\n`, { mode: 0o600 });
  const credential = (value: string): string => Buffer.from(`${username}:${value}`).toString("base64");
  for (const [path, auths] of [
    [registryConfig, { [address]: { auth: credential(password) } }],
    [wrongCredentials, { [address]: { auth: credential("incorrect-fixture-password") } }],
    [missingCredentials, {}],
  ] as const) await writeFile(path, JSON.stringify({ auths }), { mode: 0o600 });
  const ca = await readFile(caFile);
  const status = async (credentials: "valid" | "wrong" | "missing" = "valid") => new Promise<{
    readonly status: number | undefined; readonly challenge: string | undefined;
  }>((resolve, reject) => {
    const authorization = credentials === "missing" ? {} : {
      Authorization: `Basic ${credential(credentials === "valid" ? password : "incorrect-fixture-password")}`,
    };
    const outgoing = request(`https://${address}/v2/`, {
      ca, minVersion: "TLSv1.2", agent: false, signal: AbortSignal.timeout(1_000), headers: authorization,
    }, incoming => {
      incoming.once("error", reject);
      incoming.once("end", () => resolve({ status: incoming.statusCode, challenge: incoming.headers["www-authenticate"] }));
      incoming.resume();
    });
    outgoing.once("error", reject);
    outgoing.end();
  });
  return {
    caFile, wrongCaFile, registryConfig, wrongCredentials, missingCredentials, status,
    opensslVersion: tls.opensslVersion,
    httpConfiguration: `  tls:\n    certificate: ${JSON.stringify(certificateFile)}\n    key: ${JSON.stringify(keyFile)}\n    minimumtls: tls1.2\n`,
    authConfiguration: `auth:\n  htpasswd:\n    realm: ef-disposable-fixture\n    path: ${JSON.stringify(htpasswd)}\n`,
    environment: tls.environment,
  };
}
