// These positive type assertions fail if a server ambient root leaks into the renderer.
export const noNodeProcess: "process" extends keyof typeof globalThis ? never : true = true;
export const noNodeRequire: "require" extends keyof typeof globalThis ? never : true = true;
export const hasDocument: "document" extends keyof typeof globalThis ? true : never = true;
