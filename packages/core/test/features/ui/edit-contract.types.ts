export {}
// S9 preparation only: W2 owns these internal page correlations, not the author API.
// The owner creates a fresh mount identity. No transport or persisted state uses it.
declare const mountBrand: unique symbol
declare const editBrand: unique symbol
declare const intentBrand: unique symbol
declare const storageBrand: unique symbol
interface MountIdentity { readonly [mountBrand]: true }
type LocalEdit = number & { readonly [editBrand]: true }
type IntentRevision = number & { readonly [intentBrand]: true }
type ExternalRevision = number & { readonly [storageBrand]: true }
interface EditIdentity { readonly mount: MountIdentity; readonly edit: LocalEdit }
type Update =
  | { readonly mount: MountIdentity; readonly revision: IntentRevision; readonly kind: "ack"; readonly edit: LocalEdit }
  | { readonly mount: MountIdentity; readonly revision: IntentRevision; readonly kind: "reset" }

declare const emitted: EditIdentity
declare const intent: IntentRevision
declare const external: ExternalRevision
const acknowledgement: Update = { ...emitted, revision: intent, kind: "ack" }
const reset: Update = { mount: emitted.mount, revision: intent, kind: "reset" }
// @ts-expect-error persisted source revisions are not local edit identities
const wrongEdit: EditIdentity = { mount: emitted.mount, edit: external }
// @ts-expect-error an acknowledgement must identify the local edit it answers
const uncorrelated: Update = { mount: emitted.mount, revision: intent, kind: "ack" }
void [acknowledgement, reset, wrongEdit, uncorrelated]

// This fixture does not implement counter checks, reset precedence, IME or draft retention.
// W2 must expose ergonomic ack/reset helpers without asking an author to mint or compare these IDs.
