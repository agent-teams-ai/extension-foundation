import assert from "node:assert/strict";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { request } from "node:https";
import { join } from "node:path";
import { runFile } from "./native-tools.ts";

/** Real TLS and Distribution htpasswd configuration, owned by one disposable fixture. */
export async function createHttpsRegistryConfiguration(directory: string, address: string) {
  assert.match(address, /^127\.0\.0\.1:[1-9][0-9]{0,4}$/u);
  const caFile = join(directory, "ca.pem");
  const wrongCaFile = join(directory, "other-ca.pem");
  const keyFile = join(directory, "server-key.pem");
  const certificateFile = join(directory, "server.pem");
  const emptyCaDirectory = join(directory, "empty-ca-directory");
  const registryConfig = join(directory, "registry-auth.json");
  const wrongCredentials = join(directory, "registry-auth-wrong.json");
  const missingCredentials = join(directory, "registry-auth-missing.json");
  const htpasswd = join(directory, "htpasswd");
  const options = { timeout: 30_000, maxBuffer: 1024 * 1024 };
  const openssl = await runFile("openssl", ["version"], options);
  assert.match(openssl.stdout, /^OpenSSL (?:3|4)\./u, "The TLS fixture requires a supported OpenSSL tool");
  await mkdir(emptyCaDirectory);
  for (const [name, certificate] of [["ca", caFile], ["other-ca", wrongCaFile]] as const) {
    const key = join(directory, `${name}-key.pem`);
    await runFile("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256",
      "-noenc", "-days", "1", "-subj", `/CN=EF disposable ${name}`,
      "-addext", "basicConstraints=critical,CA:TRUE", "-addext", "keyUsage=critical,keyCertSign,cRLSign",
      "-keyout", key, "-out", certificate], options);
    await chmod(key, 0o600);
  }
  const signingRequest = join(directory, "server.csr");
  const extensions = join(directory, "server-extensions.cnf");
  await writeFile(extensions, "basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n"
    + "extendedKeyUsage=serverAuth\nsubjectAltName=IP:127.0.0.1,DNS:localhost\n", { mode: 0o600 });
  await runFile("openssl", ["req", "-new", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256",
    "-noenc", "-subj", "/CN=localhost", "-keyout", keyFile, "-out", signingRequest], options);
  await chmod(keyFile, 0o600);
  await runFile("openssl", ["x509", "-req", "-in", signingRequest, "-CA", caFile,
    "-CAkey", join(directory, "ca-key.pem"), "-CAcreateserial", "-days", "1",
    "-extfile", extensions, "-out", certificateFile], options);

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
    opensslVersion: openssl.stdout.trim(),
    httpConfiguration: `  tls:\n    certificate: ${JSON.stringify(certificateFile)}\n    key: ${JSON.stringify(keyFile)}\n    minimumtls: tls1.2\n`,
    authConfiguration: `auth:\n  htpasswd:\n    realm: ef-disposable-fixture\n    path: ${JSON.stringify(htpasswd)}\n`,
    // Go's ordinary Linux trust-store inputs apply only to the selected child.
    // Keeping the CA directory empty makes the wrong-CA control independent of
    // any additional machine-owned trust roots. No TLS verification is bypassed.
    environment: (selectedCa = caFile) => ({ ...process.env,
      SSL_CERT_FILE: selectedCa, SSL_CERT_DIR: emptyCaDirectory, ORAS_EXPERIMENTAL_CONTAINERS_CONFIG: "0" }),
  };
}
