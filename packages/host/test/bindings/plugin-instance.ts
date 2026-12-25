const input = (slot: string) => ({
  module: "extension-foundation/host/plugin-instance/default",
  slot,
  provider: `extension-foundation/host/plugin-instance-${slot}/borrowed`,
})

// The inner root: the four inputs of one plugin instance.
export const pluginInstanceBindings = [input("installation"), input("manifest"), input("ports"), input("files")]
