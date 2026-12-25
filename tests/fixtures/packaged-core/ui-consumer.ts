import { canonicalJson } from "@extension-foundation/core";
import { components, type ViewHost } from "@extension-foundation/core/ui";

export type Host = ViewHost;

export function observe(): unknown {
  return { root: typeof canonicalJson, kinds: Object.keys(components).length, image: components.image.unfold?.({ source: "a.png", label: "Picture" }) };
}
