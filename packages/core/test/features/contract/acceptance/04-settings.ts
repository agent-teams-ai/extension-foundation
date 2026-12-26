import { defineNeeds, defineSettings, secret, setting, type Ctx, type Secret } from "../../../../src/features/contract/index.ts"
import { Type } from "typebox"

const settings = defineSettings({
  repository: setting(Type.String(), { title: "Repository", default: "" }),
  token: secret({ title: "Token", sendTo: ["https://api.example.com"] }),
})
const needs = defineNeeds(settings)
const nothing = defineNeeds()

export function read(ctx: Ctx<{ needs: typeof needs }>): [string, Secret] {
  return [ctx.settings.repository, ctx.settings.token]
}
export function refused(ctx: Ctx<{ needs: typeof needs }>, empty: Ctx<{ needs: typeof nothing }>) {
  // @ts-expect-error a secret is a reference, not a string
  const token: string = ctx.settings.token
  // @ts-expect-error there is no setting of this name
  const other = ctx.settings.other
  // @ts-expect-error the settings are not in `uses`
  const none = empty.settings
  return [token, other, none]
}
