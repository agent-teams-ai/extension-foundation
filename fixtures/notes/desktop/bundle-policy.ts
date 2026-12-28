import type { Metafile } from "esbuild";

const forbidden = (path: string, schemas: boolean): boolean => /(?:^|\/)(?:node:|effect(?:\/|$)|@effect\/)/u.test(path.replaceAll("\\", "/")) || (!schemas && /(?:^|\/)typebox(?:\/|$)/u.test(path.replaceAll("\\", "/")));
/** Inspect both collected inputs and emitted imports; externals need not be inputs. */
export function verifyBrowserBundle(metafile: Metafile | undefined, authoredSchemas = false): void {
  if (metafile === undefined || Object.keys(metafile.inputs).length === 0 || Object.keys(metafile.outputs).length === 0) throw new Error("notes-renderer-inventory-required");
  const paths = [...Object.keys(metafile.inputs),
    ...Object.values(metafile.inputs).flatMap(input => input.imports.map(entry => entry.path)),
    ...Object.values(metafile.outputs).flatMap(output => output.imports.map(entry => entry.path))];
  if (paths.some(path => forbidden(path, authoredSchemas))) throw new Error("notes-renderer-contains-server-code");
}
