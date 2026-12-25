import { Type } from "typebox"
import { defineState } from "../../../../../src/features/contract/index.ts"
export const lastTask = defineState("carol/rules/last-task", { value: Type.String(), initial: "" })
