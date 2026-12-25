import type { Ctx } from "../../../../../src/features/contract/index.ts"
import type { projectTabs } from "../projects/contract.ts"
import { entries, readerNeeds, refreshed } from "./contract.ts"

export function mount(element: unknown, ctx: Ctx<{ needs: typeof readerNeeds; place: typeof projectTabs }>) {
  const when: string = ctx.state(refreshed).read()
  const total: number = ctx.state(entries, { repositoryId: when }).read()
  ctx.state(refreshed).watch(() => void element)
  return total
}
