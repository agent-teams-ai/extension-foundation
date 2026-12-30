import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { promisify } from "node:util";
import { parse as parseYaml } from "yaml";

import {
  checkFeatureModuleProfile,
  checkPlatformModules,
  PROFILE_DOCUMENT,
  PROFILE_PATH,
  validateFeatureModuleProfile,
  validateTitleTestProfile,
  TITLE_PROFILE_PATH,
} from "../architecture/checks/feature-module-standard-profile.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFile(join(root, path), "utf8");
type Input = Parameters<typeof validateFeatureModuleProfile>[0];
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const object = (value: unknown): Record<string, unknown> => {
  assert.ok(isObject(value));
  return value;
};
function at(value: unknown, ...path: readonly string[]): unknown {
  for (const field of path) value = object(value)[field];
  return value;
}
const objectAt = (value: unknown, ...path: readonly string[]): Record<string, unknown> => object(at(value, ...path));
const arrayAt = (value: unknown, ...path: readonly string[]): unknown[] => {
  const result = at(value, ...path);
  assert.ok(Array.isArray(result));
  return result;
};
const stringAt = (value: unknown, ...path: readonly string[]): string => {
  const result = at(value, ...path);
  assert.equal(typeof result, "string");
  if (typeof result !== "string") assert.fail("expected string");
  return result;
};
const textAt = (values: readonly string[], index: number): string => {
  const value = values.at(index);
  assert.notEqual(value, undefined);
  if (value === undefined) assert.fail("fixture source is absent");
  return value;
};
const input: Input = {
  profile: JSON.parse(await read(PROFILE_PATH)),
  manifest: JSON.parse(await read("package.json")),
  catalog: JSON.parse(await read("architecture/package-catalog.json")),
  policyCatalog: JSON.parse(await read("architecture/package-policy-catalog.json")),
  document: await read(PROFILE_DOCUMENT),
  index: await read("docs/README.md"),
  navigation: await read("AGENTS.md"),
  sourcePolicy: parseYaml(await read("architecture/foundation/source-dependencies.yaml")),
  workflow: parseYaml(await read(".github/workflows/ci.yml")),
};

test("checked-in profile binds only the five accepted provisional package identities", async () => {
  await checkFeatureModuleProfile(root);
  assert.equal(at(input, "profile", "standard", "sha256"), "cfa088ef7396139554fe5e3bcc839271b23299c6b60c569a3a7f1cd7c9f0bc6c");
  assert.equal(at(input, "profile", "status"), "provisional-packages");
  assert.equal(at(input, "profile", "conformance", "structural"), "scoped");
  assert.equal(at(input, "profile", "conformance", "runtime"), "not-claimed");
  assert.equal(at(input, "profile", "productionEvidence", "catalog"), "architecture/package-catalog.json");
});

test("rejects authority drift, silent scope changes and false conformance", async context => {
  const mutations: readonly (readonly [string, (value: Input) => void, RegExp])[] = [
    ["digest", value => { objectAt(value, "profile", "standard").sha256 = "a".repeat(64); }, /standard identity/u],
    ["moving revision", value => { objectAt(value, "profile", "standard").revision = "main"; }, /standard identity/u],
    ["scope", value => { objectAt(value, "profile", "scope").productionRoots = []; }, /scope/u],
    ["mapping", value => { objectAt(value, "profile", "mapping").featureRoot = "src"; }, /mapping/u],
    ["local extensions", value => { objectAt(value, "profile", "localExtensions").composition = "dynamic-host"; }, /local extensions/u],
    ["deviation", value => { objectAt(value, "profile").deviations = [{ reason: "skip" }]; }, /deviations/u],
    ["claim", value => { objectAt(value, "profile", "conformance").structural = "passed"; }, /conformance/u],
    ["runtime claim", value => { objectAt(value, "profile", "conformance").runtime = "passed"; }, /conformance/u],
    ["evidence obligation", value => { arrayAt(value, "profile", "productionEvidence", "obligations").pop(); }, /production evidence/u],
    ["evidence catalog", value => { objectAt(value, "profile", "productionEvidence").catalog = "architecture/other.json"; }, /production evidence/u],
    ["public surface widened", value => { arrayAt(object(arrayAt(value, "profile", "publicSurfaces")[0]), "paths").push("packages/core/src/features/manifest/private.ts"); }, /public surfaces/u],
    ["unknown field", value => { objectAt(value, "profile").skip = true; }, /profile fields/u],
    ["unowned package", value => {
      arrayAt(value, "catalog", "packages").push({ id: "new-package", path: "packages/new-package" });
      objectAt(value, "policyCatalog", "packages")["new-package"] = { features: ["new-feature"] };
    }, /must remain a classified package/u],
  ];
  for (const [name, mutate, expected] of mutations) await context.test(name, () => {
    const value = structuredClone(input); mutate(value);
    assert.throws(() => validateFeatureModuleProfile(value), expected);
  });
});

test("S8 connections remains an exact FMS platform feature", async context => {
  validateFeatureModuleProfile(input);
  const host = (value: Input): Record<string, unknown> => {
    const entry = arrayAt(value, "profile", "platformModules").map(object)
      .find(module => module.package === "packages/host");
    assert.ok(entry);
    return entry;
  };
  await context.test("omitting the declared feature is rejected", () => {
    const value = structuredClone(input);
    const entry = host(value);
    const features = arrayAt(entry, "features");
    assert.ok(features.includes("connections"));
    entry.features = features.filter(feature => feature !== "connections");
    assert.throws(() => validateFeatureModuleProfile(value), /platform modules differs from reviewed adoption/u);
  });
  await context.test("an additional feature without catalog provenance is rejected", () => {
    const value = structuredClone(input);
    arrayAt(host(value), "features").push("connections-preview");
    assert.throws(() => validateFeatureModuleProfile(value), /platform modules differs from reviewed adoption/u);
  });
});

test("Kit trial remains an exact FMS platform feature", async context => {
  validateFeatureModuleProfile(input);
  const kit = (value: Input): Record<string, unknown> => {
    const entry = arrayAt(value, "profile", "platformModules").map(object)
      .find(module => module.package === "packages/kit");
    assert.ok(entry);
    return entry;
  };
  await context.test("omitting the declared trial feature is rejected", () => {
    const value = structuredClone(input);
    const entry = kit(value);
    const features = arrayAt(entry, "features");
    assert.ok(features.includes("trial"));
    entry.features = features.filter(feature => feature !== "trial");
    assert.throws(() => validateFeatureModuleProfile(value), /platform modules differs from reviewed adoption/u);
  });
  await context.test("an additional trial feature without catalog provenance is rejected", () => {
    const value = structuredClone(input);
    arrayAt(kit(value), "features").push("trial-preview");
    assert.throws(() => validateFeatureModuleProfile(value), /platform modules differs from reviewed adoption/u);
  });
});

test("rejects removed, no-op and nonblocking enforcement", async context => {
  const script = (value: Input, key: string, command: string): void => { objectAt(value, "manifest", "scripts")[key] = command; };
  const drop = (value: Input, key: string, command: string): void => script(value, key, stringAt(value, "manifest", "scripts", key).split(" && ").filter(item => item !== `pnpm ${command}`).join(" && "));
  const mutations: readonly (readonly [string, (value: Input) => void])[] = [
    ["mandatory file removed", value => script(value, "evidence:custody:test", "agent-teams-node-test --contract architecture/foundation/required-node-tests.json -- tests/architecture-topology.test.mjs")],
    ["mandatory runner replaced", value => script(value, "evidence:custody:test", "node --test tests/evidence-custody.test.mjs")],
    ["production source campaign removed", value => drop(value, "architecture:check", "architecture:package-source:test")],
    ["production source campaign replaced", value => script(value, "architecture:package-source:test", "node -e ''")],
    ["critical full gate removed", value => drop(value, "architecture:check", "evidence:custody:test")],
    ["critical fast gate removed", value => drop(value, "architecture:check:fast", "evidence:custody:test")],
    ["missing leaf", value => { delete objectAt(value, "manifest", "scripts")["architecture:feature-module-profile"]; }],
    ["no-op leaf", value => script(value, "architecture:topology:check", "node -e ''")],
    ["missing full path", value => script(value, "check", "pnpm typecheck")],
    ["missing fast path", value => script(value, "check:fast", "pnpm typecheck")],
    ["hidden as echo", value => script(value, "check", "echo pnpm architecture:check")],
    ["swallowed failure", value => script(value, "architecture:check", stringAt(value, "manifest", "scripts", "architecture:check") + " || true")],
    ["profile tests removed", value => drop(value, "architecture:check:fast", "architecture:feature-module-profile:test")],
    ["CI removed", value => { objectAt(value, "workflow", "jobs", "check").steps = []; }],
    ["CI skipped", value => { objectAt(value, "workflow", "jobs", "check").if = false; }],
    ["CI soft failure", value => { objectAt(value, "workflow", "jobs", "check")["continue-on-error"] = true; }],
  ];
  for (const [name, mutate] of mutations) await context.test(name, () => {
    const value = structuredClone(input); mutate(value);
    assert.throws(() => validateFeatureModuleProfile(value), /FMS profile:/u);
  });
});

test("rejects unreachable documentation and development boundary drift", async context => {
  for (const key of ["document", "index", "navigation"] as const) await context.test(key, () => {
    const value = { ...structuredClone(input), [key]: "" };
    assert.throws(() => validateFeatureModuleProfile(value), /FMS profile:/u);
  });
  const value = structuredClone(input);
  const boundary = arrayAt(value, "sourcePolicy", "boundaries").map(object).find(candidate => candidate.id === "repository.architecture-checks");
  assert.ok(boundary);
  boundary.dependencyMode = "runtime";
  assert.throws(() => validateFeatureModuleProfile(value), /governed development entrypoint/u);
});

test("production scope cannot lose coverage or invert either pure policy", async context => {
  for (const id of ["package.extension.core.feature.contributions", "package.extension.node-artifact.feature.verified-artifact.kernel", "package.extension.catalog.feature.catalog-resolution"]) {
    await context.test(id, () => {
      const value = structuredClone(input);
      const boundary = arrayAt(value, "sourcePolicy", "boundaries").map(object).find(candidate => candidate.id === id);
      assert.ok(boundary);
      object(boundary.allow).builtins = ["node:fs"];
      assert.throws(() => validateFeatureModuleProfile(value), /pure policy dependencies/u);
    });
  }
  for (const field of ["governedRoots", "packageRoots"]) await context.test(field, () => {
    const value = structuredClone(input);
    objectAt(value, "sourcePolicy")[field] = [];
    assert.throws(() => validateFeatureModuleProfile(value), /remain (?:governed|a classified package)/u);
  });
  await context.test("the WASM build cannot leave development ownership", () => {
    const value = structuredClone(input);
    const boundary = arrayAt(value, "sourcePolicy", "boundaries").map(object).find(candidate => candidate.id === "repository.artifact-planner-build");
    assert.ok(boundary);
    boundary.dependencyMode = "runtime";
    assert.throws(() => validateFeatureModuleProfile(value), /governed development boundary/u);
  });
  for (const field of ["roots", "entrypoints"] as const) await context.test(`the WASM build has exact ${field}`, () => {
    const value = structuredClone(input);
    const boundary = arrayAt(value, "sourcePolicy", "boundaries").map(object).find(candidate => candidate.id === "repository.artifact-planner-build");
    assert.ok(boundary);
    boundary[field] = ["packages/artifact-planner/build.ts"];
    assert.throws(() => validateFeatureModuleProfile(value), /governed development boundary/u);
  });
});

test("Title TEST profile rejects stale pins, scope, evidence and no-op paths", async context => {
  const title = { profile: JSON.parse(await read(TITLE_PROFILE_PATH)), manifest: structuredClone(input.manifest),
    enforcementConfigurationSha256: "0eb8ccf4d142bf172b935d251fb7e3328fa61773ba0dd624a3b581db34818b99",
    sourcePolicy: structuredClone(input.sourcePolicy), workspace: parseYaml(await read("pnpm-workspace.yaml")), evidenceSha256: "31d543ab033be386ee47394d3831b8c7ab1a063cbbd10a43a046fc80d2f7c348" };
  validateTitleTestProfile(title);
  const mutations: readonly (readonly [string, (value: typeof title) => void])[] = [
    ["moving pin", value => { objectAt(value, "profile", "standard").revision = "main"; }],
    ["old pin", value => { objectAt(value, "profile", "standard").revision = "a89136533ee2fbb3072dcb116efcf25f920ebe2e"; }],
    ["prior reviewed source", value => { objectAt(value, "profile", "standard").revision = "2adf2ea794cbdccede514798385fccce65a9fb45"; }],
    ["prior retained packet", value => { value.evidenceSha256 = "e08a8e7c067e953f4ae7b79d5cf96b35fbea4cf237f1864bee14e6efa7a27a58"; }],
    ["old pin", value => { objectAt(value, "profile", "standard").revision = "2d0181928915e3f35de9a453d5548219a64a1ae6"; }],
    ["compiler configuration path", value => { objectAt(value, "profile", "enforcementConfiguration").path = "tsconfig.json"; }],
    ["compiler configuration bytes", value => { value.enforcementConfigurationSha256 = "a".repeat(64); }],
    ["scope", value => { objectAt(value, "profile", "scope").composition = "fixtures"; }],
    ["C6 static profile removed", value => { arrayAt(value, "profile", "profiles").pop(); }],
    ["C6 source scope removed", value => { delete objectAt(value, "profile", "scope").providerRemovalComposition; }],
    ["layout", value => { object(value.profile).layout = "all-fixtures-adopted"; }],
    ["evidence pin", value => { objectAt(value, "profile", "evidence").sha256 = "a".repeat(64); }],
    ["evidence bytes", value => { value.evidenceSha256 = "a".repeat(64); }],
    ["no-op leaf", value => { objectAt(value, "manifest", "scripts")["qualification:title-cms:check"] = "node -e ''"; }],
    ["missing leaf", value => { delete objectAt(value, "manifest", "scripts")["qualification:title-cms:check"]; }],
    ["removed full path", value => { objectAt(value, "manifest", "scripts").check = "pnpm architecture:check"; }],
    ["removed fast path", value => { objectAt(value, "manifest", "scripts")["check:fast"] = "pnpm architecture:check:fast"; }],
    ["cohort", value => { objectAt(value, "manifest", "devDependencies")["@get-modular/conformance"] = "latest"; }],
    ["catalog cohort", value => { objectAt(value, "workspace", "catalog")["@get-modular/conformance"] = "0.1.0"; }],
    ["source roots", value => { object(value.sourcePolicy).governedRoots = []; }],
    ["source root prefix collision", value => {
      object(value.sourcePolicy).governedRoots = ["fixtures/composed-review-consumer-other"];
    }],
    ["source boundary prefix collision", value => {
      const boundary = arrayAt(value, "sourcePolicy", "boundaries").map(object)
        .find(item => item.id === "repository.composed-review-consumer");
      assert.ok(boundary);
      boundary.roots = ["fixtures/composed-review-consumer-other"];
    }],
    ["source entrypoint", value => {
      const path = "fixtures/composed-review-consumer/chain-wasm-conformance.ts";
      const boundary = arrayAt(value, "sourcePolicy", "boundaries").map(object)
        .find(item => arrayAt(item, "roots").some(root => typeof root === "string" && (path === root || path.startsWith(`${root}/`))));
      assert.ok(boundary);
      boundary.entrypoints = arrayAt(boundary, "entrypoints").filter(item => item !== path);
    }],
  ];
  for (const [name, mutate] of mutations) await context.test(name, () => {
    const candidate = structuredClone(title); mutate(candidate);
    assert.throws(() => validateTitleTestProfile(candidate), /FMS profile:/u);
  });
});

test("filesystem check fails closed for absent files and ambiguous JSON", async () => {
  const fixture = await mkdtemp(join(tmpdir(), "ext-fo-fms-"));
  try {
    await assert.rejects(checkFeatureModuleProfile(fixture), /ENOENT/u);
    const paths = [
      PROFILE_PATH,
      "packages/host/src/features/actions/collection.ts",
      "packages/core/src/features/manifest/canonical-json.ts",
      "packages/core/src/features/ui/typed-edit.ts",
      TITLE_PROFILE_PATH,
      "tsconfig.title-cms.json",
      "pnpm-workspace.yaml",
      "fixtures/composed-review-consumer/chain-wasm-composition.ts",
      "fixtures/composed-review-consumer/chain-wasm-conformance.ts",
      "fixtures/composed-review-consumer/qualification/title-cms.test.ts",
      "fixtures/composed-review-consumer/qualification/title-provider-removal-composition.ts",
      "fixtures/composed-review-consumer/qualification/title-provider-removal-conformance.ts",
      "fixtures/composed-review-consumer/qualification/title-provider-removal.ts",
      PROFILE_DOCUMENT,
      "package.json",
      "architecture/package-catalog.json",
      "architecture/package-policy-catalog.json",
      "docs/README.md",
      "AGENTS.md",
      "architecture/foundation/source-dependencies.yaml",
      ".github/workflows/ci.yml",
      ...arrayAt(input, "profile", "authorities").map(value => { assert.equal(typeof value, "string"); return String(value); }),
    ];
    for (const path of paths) {
      await mkdir(dirname(join(fixture, path)), { recursive: true });
      await writeFile(join(fixture, path), await read(path));
    }
    const evidencePath = "docs/research/evidence/cms-review-1f16208.tar.gz";
    await mkdir(dirname(join(fixture, evidencePath)), { recursive: true });
    await writeFile(join(fixture, evidencePath), await readFile(join(root, evidencePath)));
    await checkFeatureModuleProfile(fixture);
    await writeFile(join(fixture, "tsconfig.title-cms.json"), '{"compilerOptions":{"noEmit":true}}');
    await assert.rejects(checkFeatureModuleProfile(fixture), /compiler configuration bytes/u);
    await writeFile(join(fixture, "tsconfig.title-cms.json"), await read("tsconfig.title-cms.json"));
    await writeFile(join(fixture, PROFILE_PATH), '{"status":"pre-production","status":"active"}');
    await assert.rejects(checkFeatureModuleProfile(fixture), /DUPLICATE_JSON_KEY/u);
    await writeFile(join(fixture, PROFILE_PATH), await read(PROFILE_PATH));
    await rm(join(fixture, String(arrayAt(input, "profile", "authorities").at(1))));
    await assert.rejects(checkFeatureModuleProfile(fixture), /ENOENT/u);
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});

test("dogfooding model budget preserves structural scope and rejects growth", async (t) => {
  const guardPath = "architecture/checks/dogfooding-protocol-model.mjs";
  const guard = await read(guardPath);
  const modelFiles = ["contract", "oracle", "reducer", "test"].map(
    (name) => `tests/qualification/dogfooding-protocol${name === "test" ? ".test" : `-${name}`}.ts`,
  );
  const texts = await Promise.all(modelFiles.map(read));
  const execute = promisify(execFile);
  const fixture = await mkdtemp(join(tmpdir(), "ext-fo-model-budget-"));
  // Each budget mutation intentionally changes exactly one line boundary.
  const editFirstLineBreak = (text: string, replacement: string): string => {
    const offset = text.indexOf("\n");
    assert.ok(offset >= 0, "The budget fixture must contain a line boundary");
    return text.slice(0, offset) + replacement + text.slice(offset + 1);
  };
  const compact = (text: string) => editFirstLineBreak(text.replace(/^ +/gmu, ""), " ");
  try {
    // Resolve the unchanged guard against this repository's already-installed dependencies.
    await symlink(join(root, "node_modules"), join(fixture, "node_modules"), "dir");
    type Measurements = { structuralNodes: number; physicalLines: number; utf8Bytes: number; charactersPerLine: number };
    type Report = { measurements: Measurements; limits: Measurements };
    type Mutate = (sources: string[], guard: string) => string | void;
    const measurements = (value: unknown): Measurements => {
      const data = object(value);
      const number = (key: string): number => {
        const item = data[key];
        assert.equal(typeof item, "number");
        if (typeof item !== "number") assert.fail("non-numeric measurement");
        return item;
      };
      return { structuralNodes: number("structuralNodes"), physicalLines: number("physicalLines"), utf8Bytes: number("utf8Bytes"), charactersPerLine: number("charactersPerLine") };
    };
    const parseReport = (text: string): Report => {
      const data = object(JSON.parse(text));
      return { measurements: measurements(data.measurements), limits: measurements(data.limits) };
    };
    const failureMeasurements = (failure: string): Measurements => {
      const text = failure.match(/MODEL_BUDGET_MEASUREMENTS=(.*)/u)?.[1];
      assert.ok(text);
      return measurements(object(JSON.parse(text)).measurements);
    };
    function run(mutate?: Mutate, expected?: undefined, checkoutSources?: readonly string[]): Promise<Report>;
    function run(mutate: Mutate | undefined, expected: RegExp, checkoutSources?: readonly string[]): Promise<string>;
    async function run(mutate?: Mutate, expected?: RegExp, checkoutSources: readonly string[] = texts): Promise<Report | string> {
      const sources = checkoutSources.map(text => text.replace(/\r\n?/gu, "\n"));
      const candidate = mutate?.(sources, guard) ?? guard;
      for (const [index, path] of [guardPath, ...modelFiles].entries()) {
        await mkdir(dirname(join(fixture, path)), { recursive: true });
        await rm(join(fixture, path), { force: true });
        await writeFile(join(fixture, path), index === 0 ? candidate : textAt(sources, index - 1));
      }
      let result;
      try {
        result = await execute(process.execPath, [join(fixture, guardPath)], { cwd: fixture });
      } catch (error) {
        assert.ok(error instanceof Error && "stderr" in error && typeof error.stderr === "string");
        assert.ok(expected, error.stderr);
        assert.match(error.stderr, expected);
        return error.stderr;
      }
      assert.equal(expected, undefined, `unexpected admission: ${result.stdout}`);
      return parseReport(result.stdout);
    }
    await t.test("reviewed formatted model is admitted at the exact fixed ceiling", async () => {
      const actual = await run();
      assert.deepEqual(actual.measurements, {
        structuralNodes: 50546,
        physicalLines: 10520,
        utf8Bytes: 370975,
        charactersPerLine: 116,
      });
      assert.deepEqual(actual.limits, {
        structuralNodes: 50546,
        physicalLines: 10520,
        utf8Bytes: 370975,
        charactersPerLine: 200,
      });
    });
    await t.test("parentheses and transparent control-body braces buy no headroom", async () => {
      const actual = await run((sources) => {
        sources[0] = textAt(sources, 0)
          .replace("if (!valid(value)) {\n    throw", "if ((!valid(value))) throw")
          .replace("\n  }\n  // The sole", "\n  // The sole");
      });
      assert.equal(actual.measurements.structuralNodes, 50546);
    });
    await t.test("canonical newline measurements remain platform-independent", async () => {
      const actual = await run((sources) => {
        for (let index = 0; index < sources.length; index += 1) {
          sources[index] = textAt(sources, index).replaceAll("\n", "\r\n");
        }
      });
      assert.deepEqual(actual.measurements, {
        structuralNodes: 50546,
        physicalLines: 10520,
        utf8Bytes: 370975,
        charactersPerLine: 116,
      });
    });
    const crlfCheckout = texts.map((text: string) => text.replace(/\r?\n/gu, "\r\n"));
    await t.test("CRLF checkout does not double the newline fixture", async () => {
      const actual = await run(
        (sources) => {
          for (let index = 0; index < sources.length; index += 1) {
            sources[index] = textAt(sources, index).replaceAll("\n", "\r\n");
          }
        },
        undefined,
        crlfCheckout,
      );
      assert.equal(actual.measurements.physicalLines, 10520);
      assert.equal(actual.measurements.utf8Bytes, 370975);
    });
    for (const [name, mutate, expected] of [
      ["UTF-8 byte", (text: string) => editFirstLineBreak(text, " \n"), /utf8Bytes is 370976, limit 370975/u],
      [
        "line width",
        (text: string) => `//${"x".repeat(199)}\n${compact(text)}`,
        /charactersPerLine is 201, limit 200/u,
      ],
      [
        "structural growth",
        (text: string) => `${compact(text)}Math.abs(0);`,
        /structuralNodes is 50552, limit 50546/u,
      ],
    ] satisfies readonly (readonly [string, (text: string) => string, RegExp])[]) {
      await t.test(`CRLF checkout isolates the ${name} budget`, async () => {
        const failure = await run(
          (sources) => {
            sources[0] = mutate(textAt(sources, 0));
          },
          expected,
          crlfCheckout,
        );
        const measurement = failureMeasurements(failure);
        assert.ok(measurement.physicalLines <= 10520);
      });
    }
    const growth: readonly (readonly [string, number, (text: string) => string])[] = [
      ["executable statement", 6, (text: string) => `${compact(text)}Math.abs(0);`],
      [
        "lexical block",
        1,
        (text: string) =>
          compact(text).replace(
            "return value as unknown as Result;",
            "{ return value as unknown as Result; }",
          ),
      ],
      [
        "declaration-bearing body",
        5,
        (text: string) =>
          compact(text).replace("if (!valid(value)) {", "if (!valid(value)) { const extra = 0;"),
      ],
      [
        "label body",
        3,
        (text: string) => compact(text).replace("throw new TypeError", "label: throw new TypeError"),
      ],
      ["string expression body", 5, (text: string) => `${compact(text)}if (true) { "directive"; }`],
      ["empty control block", 3, (text: string) => `${compact(text)}if (true) {}`],
      ["function block", 3, (text: string) => `${compact(text)}function extra() {}`],
      ["try and catch blocks", 4, (text: string) => `${compact(text)}try {} catch {}`],
      [
        "multi-statement control block",
        2,
        (text: string) => compact(text).replace("if (!valid(value)) {", "if (!valid(value)) { ;"),
      ],
    ];
    for (const [name, delta, mutate] of growth) {
      await t.test(`${name} remains counted despite compressed whitespace`, async () => {
        const failure = await run((sources) => {
          sources[0] = mutate(textAt(sources, 0));
        }, /structuralNodes is \d+, limit 50546/u);
        const measurement = failureMeasurements(failure);
        assert.equal(measurement.structuralNodes, 50546 + delta);
        assert.ok(measurement.physicalLines <= 10520);
        assert.ok(measurement.utf8Bytes <= 370975);
      });
    }
    for (const [name, mutate, expected] of [
      [
        "header comment line",
        (text: string) => `// retained header\n${text}`,
        /physicalLines is 10521, limit 10520/u,
      ],
      ["one UTF-8 byte", (text: string) => editFirstLineBreak(text, " \n"), /utf8Bytes is 370976, limit 370975/u],
      [
        "201-code-point line",
        (text: string) => `//${"x".repeat(199)}\n${compact(text)}`,
        /charactersPerLine is 201, limit 200/u,
      ],
      ["unclean TypeScript", (text: string) => `const = ;\n${text}`, /cannot be parsed/u],
      [
        "external import",
        (text: string) => `import "not-admitted";\n${text}`,
        /unsupported external dependency/u,
      ],
      [
        "dynamic import",
        (text: string) => `${text}import("node:test");`,
        /unsupported dynamic module loading/u,
      ],
      [
        "process loading",
        (text: string) => `${text}process.getBuiltinModule("fs");`,
        /forbidden runtime loader primitive/u,
      ],
      [
        "CommonJS loading",
        (text: string) => `${text}require("fs");`,
        /forbidden runtime loader primitive/u,
      ],
      [
        "reflective loading",
        (text: string) => `${text}Reflect.get({}, "loader");`,
        /forbidden runtime loader primitive/u,
      ],
      [
        "changed closure edge",
        (text: string) => `import "./dogfooding-protocol-reducer.ts";\n${text}`,
        /independent model dependency graph/u,
      ],
      [
        "source outside roster",
        (text: string) => `import "./extra.ts";\n${text}`,
        /outside the closed model/u,
      ],
    ] satisfies readonly (readonly [string, (text: string) => string, RegExp])[]) {
      await t.test(name, async () => {
        await writeFile(join(fixture, "tests/qualification/extra.ts"), "export {};\n");
        await run((sources) => {
          sources[0] = mutate(textAt(sources, 0));
        }, expected);
      });
    }
    for (const [name, mutate, expected] of [
      [
        "metric version",
        (source: string) => source.replace("version: 1", "version: 2"),
        /unsupported dogfooding structural metric or parser version/u,
      ],
      [
        "parser version",
        (source: string) => source.replace('parserVersion: "0.146.0"', 'parserVersion: "0.0.0"'),
        /unsupported dogfooding structural metric or parser version/u,
      ],
      [
        "fifth roster entry",
        (source: string) =>
          source.replace(
            "const modelFiles = [",
            'const modelFiles = ["tests/qualification/extra.ts",',
          ),
        /four distinct files/u,
      ],
      [
        "missing source",
        (source: string) =>
          source.replace(
            '"tests/qualification/dogfooding-protocol-contract.ts",',
            '"tests/qualification/missing.ts",',
          ),
        /ENOENT/u,
      ],
    ] satisfies readonly (readonly [string, (text: string) => string, RegExp])[]) {
      await t.test(name, async () => {
        await run((_sources, source) => mutate(source), expected);
      });
    }
    await t.test("symlink model input refuses", async () => {
      await run();
      await rm(join(fixture, textAt(modelFiles, 0)));
      await symlink(join(root, textAt(modelFiles, 0)), join(fixture, textAt(modelFiles, 0)));
      await assert.rejects(
        execute(process.execPath, [join(fixture, guardPath)], { cwd: fixture }),
        (error: unknown) => error instanceof Error && "stderr" in error && typeof error.stderr === "string" && /must be a non-symlink regular file/u.test(error.stderr),
      );
    });
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});

const moduleOf = (features: readonly string[]) => [{ package: "packages/probe", features }];

async function probe(files: Readonly<Record<string, string>>): Promise<readonly string[]> {
  const fixture = await mkdtemp(join(tmpdir(), "ext-fo-fms-probe-"));
  try {
    for (const [path, content] of Object.entries(files)) {
      await mkdir(dirname(join(fixture, path)), { recursive: true });
      await writeFile(join(fixture, path), content);
    }
    return await checkPlatformModules(fixture, moduleOf(["a", "b"]));
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
}

const probeBase = "packages/probe/src/features";
const feature = (name: string): Record<string, string> => ({
  [`${probeBase}/${name}/index.ts`]: `export type { Port } from "./contracts/port.ts";\n`,
  [`${probeBase}/${name}/contracts/port.ts`]: "export interface Port { readonly id: string }\n",
});
const tree = (extra: Readonly<Record<string, string>>): Record<string, string> => ({ ...feature("a"), ...feature("b"), ...extra });

test("platform modules follow the Feature Module Standard", async () => {
  assert.deepEqual(await checkPlatformModules(root, at(input, "profile", "platformModules")), []);
});

test("platform modules reject wrong layer, undeclared composition contract and deep import", async context => {
  await context.test("the clean probe passes", async () => {
    assert.deepEqual(await probe(tree({})), []);
  });
  await context.test("domain imports contracts", async () => {
    const errors = await probe(tree({
      [`${probeBase}/a/domain/rule.ts`]: `import type { Port } from "../contracts/port.ts";\nexport const rule = (port: Port) => port.id;\n`,
    }));
    assert.match(errors.join("\n"), /layer-direction/u);
  });
  await context.test("undeclared composition contract", async () => {
    const errors = await probe(tree({
      [`${probeBase}/b/composition/other.contracts.ts`]: "export const other = 1;\n",
      [`${probeBase}/a/composition/a.module.ts`]: `import { other } from "../../b/composition/other.contracts.ts";\nexport const value = other;\n`,
    }));
    assert.match(errors.join("\n"), /deep-import/u);
  });
  await context.test("a domain file of another feature is a deep import", async () => {
    const errors = await probe(tree({
      [`${probeBase}/b/domain/x.ts`]: "export const x = 1;\n",
      [`${probeBase}/a/composition/a.module.ts`]: `import { x } from "../../b/domain/x.ts";\nexport const value = x;\n`,
    }));
    assert.match(errors.join("\n"), /deep-import/u);
  });
});

test("the published canonical leaf is curated without admitting a private sibling", async context => {
  const run = async (packagePath: string, target: string): Promise<readonly string[]> => {
    const directory = await mkdtemp(join(tmpdir(), "ext-fo-public-leaf-"));
    try {
      const base = `${packagePath}/src/features`;
      const files = {
        [`${base}/manifest/index.ts`]: 'export { canonicalJson } from "./canonical-json.ts";\n',
        [`${base}/manifest/canonical-json.ts`]: 'export const canonicalJson = (value: string): string => value;\n',
        [`${base}/manifest/private-json.ts`]: 'export const privateJson = (value: string): string => value;\n',
        [`${base}/run/index.ts`]: `import * as value from "../manifest/${target}.ts";\nexport const run = value;\n`,
      };
      for (const [path, source] of Object.entries(files)) {
        await mkdir(dirname(join(directory, path)), { recursive: true });
        await writeFile(join(directory, path), source);
      }
      return await checkPlatformModules(directory, [{ package: packagePath, features: ["manifest", "run"] }]);
    } finally { await rm(directory, { recursive: true, force: true }); }
  };
  await context.test("the actual core public leaf is accepted", async () => {
    assert.deepEqual(await run("packages/core", "canonical-json"), []);
  });
  await context.test("its private sibling still fails the real deep-import check", async () => {
    assert.match((await run("packages/core", "private-json")).join("\n"), /deep-import/u);
  });
  await context.test("another package does not inherit the curated path", async () => {
    assert.match((await run("packages/probe", "canonical-json")).join("\n"), /deep-import/u);
  });
  await context.test("the UI edit leaf is curated, but its private sibling remains closed", async () => {
    const directory = await mkdtemp(join(tmpdir(), "ext-fo-ui-leaf-"));
    try {
      const base = "packages/core/src/features";
      for (const [path, source] of Object.entries({
        [`${base}/ui/index.ts`]: 'export { edit } from "./typed-edit.ts";\n',
        [`${base}/ui/typed-edit.ts`]: "export const edit = 1;\n",
        [`${base}/ui/private.ts`]: "export const privateValue = 1;\n",
        [`${base}/ui-react/index.ts`]: 'export { edit } from "../ui/typed-edit.ts";\n',
      })) {
        await mkdir(dirname(join(directory, path)), { recursive: true });
        await writeFile(join(directory, path), source);
      }
      const modules = [{ package: "packages/core", features: ["ui", "ui-react"] }];
      assert.deepEqual(await checkPlatformModules(directory, modules), []);
      await writeFile(join(directory, base, "ui-react/index.ts"), 'export { privateValue } from "../ui/private.ts";\n');
      assert.match((await checkPlatformModules(directory, modules)).join("\n"), /deep-import/u);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});

test("owner testing surfaces stay available only to feature tests", async context => {
  const fake = { [`${probeBase}/b/testing/fake.ts`]: "export const fake = 1;\n" };
  const testPath = "packages/probe/test/features/a/neighbour.test.ts";
  await context.test("a visible owner's testing fixture is accepted", async () => {
    assert.deepEqual(await probe(tree({ ...fake,
      [testPath]: 'import { fake } from "../../../src/features/b/testing/fake.ts"; export const value = fake;\n',
    })), []);
  });
  await context.test("production cannot import that same testing fixture", async () => {
    const errors = await probe(tree({ ...fake,
      [`${probeBase}/a/composition/a.module.ts`]: 'import { fake } from "../../b/testing/fake.ts"; export const value = fake;\n',
    }));
    assert.match(errors.join("\n"), /deep-import.*b\/testing\/fake\.ts/u);
  });
  await context.test("a test does not inherit access to a private sibling", async () => {
    const errors = await probe(tree({ ...fake,
      [`${probeBase}/b/adapters/private-fake.ts`]: "export const fake = 1;\n",
      [testPath]: 'import { fake } from "../../../src/features/b/adapters/private-fake.ts"; export const value = fake;\n',
    }));
    assert.match(errors.join("\n"), /deep-import.*b\/adapters\/private-fake\.ts/u);
  });
});

test("composition observation admits entries and rejects private helpers", async context => {
  const parts = {
    [`${probeBase}/b/composition/b.group.ts`]: "export const value = 1;\n",
    [`${probeBase}/b/composition/b.module.ts`]: "export const value = 1;\n",
    [`${probeBase}/b/composition/b.declaration.ts`]: "export const value = 1;\n",
    [`${probeBase}/b/composition/private-helper.ts`]: "export const value = 1;\n",
  };
  for (const kind of ["group", "module", "declaration"]) await context.test(kind, async () => {
    assert.deepEqual(await probe(tree({ ...parts,
      "packages/probe/src/composition/main.ts": `import { value } from "../features/b/composition/b.${kind}.ts"; export const root = value;\n`,
    })), []);
  });
  await context.test("a private helper fails from the same observed root", async () => {
    const errors = await probe(tree({ ...parts,
      "packages/probe/src/composition/main.ts": 'import { value } from "../features/b/composition/private-helper.ts"; export const root = value;\n',
    }));
    assert.match(errors.join("\n"), /deep-import.*src\/composition\/main\.ts.*private-helper\.ts/u);
  });
  await context.test("application code cannot consume an assembly entry", async () => {
    const errors = await probe(tree({ ...parts,
      [`${probeBase}/a/application/read.ts`]: 'import { value } from "../../b/composition/b.module.ts"; export const read = () => value;\n',
    }));
    assert.match(errors.join("\n"), /deep-import/u);
  });
});

test("only the named Host test composition receives composition ingress", async context => {
  const directory = await mkdtemp(join(tmpdir(), "ext-fo-host-composition-"));
  const composition = "packages/host/test/composition/version-application/graph.ts";
  const write = async (path: string, source: string) => {
    await mkdir(dirname(join(directory, path)), { recursive: true });
    await writeFile(join(directory, path), source);
  };
  try {
    for (const name of ["a", "b"]) {
      await write(`packages/host/src/features/${name}/index.ts`, 'export type { Port } from "./contracts/port.ts";\n');
      await write(`packages/host/src/features/${name}/contracts/port.ts`, 'export interface Port { readonly id: string }\n');
    }
    await write("packages/host/src/features/b/composition/b.group.ts", "export const value = 1;\n");
    await write("packages/host/src/features/b/composition/private-helper.ts", "export const value = 1;\n");
    const run = () => checkPlatformModules(directory, [{ package: "packages/host", features: ["a", "b"] }]);
    await context.test("the actual named wiring file is observed", async () => {
      await write(composition, 'import { value } from "../../../src/features/b/composition/b.group.ts"; export const root = value;\n');
      assert.deepEqual(await run(), []);
    });
    await context.test("its private helper import is still rejected", async () => {
      await write(composition, 'import { value } from "../../../src/features/b/composition/private-helper.ts"; export const root = value;\n');
      assert.match((await run()).join("\n"), /deep-import.*version-application.*graph\.ts.*private-helper\.ts/u);
    });
    await context.test("a sibling is observed without inheriting composition access", async () => {
      await write(composition, 'import { value } from "../../../src/features/b/composition/b.group.ts"; export const root = value;\n');
      const sibling = "packages/host/test/composition/version-application/sibling.ts";
      await write(sibling, 'import { value } from "../../../src/features/b/composition/b.group.ts"; export const root = value;\n');
      assert.match((await run()).join("\n"), /deep-import.*sibling\.ts/u);
      await rm(join(directory, sibling));
    });
    await context.test("a missing declared wiring file cannot silently vanish", async () => {
      await rm(join(directory, composition));
      await assert.rejects(run, /ENOENT.*version-application.*graph\.ts/u);
    });
  } finally { await rm(directory, { recursive: true, force: true }); }
});
