import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import type { BuiltPlugin } from "./build-plugins.ts";

/** Materialize only the trusted application's captured author sources, never a downloaded view. */
export async function materializeBuiltIns(app: string, plugins: readonly BuiltPlugin[], omitDeskView = false): Promise<void> {
  const imports: string[] = ['import type { BuiltIn } from "@extension-foundation/host/react";'];
  const records: string[] = [];
  for (const [index, plugin] of plugins.entries()) {
    const name = plugin.id.replace("/", "-");
    const destination = join(app, "built-ins", name);
    await mkdir(destination, { recursive: true });
    const files = (await readdir(plugin.source)).filter(file => /\.(?:ts|tsx)$/u.test(file)).sort();
    if (JSON.stringify(files) !== JSON.stringify(plugin.sourceFiles.map(file => file.path))) throw new Error("built-in-source-inventory-changed");
    for (const file of files) {
      const bytes = await readFile(join(plugin.source, file));
      const expected = plugin.sourceFiles.find(entry => entry.path === file);
      if (expected === undefined || createHash("sha256").update(bytes).digest("hex") !== expected.digest) throw new Error("built-in-source-changed");
      await writeFile(join(destination, file), bytes);
    }
    if (!omitDeskView || plugin.id !== "hana/desk") {
      imports.push(`import plugin${index} from ${JSON.stringify("../built-ins/" + name + "/plugin.ts")};`);
      records.push(`{ plugin: plugin${index}, version: ${JSON.stringify(plugin.manifest.version)}, digest: ${JSON.stringify(plugin.digest)} }`);
    }
  }
  if (plugins.some(plugin => plugin.id === "hana/desk")) imports.push('export { pages, widgets, panels, menus, sections } from "../built-ins/hana-desk/contract.ts";');
  await writeFile(join(app, "desktop", "built-ins.ts"), imports.join("\n") + "\nexport const builtIn: readonly BuiltIn[] = [" + records.join(",\n") + "];\n");
}
