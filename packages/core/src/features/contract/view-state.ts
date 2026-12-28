/** Host-issued equality hint for one explicitly admitted ordinary draft field. Never call authority. */
export interface DraftMatch { readonly field: string; readonly match: string }
/** Value and hints are one immutable observation. `drafts` is absent before a fresh Host observation;
 * an authorized empty list explicitly offers no match. Never restore from last-known offline data.
 * Keep only bounded local user edits, never protected server copies or secret text. Revocation,
 * account changes or mismatching/absent offered keys discard drafts. Nothing is replayed.
 * Matching is informational, not permission or a secrecy guarantee; access is checked anew by Host.
 */
export interface ViewSnapshot<V> { readonly value: V; readonly drafts?: readonly DraftMatch[] }
export interface ReadonlyViewState<V> {
  readonly read: () => V
  readonly snapshot: () => ViewSnapshot<V>
  readonly watch: (listener: () => void) => () => void
}
