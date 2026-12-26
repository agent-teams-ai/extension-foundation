// The two generated modules of `web.js`. They are virtual, so their imports resolve as the author's do.
import { readFile } from "node:fs/promises"
import { extname } from "node:path"
import { fileURLToPath } from "node:url"
import type { Plugin } from "esbuild"

export type ViewKind = "component" | "mount"

export function viewKind(exported: readonly string[], file: string): ViewKind {
  const component = exported.includes("default")
  if (component === exported.includes("mount")) {
    throw new Error(`${file}: a view exports either a default component or \`mount\`, found ${component ? "both" : "neither"}`)
  }
  return component ? "component" : "mount"
}

const mountSource = (specifier: string): string => `
import Component from ${JSON.stringify(specifier)}
import { createElement } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import { ComponentsProvider } from "@extension-foundation/core/ui/react"
import { bridge } from "kit:bridge"
export function mount(element, ctx, host) {
  const root = createRoot(element, { onUncaughtError: (error) => host.failed(error) })
  flushSync(() => root.render(
    createElement(ComponentsProvider, { resolve: bridge(host) }, createElement(Component, { ctx }))))
  return () => root.unmount()
}
`

/** `kit:mount` draws the default component of `specifier` with the drawing port of the Host. */
export function mountModules(packageRoot: string, specifier: string): Plugin {
  const bridge = new URL(`./bridge${extname(fileURLToPath(import.meta.url))}`, import.meta.url)
  return {
    name: "kit-mount",
    setup(build) {
      build.onResolve({ filter: /^kit:(mount|bridge)$/ }, ({ path }) => ({ path: path.slice(4), namespace: "kit" }))
      build.onLoad({ filter: /^mount$/, namespace: "kit" }, () =>
        ({ contents: mountSource(specifier), loader: "js", resolveDir: packageRoot }))
      build.onLoad({ filter: /^bridge$/, namespace: "kit" }, async () =>
        ({ contents: await readFile(bridge, "utf8"), loader: "ts", resolveDir: packageRoot }))
    },
  }
}
