import test from "node:test"
import { authorityContractCases } from "live-module-updates/testing"
import { authorityFixture } from "./authority-support.ts"

for (const check of authorityContractCases(authorityFixture)) {
  test(`native authority: ${check.name}`, check.run)
}
