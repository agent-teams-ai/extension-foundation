import { defineOperation } from "@extension-foundation/core";
import { Type } from "typebox";
export const read = defineOperation("ivy/counter/read", { input: Type.Object({}), output: Type.Object({ value: Type.Number(), format: Type.String() }), readOnly: true });
export const write = defineOperation("ivy/counter/write", { input: Type.Object({ value: Type.Number() }), output: Type.Object({ value: Type.Number() }) });
