import type { ActivityPage } from "@extension-foundation/host";
import type { PluginClient } from "@extension-foundation/host/client";
export interface HistoryView { readonly page: ActivityPage | undefined; readonly error: boolean; readonly busy: boolean }
/** One mounted authorized History page owns its requests and protected copy. */
export function historyReader(read: (request: Parameters<PluginClient["do"]["history"]>[0]) => Promise<ActivityPage>, display: (value: HistoryView) => void) {
  let revision = 0;
  let active = true;
  let page: ActivityPage | undefined;
  return {
    load: async (older: boolean): Promise<void> => {
      if (!active) return;
      const current = ++revision;
      const filter = older && page?.next !== undefined ? { cursor: page.next } : {};
      display({ page, error: false, busy: true });
      try {
        const value = await read({ filter, limit: 100 });
        if (!active || current !== revision) return;
        page = value; display({ page, error: false, busy: false });
      } catch {
        if (!active || current !== revision) return;
        page = undefined; display({ page, error: true, busy: false });
      }
    },
    close: (): void => { active = false; revision += 1; page = undefined; },
  };
}
