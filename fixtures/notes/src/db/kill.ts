import type { PluginFiles, PluginStorage } from "@extension-foundation/host";

interface Ports {
  readonly storage: PluginStorage;
  readonly files: PluginFiles;
}
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const parsedObject = (text: string): Record<string, unknown> | undefined => {
  try { const value: unknown = JSON.parse(text); return object(value) ? value : undefined; } catch { return undefined; }
};

/**
 * The ports of a process that kills itself before or after the n-th `put` or `save`, so that a test
 * sees what a killed installation leaves. `spec` is `NOTES_KILL`, for example `before:save:2`.
 */
export function killing(ports: Ports, spec: string | undefined): Ports {
  if (spec === undefined) return ports;
  // Target the actual committed version change, not an ordinal shared with unrelated saves.
  const [, boundary, action, target] = /^(before|after):(update|rollback|remove|reuse):([A-Za-z0-9_:/-]+)$/u.exec(spec) ?? [];
  if (boundary !== undefined && action !== undefined && target !== undefined) {
    const reuse = action === "reuse" ? parsedObject(Buffer.from(target, "base64url").toString("utf8")) : undefined;
    if (action === "reuse" && (reuse === undefined || typeof reuse.plugin !== "string" || reuse.mode !== "reuse"
      || typeof reuse.installationId !== "string" || !Number.isSafeInteger(reuse.revision)
      || typeof reuse.digest !== "string" || typeof reuse.data !== "string")) throw new TypeError("invalid reuse kill point");
    return { ...ports, storage: { ...ports.storage, installationSlots: {
      ...ports.storage.installationSlots,
      compare: async record => {
        const value = record.value;
        const matches = object(value)
          && (action === "remove" || action === "reuse" ? record.key === "notes/" + encodeURIComponent(action === "reuse" ? reuse!.plugin as string : target) + "/"
            && (action === "remove" ? value.vacant === true : value.vacant !== true) : value.digest === target)
          && Array.isArray(value.receipts)
          && value.receipts.some((receipt: unknown) => {
            if (!object(receipt) || receipt.status !== "committed" || !object(receipt.binding)) return false;
            if (action !== "reuse") return receipt.binding.action === action;
            if (receipt.binding.action !== "install" || typeof receipt.binding.choice !== "string") return false;
            const choice = parsedObject(receipt.binding.choice);
            return choice !== undefined && choice.mode === "reuse" && choice.installationId === reuse?.installationId
              && choice.revision === reuse?.revision && choice.digest === reuse?.digest && choice.data === reuse?.data
              && receipt.installationId === value.installationId && object(receipt.head)
              && receipt.head.generationId === value.generationId && receipt.head.revision === value.headRevision;
          });
        if (matches && boundary === "before") process.kill(process.pid, "SIGKILL");
        const saved = await ports.storage.installationSlots.compare(record);
        if (matches && boundary === "after" && saved.saved) process.kill(process.pid, "SIGKILL");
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
