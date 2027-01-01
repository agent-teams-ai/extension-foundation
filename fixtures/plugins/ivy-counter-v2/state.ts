import { defineState } from "@extension-foundation/core";
import { Type } from "typebox";
export const counter = defineState("ivy/counter/value", { value: Type.Object({ amount: Type.Number() }), initial: { amount: 0 }, steps: { amount: () => import("./step") } });
