import type { PluginFiles, PluginStorage } from "@extension-foundation/host";

interface Ports {
  readonly storage: PluginStorage;
  readonly files: PluginFiles;
}

/**
 * The ports of a process that kills itself before or after the n-th `put` or `save`, so that a test
 * sees what a killed installation leaves. `spec` is `NOTES_KILL`, for example `before:save:2`.
 */
export function killing(ports: Ports, spec: string | undefined): Ports {
  if (spec === undefined) return ports;
  // Target the actual committed update, not an ordinal shared with unrelated saves.
  const updateDigest = /^after:update:(sha256:[a-f0-9]{64})$/u.exec(spec)?.[1];
  if (updateDigest !== undefined) {
    return { ...ports, storage: { ...ports.storage, installationSlots: {
      ...ports.storage.installationSlots,
      compare: async record => {
        const saved = await ports.storage.installationSlots.compare(record);
        const value = record.value;
        if (saved.saved && value !== null && typeof value === "object" && !Array.isArray(value)
          && value.digest === updateDigest && Array.isArray(value.receipts)
          && value.receipts.some(receipt => receipt !== null && typeof receipt === "object"
            && !Array.isArray(receipt) && receipt.status === "committed"
            && receipt.binding !== null && typeof receipt.binding === "object"
            && !Array.isArray(receipt.binding) && receipt.binding.action === "update")) {
          process.kill(process.pid, "SIGKILL");
        }
        return saved;
      },
    } } };
  }
  const [, moment, operation, count] = /^(before|after):(put|save):([1-9]\d*)$/u.exec(spec) ?? [];
  if (moment === undefined) throw new TypeError("not a kill point: " + spec);
  let calls = 0;
  const die = (at: string): void => {
    if (calls === Number(count) && moment === at) process.kill(process.pid, "SIGKILL");
  };
  const counted = async <T>(name: string, run: () => Promise<T>): Promise<T> => {
    if (name !== operation) return run();
    calls += 1;
    die("before");
    const result = await run();
    die("after");
    return result;
  };
  const { storage, files } = ports;
  return {
    storage: {
      ...storage,
      save: record => counted("save", () => storage.save(record)),
      installationSlots: {
        ...storage.installationSlots,
        compare: record => counted("save", () => storage.installationSlots.compare(record)),
      },
    },
    files: { ...files, put: (digest, content) => counted("put", () => files.put(digest, content)) },
  };
}
