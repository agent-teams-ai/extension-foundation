import type { PluginFiles, PluginHistory } from "@extension-foundation/host";

/**
 * A port that fails, so that a test sees what the Host does then. `spec` is `NOTES_FAULT`: `history-before` refuses the
 * line that opens an activity, `history-after` the one that closes it, `load` every file of a plugin.
 */
export function faulty(ports: { readonly history: PluginHistory; readonly files: PluginFiles }, spec: string | undefined) {
  const { history, files } = ports;
  const refused = spec === "history-before" ? "started" : spec === "history-after" ? "finished" : undefined;
  if (refused === undefined && spec !== "load") return ports;
  return {
    history: {
      ...history,
      append: async (line: Parameters<PluginHistory["append"]>[0]) => {
        if (line.kind === refused) throw new Error("the history does not answer");
        await history.append(line);
      },
    },
    files: {
      ...files,
      load: async (digest: string, path: string) => {
        if (spec === "load") throw new Error("the file cannot be read");
        return files.load(digest, path);
      },
    },
  };
}
