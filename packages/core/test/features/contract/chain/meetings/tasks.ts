import type { Ctx, Emitted, SecretHeader } from "../../../../../src/features/contract/index.ts"
import type { needs } from "./needs.ts"
import { settings, summaryPage } from "./contract.ts"
export async function run(event: Emitted<{ meetingId: string }>, ctx: Ctx<{ needs: typeof needs }>) {
  const key: string = event.id + event.data.meetingId
  await ctx.notify({ to: "me", title: "Summary is ready", open: summaryPage.link({ meetingId: event.data.meetingId }) })
  return void key
}
export function headers(ctx: Ctx<{ settings: typeof settings }>): { authorization: SecretHeader } {
  return { authorization: { secret: ctx.settings.token, prefix: "Bearer " } }
}
