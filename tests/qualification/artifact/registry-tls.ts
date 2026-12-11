import assert from "node:assert/strict";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import { join } from "node:path";
import { artifactEnvironment } from "./artifact-publication.ts";
import { runFile } from "./native-tools.ts";

/** One temporary CA and IP-bound server leaf; trust is scoped to native children. */
export async function createRegistryTls(directory: string, hostname: string) {
  assert.equal(isIP(hostname), 4, "The disposable registry TLS profile uses an observed IPv4 address");
  const caFile = join(directory, "ca.pem");
  const wrongCaFile = join(directory, "other-ca.pem");
  const keyFile = join(directory, "server-key.pem");
  const certificateFile = join(directory, "server.pem");
  const emptyCaDirectory = join(directory, "empty-ca-directory");
  const options = { timeout: 30_000, maxBuffer: 1024 * 1024, env: artifactEnvironment() };
  const openssl = await runFile("openssl", ["version"], options);
  assert.match(openssl.stdout, /^OpenSSL (?:3|4)\./u);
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
    + `extendedKeyUsage=serverAuth\nsubjectAltName=IP:${hostname}${hostname === "127.0.0.1" ? ",DNS:localhost" : ""}\n`, { mode: 0o600 });
  await runFile("openssl", ["req", "-new", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256",
    "-noenc", "-subj", `/CN=${hostname}`, "-keyout", keyFile, "-out", signingRequest], options);
  await chmod(keyFile, 0o600);
  await runFile("openssl", ["x509", "-req", "-in", signingRequest, "-CA", caFile,
    "-CAkey", join(directory, "ca-key.pem"), "-CAcreateserial", "-days", "1",
    "-extfile", extensions, "-out", certificateFile], options);
  return {
    caFile, wrongCaFile, keyFile, certificateFile, opensslVersion: openssl.stdout.trim(),
    environment: (selectedCa = caFile) => artifactEnvironment({
      ...process.env, SSL_CERT_FILE: selectedCa, SSL_CERT_DIR: emptyCaDirectory,
      ORAS_EXPERIMENTAL_CONTAINERS_CONFIG: "0",
    }),
  };
}
