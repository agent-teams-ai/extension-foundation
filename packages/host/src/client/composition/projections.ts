import { createStore } from "@get-modular/observation"
import type { Resources } from "@get-modular/resources"
import type { ClientError } from "../options.ts"
import type { Projections } from "../projection.ts"

/** The external-store adapter owns no second snapshot or listener-delivery implementation. */
export function createProjections(resources: Resources, report: (error: ClientError) => void): Projections {
  let sequence = 0
  return { create: <T>(name: string, initial?: T) => {
    const owner = resources.child({ name: `source:${name}` })
    const store = createStore<{ value: unknown }>({ value: initial }, {
      name: `client/${name}`, resources: owner.resources,
      reportError: (error): undefined => { report({ subscription: error.subscription, cause: error.cause }) },
    })
    const facet = store.readonly()
    return {
      set: (value: unknown) => { store.set({ value }) },
      close: () => { void owner.control.close() },
      live: Object.freeze({
        // This adapter's type parameter records the wire topic's payload, checked by its owner.
        read: () => store.read(["value"]).values.value as T | undefined,
        watch: (listener: () => void) => {
          const scope = owner.resources.child({ name: `${name}/subscription:${++sequence}` })
          try {
            facet.watch(facet.read(["value"]), {
              name: `client/${name}/${sequence}`, resources: scope.resources,
              onChange: (): undefined => { listener() },
            })
          } catch (cause) { void scope.control.close(); throw cause }
          return () => { void scope.control.close() }
        },
      }),
    }
  } }
}
