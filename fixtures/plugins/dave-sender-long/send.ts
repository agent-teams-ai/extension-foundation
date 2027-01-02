import type { Ctx, In } from "@extension-foundation/core";
import { sent, type send } from "./contract";

export async function run(input: In<typeof send>, ctx: Ctx<{ operation: typeof send }>) {
  const answer = await ctx.http.request({
    url: `${ctx.settings.url}/${input.text}`, method: "POST", body: input.text,
    headers: { authorization: { secret: ctx.settings.key, prefix: "Bearer " } },
  })
  await ctx.state(sent).set(input.text)
  return { status: answer.status }
}
