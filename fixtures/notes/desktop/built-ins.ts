import type { BuiltIn } from "@extension-foundation/host/react";
export { pages, widgets, panels, menus, sections } from "@hana/desk/contract";

/** The installed desktop build replaces this with its captured, archive-bound application views. */
export const builtIn: readonly BuiltIn[] = [];
