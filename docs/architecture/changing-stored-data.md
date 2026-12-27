---
id: architecture.changing-stored-data
type: architecture
status: proposed
owner: architecture/tooling
summary: Author steps and static compatibility checks for persistent plugin data.
---

# Changing Stored Data

<!-- cspell:words typebox -->

Before a release, review your current project and dependencies, then run
`extension-kit check --trust-project --against last-release.tgz`. Kit checks the
current project normally and reads the prior **plugin** archive as inert content.
It uses the Host's `dataPlan` and `stateMapping`, without running migrations or
reading users' records. Without `--against`, check says nothing about released
data. M6's `contract-outdated` separately compares local contract files.

| I want to... | Do |
| --- | --- |
| Add an optional field | No author step is required; the Host may still copy the data set. |
| Add a required field | Append a named step with `up` and `down`. |
| Rename, split or join fields | Append a step; preserve the fields you do not own. |
| Change a field's type | Append a step; a widening can pass forward comparison but need `down` for new values. |
| Add an enumeration value | Add a reverse step for the new value; without one check warns `rollback-may-fail`. |
| Delete a field | Append a step and say what `down` puts back for a record edited after the update. |
| Change only meaning, such as units to cents | Append a step even if the schema is identical; schemas cannot prove unchanged meaning. |
| Change `key`, `for` or object identity | Declare a new state and make an explicit data decision; a step cannot silently transfer ownership. |

Incompatible values without a new step produce `state-needs-step`. Changing
released step history produces `released-step-changed`. A changed key or owner
produces `state-key-changed`; ambiguous `renamedFrom` produces `name-taken`.
A released step whose built digest changed produces `released-step-edited` as a
warning: a bundler may change bytes without changing meaning.

## A paired step

These complete files are also [compiled author samples](../../packages/kit/test/features/authoring/stored-data/state.ts)
and are exercised through the installed author check. The previous version's
state uses `OldValue` with initial `{ title: "", assignee: null }` and no steps.
The new version uses the files below. `Value.Create(OldValue)` gives an old-schema
example; add realistic examples of your own before filling in both functions.

`schemas.ts`:

```ts
import { Type } from "typebox"

export const OldValue = Type.Object({ title: Type.String(), assignee: Type.Union([Type.String(), Type.Null()]) })
export const NewValue = Type.Object({ title: Type.String(), assignees: Type.Array(Type.String()) })
```

`state.ts`:

```ts
import { defineState } from "@extension-foundation/core"
import { NewValue } from "./schemas.ts"

export const board = defineState("acme/sample/board", {
  value: NewValue, initial: { title: "", assignees: [] },
  steps: { "many-assignees": () => import("./many-assignees.ts") },
})
```

`many-assignees.ts`:

```ts
import { defineStep } from "@extension-foundation/core"
import type { Static } from "typebox"
import { Value } from "typebox/value"
import { NewValue, OldValue } from "./schemas.ts"

export default defineStep<Static<typeof OldValue>, Static<typeof NewValue>>({
  up: ({ assignee, ...rest }) => ({ ...rest, assignees: assignee === null ? [] : [assignee] }),
  down: ({ assignees, ...rest }) => ({ ...rest, assignee: assignees[0] ?? null }),
  examples: [Value.Create(OldValue), { title: "Report", assignee: "ann" }, { title: "Empty", assignee: null }],
})
```

A second assignee written by the new version cannot fit the old single-assignee
meaning: this example keeps the first on rollback. Choose a different explicit
reverse policy if your users need another result. Passing examples does not prove
lossless reversal of arbitrary later edits.

## What users see when returning

The Host keeps the exact earlier set and records lineage (`madeFrom`) when it
copies a record. An untouched record returns byte for byte from that retained
copy without calling `down`, even if `down` was wrong. A write clears that lineage
even when the bytes are equal. Changed or new records run the newer package's
`down` functions, last step first. Deleted records stay absent. A wrong `down`
can be undone by returning to the retained newer branch when exact lineage still
qualifies it; any intervening edit wins. Do not infer eligibility from equal values.

`down: "not-possible"` blocks preserving edits only when an affected record was
written since the update. It does not destroy the earlier set. The application
must explicitly offer and confirm an earlier-snapshot choice that makes those
subsequent edits invisible; it never silently substitutes that choice.

| Static inventory change | Data consequence |
| --- | --- |
| Same state and schema | Static compatibility cannot prove meaning or live record eligibility. |
| Explicit state rename with one source | Copy under the new name; unchanged and modified records still have distinct reverse paths. |
| State removed, including zero matched pairs or zero records | `state-dropped` warns for every removed name; it remains only on the rollback branch. |
| A declares `filters`, B drops it, C declares that name again | C starts fresh from its initial value; matching a retired name does not discover an old branch. |
| Incompatible reverse values | Supply a correct reverse step or let the application offer an informed earlier-snapshot choice. |

Keep three rules: never change a released step (append instead), make each step
a pure function of one value, and preserve unknown fields with `...rest`.
This is the usual paired-migration model. Kubernetes' API versioning guidance
also requires [round trips without information loss](https://kubernetes.io/docs/reference/deprecation-policy/#deprecating-parts-of-the-api).
The Host can retain richer untouched values; that guarantee does not make a
lossy reverse step lossless for arbitrary edits.
