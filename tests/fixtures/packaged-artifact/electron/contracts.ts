export type PublicationChannel = "ef-qualification:publish";
export type RefusalReason = "sender" | "argument" | "authority-before" | "authority-after";
export interface PublicationValue { readonly title: string; readonly slug: string }
export type PublicationReply =
  | { readonly ok: true; readonly value: PublicationValue }
  | { readonly ok: false; readonly reason: RefusalReason };
export interface DesktopEnvironment {
  readonly sandboxed: boolean;
  readonly contextIsolated: boolean;
  readonly processType: string;
  readonly electron: string;
  readonly node: string;
}
export interface PublicationBridge {
  readonly environment: DesktopEnvironment;
  readonly publish: (title: unknown) => Promise<PublicationReply>;
}
export interface RendererState {
  readonly visibleResult: string;
  readonly buttonLabel: string;
  readonly bridgeKeys: readonly string[];
  readonly hasNodeRequire: boolean;
  readonly hasNodeProcess: boolean;
  readonly environment: DesktopEnvironment;
}
export interface RendererDriver {
  readonly state: () => RendererState;
  readonly clickPublish: () => Promise<PublicationReply>;
  readonly wrongArgument: () => Promise<PublicationReply>;
  readonly retained: (title: string) => Promise<PublicationReply>;
}
export type RendererCall = {
  [K in keyof RendererDriver]: { readonly method: K; readonly args: Parameters<RendererDriver[K]> }
}[keyof RendererDriver];
