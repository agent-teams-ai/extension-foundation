// carol/rules: state.ts
import { defineState } from "@extension-foundation/core";
import { Type } from "typebox";

export const lastTask = defineState("carol/rules/last-task", { value: Type.String(), initial: "" })
