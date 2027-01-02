// A fixed cohesive feature: one typed transport and one native resource owner.
import { createScope } from "@get-modular/resources"
import type { PluginClient } from "../contracts.ts"
import { browserTimer, pageError } from "../options.ts"
import type { ClientOptions } from "../options.ts"
import { createSession } from "../session.ts"
import { createProjections } from "./projections.ts"

export function createPluginClient(options: ClientOptions): PluginClient {
  const lifetime = createScope({ name: "plugin-client" })
  const report = (error: Parameters<typeof pageError>[0]): void => {
    try { (options.reportError ?? pageError)(error) } catch (cause) { pageError({ subscription: error.subscription, cause }) }
  }
  const release = async (): Promise<void> => {
    const result = await lifetime.control.close()
    if (!result.complete) {report({ subscription: "client/cleanup", cause: result })}
  }
  let session: ReturnType<typeof createSession>
  try {
    session = createSession({ ...options, reportError: report, timer: options.timer ?? browserTimer,
      projections: createProjections(lifetime.resources, report) })
  } catch (cause) {
    void release()
    throw cause
  }
  const acquisition = lifetime.resources.setup({
    name: "connection",
    setup: ({ signal }) => {
      signal.addEventListener("abort", session.close, { once: true })
      session.start()
      return { session, signal }
    },
    cleanup: held => { held.signal.removeEventListener("abort", held.session.close); held.session.close(); held.session.release() },
  })
  void acquisition.catch((cause: unknown) => {
    session.close()
    if (!lifetime.resources.signal.aborted) {report({ subscription: "client/construction", cause })}
    return release()
  })
  let closed = false
  return Object.freeze({ ...session.client, close: () => {
    if (closed) { void release(); return }
    closed = true
    session.close()
    void acquisition.catch(() => {}).then(release)
  } })
}
