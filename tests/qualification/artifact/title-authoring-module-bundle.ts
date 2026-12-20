import type { Plugin } from "esbuild";

/** Producer-only trusted input capture. Only the public contract and thin IPC shim enter the CLI. */
export function capturedTitleModules(contract?: Uint8Array, coordinator?: Uint8Array): Plugin {
  const namespace = "captured-title-modules";
  const contents: Readonly<Record<string, string | Uint8Array>> = Object.freeze({
    "title-authoring-loaders":
      (contract === undefined ? 'export const loadTitleAuthorContract=async()=>{throw new Error("title-contract-unavailable")};\n'
        : 'export const loadTitleAuthorContract=()=>import("title-contract-capture");\n') +
      (coordinator === undefined ? 'export const loadTitleTestCoordinator=async()=>{throw new Error("title-runtime-unavailable")};\n'
        : 'export const loadTitleTestCoordinator=()=>import("title-coordinator-capture");\n'),
    ...(contract === undefined ? {} : { "title-contract-capture": Uint8Array.from(contract) }),
    ...(coordinator === undefined ? {} : { "title-coordinator-capture": Uint8Array.from(coordinator) }),
  });
  return { name: namespace, setup(build) {
    build.onResolve({ filter: /^title-(?:authoring-loaders|contract-capture|coordinator-capture)$/ }, args =>
      Object.hasOwn(contents, args.path) ? { path: args.path, namespace }
        : { errors: [{ text: "missing-captured-title-module" }] });
    build.onResolve({ filter: /.*/, namespace }, args => args.path === "node:fs/promises"
      ? { path: args.path, external: true } : { errors: [{ text: "unsupported-captured-title-import" }] });
    build.onLoad({ filter: /.*/, namespace }, args => {
      const bytes = contents[args.path];
      return bytes === undefined ? { errors: [{ text: "missing-captured-title-module" }] }
        : { contents: bytes, loader: "js" };
    });
  } };
}
