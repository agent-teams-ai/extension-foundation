import { Type } from "typebox"
import { defineState } from "../../../../../src/index.ts"
export const lastTask = defineState("carol/rules/last-task", { value: Type.String(), initial: "" })
