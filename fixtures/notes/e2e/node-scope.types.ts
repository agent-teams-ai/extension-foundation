// A desktop-controller project has its own DOM scope; ordinary Node code must not.
export const noDocument: "document" extends keyof typeof globalThis ? never : true = true;
export const hasNodeProcess: "process" extends keyof typeof globalThis ? true : never = true;
