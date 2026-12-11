import assert from "node:assert/strict";
import { copyFile, lstat, mkdir, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { execPath, kill } from "node:process";
import { createRegistryFixture } from "./registry-fixture.ts";
import { runFile, selectedTools } from "./native-tools.ts";

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Qualify existing public HTTPS/auth inputs through the same installed consumer. */
export async function qualifyAuthenticatedRegistry(
  repository: string, temporary: string, directory: string,
  tools: Awaited<ReturnType<typeof selectedTools>>, source: string,
) {
  const owned = join(temporary, "authenticated-registry");
  const publisher = join(owned, "publisher");
  const stagingRoot = join(owned, "staging");
  const symlinkStagingRoot = join(owned, "staging-alias");
  await mkdir(publisher, { recursive: true });
  let registry: Awaited<ReturnType<typeof createRegistryFixture>> | undefined;
  let observations: { readonly opensslVersion: string; readonly failures: readonly string[] } | undefined;
  try {
    await mkdir(stagingRoot);
    await symlink(stagingRoot, symlinkStagingRoot, "dir");
    registry = await createRegistryFixture(publisher, tools, "https");
    const https = registry.https;
    assert.ok(https);
    for (const credentials of ["wrong", "missing"] as const) {
      const response = await https.status(credentials);
      assert.equal(response.status, 401, `Distribution must actually reject ${credentials} credentials`);
      assert.match(response.challenge ?? "", /^Basic\s/iu);
    }
    const good = await registry.publish("authenticated", source);
    const inputs = { tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot, symlinkStagingRoot,
      originalModuleBlob: await registry.moduleBlob(good), expectedModuleBytes: [...Buffer.from(source, "utf8")], good, failures: [] };
    await copyFile(join(repository, "tests", "fixtures", "packaged-artifact", "https-consumer.ts"), join(directory, "https-consumer.ts"));
    await writeFile(join(directory, "https-inputs.ts"), 'import type { FixtureInputs } from "./consumer.js";\n'
      + "export const inputs = " + JSON.stringify(inputs, null, 2) + " satisfies FixtureInputs;\n"
      + "export const wrongCredentials = { ...inputs, good: { ...inputs.good, registryConfig: "
      + JSON.stringify(https.wrongCredentials) + " } } satisfies FixtureInputs;\n"
      + "export const missingCredentials = { ...inputs, good: { ...inputs.good, registryConfig: "
      + JSON.stringify(https.missingCredentials) + " } } satisfies FixtureInputs;\n");
    await writeFile(join(directory, "https-tsconfig.json"), JSON.stringify({
      extends: "./tsconfig.json", compilerOptions: { outDir: "https-output" }, files: ["consumer.ts", "https-consumer.ts", "https-inputs.ts"],
    }, null, 2));
    const compile = await runFile(execPath, [join(repository, "node_modules", "typescript", "bin", "tsc"),
      "--project", "https-tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
    const files = compile.stdout.trim().split(/\r?\n/u);
    assert.ok(["consumer.ts", "https-consumer.ts", "https-inputs.ts"].every(file => files.includes(join(directory, file))),
      "Both observers and their exact inputs must be actual inputs to the strict external compiler");
    assert.ok(files.some(file => file.includes("@extension-foundation") && file.endsWith("index.d.ts")));
    assert.ok(files.every(file => !file.includes(`${sep}packages${sep}node-artifact${sep}src${sep}`)),
      "The TLS consumer must compile against installed package declarations");
    const failures: string[] = [];
    for (const [name, input, environment] of [
      ["untrusted-ca", "inputs", https.environment(https.wrongCaFile)],
      ["wrong-credentials", "wrongCredentials", https.environment()],
      ["missing-credentials", "missingCredentials", https.environment()],
    ] as const) {
      const execution = await runFile(execPath, ["--input-type=module", "-e",
        'import { observeTransportRefusal } from "./https-output/https-consumer.js"; '
        + `import { ${input} as inputs } from "./https-output/https-inputs.js"; console.log(JSON.stringify(await observeTransportRefusal(inputs)));`],
      { cwd: directory, timeout: 60_000, maxBuffer: 1024 * 1024, env: environment });
      assert.deepEqual(JSON.parse(execution.stdout), { evaluations: 0, effects: 0 });
      assert.deepEqual(await readdir(stagingRoot), [], "A rejected TLS/auth request must release its own staging");
      failures.push(name);
    }
    const execution = await runFile(execPath, ["--input-type=module", "-e",
      'import { observe } from "./https-output/consumer.js"; import { inputs } from "./https-output/https-inputs.js"; console.log(JSON.stringify(await observe(inputs)));'],
    { cwd: directory, timeout: 120_000, maxBuffer: 1024 * 1024, env: https.environment() });
    const result: unknown = JSON.parse(execution.stdout);
    assert.ok(object(result));
    assert.deepEqual(result.result, [{ title: "Early Work", slug: "early-work" }, { title: "Second Edition", slug: "second-edition" }]);
    assert.equal(result.totalEvaluations, 3);
    assert.equal(result.totalEffects, 2);
    assert.equal(result.authorityCalls, 3);
    assert.equal(result.capturedBytesSurvivedSubstitution, true);
    assert.deepEqual(await readdir(stagingRoot), []);
    observations = { opensslVersion: https.opensslVersion, failures };
  } finally {
    // The process must release the listener and storage before its private keys,
    // registry credentials, signature material and owned staging are removed.
    await registry?.close();
    await rm(owned, { recursive: true, force: true });
  }
  assert.ok(registry && observations);
  assert.throws(() => kill(registry.processId, 0), (error: unknown) =>
    error instanceof Error && "code" in error && error.code === "ESRCH");
  await assert.rejects(lstat(owned), (error: unknown) =>
    error instanceof Error && "code" in error && error.code === "ENOENT");
  return { transport: "https", authentication: "basic", trust: "disposable-ca", ...observations,
    registryPhysicallyStopped: true, ownedCredentialsAndKeysRemoved: true };
}
