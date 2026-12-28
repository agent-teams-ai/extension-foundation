import { Field } from "../../../src/features/ui-react/index.ts"
import type { EditControls, EditIntent, EditReceipt } from "../../../src/features/ui-react/index.ts"

declare const intent: EditIntent
declare const receipt: EditReceipt
const delayed = <Field type="text" label="Name" mode="delayed" value="" intent={intent}
  onReady={(_controls: EditControls) => {}} onChange={(_value: string, _receipt: EditReceipt) => {}} />
// @ts-expect-error delayed fields require a mount control for explicit reset
const noControls = <Field type="text" label="Name" mode="delayed" value="" onChange={() => {}} />
// @ts-expect-error reset intents must be issued by the mount authority
const forged: EditIntent = { kind: "reset", reset: {} }
// @ts-expect-error an edit receipt is not a reset intent
const wrongKind: EditIntent = { kind: "reset", reset: receipt }
void [delayed, noControls, forged, wrongKind]
