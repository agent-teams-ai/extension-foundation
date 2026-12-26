import { defineContract } from "@get-modular/assembly"
import type { Questions } from "../contracts/questions.ts"

export const QuestionsContract = defineContract<Questions>()({ id: "extension-foundation/host/questions", revision: 1 })
