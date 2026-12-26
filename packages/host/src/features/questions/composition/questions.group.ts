import { group } from "@get-modular/effect"
import { questionsModule } from "./questions.module.ts"

export const questionsGroup = group("extension-foundation/host/questions", [questionsModule])
