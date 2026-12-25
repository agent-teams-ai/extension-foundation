import type { Ctx, Needs } from "../../../../../../src/features/contract/index.ts"
import { Action, Stack, Text } from "../../../../../../src/features/ui-react/index.ts"
import { hide, refresh, type Subject } from "../logic/contract.ts"
type PageNeeds = Needs<typeof refresh | typeof hide>
// one view for two places with different inputs: it states its own input
export default function Page({ ctx }: { ctx: Ctx<{ needs: PageNeeds; input: typeof Subject }> }) {
  const input = ctx.input
  return (
    <Stack>
      <Text>History</Text>
      <Action label="Refresh" onPress={() => ctx.call(refresh, input)} />
      <Action label="Hide" onPress={() => ctx.call(hide, input)} />
    </Stack>
  )
}
