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
