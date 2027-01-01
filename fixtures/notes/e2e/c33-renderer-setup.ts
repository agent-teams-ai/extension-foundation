import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

/** Prepare only a disposable TEST app. Product defaults and native authority are unchanged. */
const [app, bob] = process.argv.slice(2);
if (app === undefined || bob === undefined || !isAbsolute(app) || !isAbsolute(bob)) throw new Error("c33-test-paths-required");
const hash = createHash("sha256").update(await readFile(bob)).digest("hex");
if (hash !== "d808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750") throw new Error("c33-bob-archive-mismatch");
const source = new URL(".", import.meta.url);
const edit = async (path: string, before: string, after: string) => {
  const old = await readFile(path, "utf8");
  if (old.split(before).length !== 2) throw new Error("c33-test-shape-changed: " + path);
  await writeFile(path, old.replace(before, after));
};
const frame = 1_048_576;
const digest = "sha256:af2922b436a91c70a3e6b01af64aea157a38e35e036716a4ed46515219886242";
const fixture = { plugin: "bob/history", contribution: "bob/history/tab", digest, view: 0 };
const config = { maxTransfers: 4, budgetBytes: 192 * frame, chargeBytes: 48 * frame, parserBytes: 32 * frame,
  fixture, clientBytes: 32 * frame, clientTransfers: 1, pageBytes: 64 * frame, pageCharge: 32 * frame };
await mkdir(join(app, "e2e"), { recursive: true });
await copyFile(new URL("asset-owner.ts", source), join(app, "e2e/asset-owner.ts"));
await copyFile(new URL("c33-electron-wiring.ts", source), join(app, "e2e/c33-electron-wiring.ts"));
await copyFile(new URL("c33-electron-wiring.ts", source), join(app, "c33-electron-wiring.ts"));
await copyFile(new URL("c33-electron-child.ts.template", source), join(app, "c33-electron-child.ts"));
await edit(join(app, "desktop/claim-config.ts"), "export const claimLimits: ClaimConfiguration | undefined = undefined;",
  `export const claimLimits: ClaimConfiguration | undefined = ${JSON.stringify(config)};`);
const scope = { packageDigest: digest, contribution: fixture.contribution, view: 0, part: "web" };
await edit(join(app, "src/claim-policy.ts"), 'export function claimPolicy(_files: Pick<PluginFiles, "read">): NotesClaimPolicy | undefined { return undefined; }',
  `export function claimPolicy(files: Pick<PluginFiles, "read">): NotesClaimPolicy | undefined {\n` +
  `  const owner = testAssetOwner({ files, maxBytes: ${40 * frame}, maxReads: 2, writerFrameBytes: ${2 * frame} });\n` +
  `  const neverRetired = (): (() => void) => () => {};\n` +
  `  return { assets: { forAttachment: (connection) => owner.forAttachment(neverRetired, connection) }, claims: { scope: ${JSON.stringify(scope)}, forAttachment: () => ({ onRetired: neverRetired }) } };\n}`);
const policy = join(app, "src/claim-policy.ts");
await writeFile(policy, 'import { testAssetOwner } from "../e2e/asset-owner.ts";\n' + await readFile(policy, "utf8"));
const renderer = join(app, "desktop/renderer.tsx");
await edit(renderer, 'import { browserTheme, createPluginClient,', 'import { projectTabs } from "@acme/projects-contract";\nimport { c33NestedPlace } from "../e2e/c33-electron-wiring.ts";\nimport { browserTheme, createPluginClient,');
await edit(renderer, '<ViewPlace name="Desk pages" point={pages} input={input} />', '<ViewPlace name="Projects" point={projectTabs} input={{ projectId: "P7" }} /><ViewPlace name="Desk pages" point={pages} input={input} />');
await edit(renderer, '  return <PluginHost theme={theme} client={client} components={components} builtIn={builtIn}',
  '  return <PluginHost theme={theme} client={client} components={components} special={kind => kind === "place" ? c33NestedPlace({ target: "bob/history/entry-panels" }) : undefined} builtIn={builtIn}');
const native = join(app, "desktop/c33-config.ts");
await edit(native, 'export const c33WindowProjects: readonly ("P7" | "P8")[] | undefined = undefined;', 'export const c33WindowProjects: readonly ("P7" | "P8")[] | undefined = ["P7"];');
await edit(native, 'export const c33ChildEntry: string | undefined = undefined;', 'export const c33ChildEntry: string | undefined = "../../c33-electron-child.ts";');
