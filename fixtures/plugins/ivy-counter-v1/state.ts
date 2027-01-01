import { defineState } from "@extension-foundation/core";
import { Type } from "typebox";
export const counter = defineState("ivy/counter/value", { value: Type.Object({ count: Type.Number() }), initial: { count: 0 } });
