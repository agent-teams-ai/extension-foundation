/** TEST-only document owner's semantic contract; not an EF public SPI. */
export interface ReviewSettings {
  readonly limit: number;
}
export interface ReviewPlugin {
  readonly review: (title: string, settings: ReviewSettings, format?: (finding: string) => string) => string | null;
  readonly publishFinding: (finding: string, receive: (finding: string) => boolean) => boolean;
}
