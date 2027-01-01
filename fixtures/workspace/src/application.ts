import { openHost } from '@extension-foundation/host'
import type { Capabilities, CleanupReport, Host, Rights } from '@extension-foundation/host'
import type { WorkspaceStorage } from './plugin-storage.ts'

/** TEST composition: the application supplies its own policy and capability ports. */
export async function openWorkspaceApplication(
  ports: WorkspaceStorage,
  application: { readonly capabilities: Capabilities; readonly rights: Rights },
): Promise<{ readonly host: Host; readonly close: () => Promise<CleanupReport> }> {
  if (ports.secrets === undefined) throw new Error('workspace-test-secret-key-required')
  // If construction fails, the caller retains ports. It must prove startup
  // cleanup settled before closing the owner or deleting execution files.
  const host = await openHost({ storage: ports.storage, history: ports.history, files: ports.files,
    secrets: ports.secrets, capabilities: application.capabilities, rights: application.rights })
  return {
    host,
    close: async () => {
      const report = await host.close()
      // An incomplete Host may still hold an imported file or call into a port.
      if (report.complete && report.settled) {
        await ports.close()
        await ports.cleanupExecution()
      }
      return report
    },
  }
}
