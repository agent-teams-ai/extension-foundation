import { defineState } from "@extension-foundation/core";
import { Type } from "typebox";
export const ledger = defineState("ivy/ledger/value", { value: Type.Object({ total: Type.Number() }), initial: { total: 0 } });
