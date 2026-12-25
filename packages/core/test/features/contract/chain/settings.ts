import { Type } from "typebox"
import { defineSettings, secret, setting, type Ctx } from "../../../../src/features/contract/index.ts"
export const settings = defineSettings({
  repository: setting(Type.String(), { title: "Repository", default: "" }),
  token: secret({ title: "Token", sendTo: ["https://api.example.com"] }),
})
export function repository(ctx: Ctx<{ settings: typeof settings }>): string { return ctx.settings.repository }
