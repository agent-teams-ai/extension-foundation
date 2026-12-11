import assert from "node:assert/strict";
import { copyFile, lstat, readdir, realpath, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { execPath } from "node:process";
import { fileURLToPath } from "node:url";
import { artifactEnvironment, type SignedFixture } from "./artifact-publication.ts";
import { runFile, selectedTools } from "./native-tools.ts";

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export async function writeRegistryCredentials(directory: string, address: string, username: string, password: string) {
  const registryConfig = join(directory, "registry-auth.json");
  const wrongCredentials = join(directory, "registry-auth-wrong.json");
  const missingCredentials = join(directory, "registry-auth-missing.json");
  for (const [path, auths] of [
    [registryConfig, { [address]: { auth: Buffer.from(`${username}:${password}`).toString("base64") } }],
    [wrongCredentials, { [address]: { auth: Buffer.from(`${username}:intentionally-invalid-fixture-credential`).toString("base64") } }],
    [missingCredentials, {}],
  ] as const) {
    await writeFile(path, JSON.stringify({ auths }), { mode: 0o600, flag: "wx" });
    const metadata = await lstat(path);
    assert.ok(metadata.isFile() && !metadata.isSymbolicLink());
    assert.equal(metadata.mode & 0o777, 0o600, "Registry credentials must be private files");
  }
  return { registryConfig, wrongCredentials, missingCredentials };
}

interface RemoteScenario {
  readonly profile: "ghcr" | "harbor";
  readonly stagingRoot: string;
  readonly good: SignedFixture;
  readonly wrongCredentials: string;
  readonly missingCredentials: string;
  readonly environment?: NodeJS.ProcessEnv;
  readonly wrongCaEnvironment?: NodeJS.ProcessEnv;
}

/** Compile the remote receiver against the same cold-installed archive. */
export async function qualifyRemoteRegistry(
  repository: string, directory: string, tools: Pick<Awaited<ReturnType<typeof selectedTools>>, "oras" | "cosign">,
  scenario: RemoteScenario,
) {
  const bundle: unknown = JSON.parse(Buffer.from(scenario.good.signatureBytes).toString("utf8"));
  assert.ok(object(bundle) && object(bundle.messageSignature) && typeof bundle.messageSignature.signature === "string");
  const signature = bundle.messageSignature.signature;
  const changedBundle = { ...bundle, messageSignature: { ...bundle.messageSignature,
    signature: (signature.startsWith("A") ? "B" : "A") + signature.slice(1) } };
  const inputs = {
    tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot: scenario.stagingRoot, good: scenario.good,
    wrongCredentials: scenario.wrongCredentials, missingCredentials: scenario.missingCredentials,
    wrongSignature: { ...scenario.good, signatureBytes: [...Buffer.from(JSON.stringify(changedBundle))] },
  };
  const prefix = scenario.profile + "-remote";
  const inputFile = prefix + "-inputs.ts";
  const configFile = prefix + "-tsconfig.json";
  const output = prefix + "-output";
  await copyFile(join(repository, "tests", "fixtures", "packaged-artifact", "remote-consumer.ts"), join(directory, "remote-consumer.ts"));
  await writeFile(join(directory, inputFile), 'import type { RemoteFixtureInputs } from "./remote-consumer.js";\n'
    + "export const inputs = " + JSON.stringify(inputs, null, 2) + " satisfies RemoteFixtureInputs;\n");
  await writeFile(join(directory, configFile), JSON.stringify({
    extends: "./tsconfig.json", compilerOptions: { outDir: output }, files: ["remote-consumer.ts", inputFile],
  }, null, 2));
  const environment = artifactEnvironment({ ...(scenario.environment ?? process.env), ORAS_EXPERIMENTAL_CONTAINERS_CONFIG: "0" });
  const compile = await runFile(execPath, [join(repository, "node_modules", "typescript", "bin", "tsc"),
    "--project", configFile, "--listFiles", "--pretty", "false"],
  { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024, env: environment });
  const files = compile.stdout.trim().split(/\r?\n/u);
  assert.ok(["remote-consumer.ts", inputFile].every(file => files.includes(join(directory, file))));
  assert.ok(files.some(file => file.includes("@extension-foundation") && file.endsWith("index.d.ts")));
  assert.ok(files.every(file => !file.includes(`${sep}packages${sep}node-artifact${sep}src${sep}`)),
    "The remote receiver must compile against installed public declarations");
  const run = (method: "observeRemote" | "observeRemoteTransportRefusal", selectedEnvironment: NodeJS.ProcessEnv) =>
    runFile(execPath, ["--input-type=module", "-e",
      `import { ${method} } from "./${output}/remote-consumer.js"; `
      + `import { inputs } from "./${output}/${prefix}-inputs.js"; console.log(JSON.stringify(await ${method}(inputs)));`],
    { cwd: directory, timeout: 180_000, maxBuffer: 1024 * 1024, env: artifactEnvironment(selectedEnvironment) });
  if (scenario.wrongCaEnvironment !== undefined) {
    const refusal = await run("observeRemoteTransportRefusal", scenario.wrongCaEnvironment);
    assert.deepEqual(JSON.parse(refusal.stdout), { evaluations: 0, effects: 0 });
  }
  const execution = await run("observeRemote", environment);
  const observed: unknown = JSON.parse(execution.stdout);
  assert.ok(object(observed) && typeof observed.resolved === "string");
  assert.deepEqual(observed.result, { title: "Remote Registry", slug: "remote-registry" });
  assert.deepEqual(observed.failures, [
    { name: "missing-credentials", code: "artifact.transport" },
    { name: "wrong-credentials", code: "artifact.transport" },
    { name: "wrong-signature", code: "artifact.signature" },
  ]);
  assert.equal(observed.admissionRefusalEvaluations, 0);
  assert.equal(observed.admissionRefusalEffects, 0);
  assert.equal(observed.totalEvaluations, 1);
  assert.equal(observed.totalEffects, 1);
  assert.equal(observed.authorityCalls, 4);
  assert.equal(observed.receiverRevocationRefused, true);
  const entry = await realpath(fileURLToPath(observed.resolved));
  assert.ok(entry.startsWith(join(directory, "node_modules") + sep));
  assert.deepEqual(await readdir(scenario.stagingRoot), []);
  return { profile: scenario.profile, untrustedCaRefused: scenario.wrongCaEnvironment !== undefined, ...observed };
}
