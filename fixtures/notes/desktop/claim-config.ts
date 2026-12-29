import type { ClaimLimits } from "./claim-broker.js";

export interface ClaimConfiguration extends ClaimLimits {
  readonly fixture: { readonly plugin: string; readonly contribution: string; readonly digest: string; readonly view: number };
  readonly clientBytes: number;
  readonly clientTransfers: number;
  readonly pageBytes: number;
  readonly pageCharge: number;
}
/** Ordinary Notes has no measured production admission policy. */
export const claimLimits: ClaimConfiguration | undefined = undefined;
