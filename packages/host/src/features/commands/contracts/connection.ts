import type { OrdinaryDraftField } from "./view-data.ts"

/** One authenticated attachment. Closing invalidates admission before awaiting cleanup. */
export interface Connection {
  readonly receive: (text: string) => void
  readonly close: () => Promise<void>
}

/** Server-only display policy, copied before connection acquisition. It never expands read access.
 * Only explicitly opted-in ordinary fields of an OWN state can receive draft hints.
 * Foreign states, settings, secrets, unsupported schemas or missing facts receive none.
 * Hints compare a person's installation/object/field and exact current artifact/schema;
 * replacement bytes, data sets or schemas deliberately discard pending drafts.
 */
export interface ConnectionDisplayPolicy {
  readonly ordinaryDraftFields?: readonly OrdinaryDraftField[]
}
