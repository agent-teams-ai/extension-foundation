import { canonicalJson } from "@extension-foundation/core";
import { Action, ComponentsProvider, Stack, Text } from "@extension-foundation/core/ui/react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// @ts-expect-error an action needs onPress or run
export const refused = createElement(Action, { label: "x" });

export function observe(): unknown {
  return { root: typeof canonicalJson, markup: renderToStaticMarkup(createElement(ComponentsProvider, { resolve: (kind: string) => kind as "div" },
    createElement(Stack, null, createElement(Text, null, "a")))) };
}
