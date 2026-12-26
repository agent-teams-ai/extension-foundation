// The errors of "What the syntax fixes" are in ../wrong/. Here are the examples of the needs plan.
import { defineNeeds, defineSettings, secret, setting, type Ctx } from "../../../../src/features/contract/index.ts"
import { Type } from "typebox"
import { http, slack } from "./fixtures.ts"

export const settings = defineSettings({
  repository: setting(Type.String(), { title: "Repository", default: "" }),
  token: secret({ title: "GitHub token", sendTo: ["https://api.github.com"] }),
})

export const needs = defineNeeds(
  slack.send.with({ optional: true, why: "Send the summary to a channel" }),
  http.request.with({ only: { to: ["https://api.github.com"] }, why: "Load the task list" }),
  settings,
)

export async function run(ctx: Ctx<{ needs: typeof needs }>): Promise<string> {
  await ctx.slack.send({ text: "done" })
  await ctx.http.request({ url: "https://api.github.com" })
  return ctx.settings.repository
}
