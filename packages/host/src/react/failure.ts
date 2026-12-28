import { Component, type ReactNode } from "react"
import type { FailureProps } from "./contracts.ts"

export class ViewFailure extends Error {
  readonly reason: FailureProps["reason"]
  constructor(reason: FailureProps["reason"]) { super(reason); this.reason = reason }
}
export class FailureBoundary extends Component<{
  readonly fallback: (reason: FailureProps["reason"]) => ReactNode
  readonly children?: ReactNode
}, { readonly reason?: FailureProps["reason"] }> {
  override state: { readonly reason?: FailureProps["reason"] } = {}
  static getDerivedStateFromError(error: unknown): { reason: FailureProps["reason"] } {
    return { reason: error instanceof ViewFailure ? error.reason : "error" }
  }
  override render(): ReactNode {
    return this.state.reason === undefined ? this.props.children : this.props.fallback(this.state.reason)
  }
}
export function unavailablePlace(): never { throw new ViewFailure("error") }
export function missingComponent(): never { throw new ViewFailure("component") }
