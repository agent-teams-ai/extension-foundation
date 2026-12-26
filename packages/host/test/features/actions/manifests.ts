import type { Manifest, ManifestContribution, ManifestItem, ManifestOperation } from "@extension-foundation/core"

const object = { type: "object", properties: { title: { type: "string" } }, required: ["title"] } as const

export const operation = (id: string, extra: Partial<ManifestOperation> = {}): ManifestOperation => ({
  id,
  exportName: "operation",
  input: object,
  output: object,
  allow: ["handle", "check", "wrap", "observe", "replace"],
  uses: [],
  ...extra,
})

export const item = (id: string, place: string, allow: ManifestItem["allow"]): ManifestItem => ({
  id,
  exportName: "item",
  place,
  kind: "tab",
  input: object,
  allow,
})

export const contribution = (
  id: string,
  action: ManifestContribution["action"],
  target: string,
  extra: Partial<ManifestContribution> = {},
): ManifestContribution => ({ id, action, target, fields: {}, uses: [], ...extra })

export const manifest = (
  id: string,
  parts: {
    readonly contributes?: readonly ManifestContribution[]
    readonly operations?: readonly ManifestOperation[]
    readonly items?: readonly ManifestItem[]
    readonly events?: Manifest["opens"]["events"]
  } = {},
): Manifest => ({
  format: 1,
  id,
  version: "1.0.0",
  title: id,
  builtWith: "0.0.0",
  contributes: parts.contributes ?? [],
  needs: [],
  opens: { places: [], items: parts.items ?? [], operations: parts.operations ?? [], events: parts.events ?? [] },
  requires: [],
  state: [],
  settings: [],
  environment: [],
  files: [],
})
