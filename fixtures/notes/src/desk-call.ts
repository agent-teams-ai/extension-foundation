import type { read } from "@hana/desk/contract";
import type { Area } from "@extension-foundation/host";
import { local } from "./commands.ts";

/** The application's typed call uses Desk's own descriptor. */
export const readDesk = (area: Area, operation: typeof read): Promise<string> => area.callTyped(operation, {}, local);
