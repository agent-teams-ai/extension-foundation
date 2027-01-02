/** Connection-local authorization binding; descriptive metadata is never authority. */
export interface ViewFrom { readonly reference: string }
/** `id` is a positive, never-reused request id in this connection incarnation. */
export interface AssetRequest {
  readonly kind: "asset"; readonly id: number; readonly from: ViewFrom
  readonly view: number; readonly part: "web" | "style"
}

export interface ClaimWriter {
  readonly sendFrame: (text: string) => Promise<void>
  readonly onRetired: (listener: () => void) => () => void
}
/** Trusted TEST cohort selected from the application's verified archive, never renderer input. */
export interface ClaimScope {
  readonly packageDigest: string
  readonly contribution: string
  readonly view: number
  readonly part: "web" | "style"
}
/** Trusted application adapter only; claim ACKs are separate from renderer message IDs. */
export interface ClaimFacet {
  readonly issue: (request: Omit<AssetRequest, "kind" | "id">) => Promise<{ readonly claim: string; readonly size: number; readonly fileDigest: string }>
  readonly consume: (claim: string, writer: ClaimWriter) => Promise<void>
  readonly ack: (claim: string, offset: number) => void
  readonly stop: (claim: string) => void
}
