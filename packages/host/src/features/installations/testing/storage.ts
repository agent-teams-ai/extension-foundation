import type { InstallationSlots } from "../contracts/storage.ts"

const unused = async (): Promise<never> => { throw new Error("installation slots are outside this feature test") }
export const unusedInstallationSlots: InstallationSlots = {
  session: unused, claim: unused, release: unused, observe: unused, compare: unused,
}
