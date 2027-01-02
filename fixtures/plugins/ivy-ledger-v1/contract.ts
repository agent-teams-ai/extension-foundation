import { defineOperation } from "@extension-foundation/core";
import { Type } from "typebox";
export const read = defineOperation("ivy/ledger/read", { input: Type.Object({}), output: Type.Object({ total: Type.Number(), format: Type.String() }), readOnly: true });
export const write = defineOperation("ivy/ledger/write", { input: Type.Object({ total: Type.Number() }), output: Type.Object({ total: Type.Number() }) });
