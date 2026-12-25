// `files` comes from the application input of the Host root.
export const instanceFactoryBindings = [
  {
    module: "extension-foundation/host/instance-factory/default",
    slot: "files",
    provider: "extension-foundation/host/files/application",
  },
]
