import type { In } from "@extension-foundation/core";
import type { escape } from "./contract";

// Not protected: a plugin in the process of the application reaches what the process reaches. The kit refuses
// `import("node:fs")`, but the process gives the module to anyone who asks.
export async function run(input: In<typeof escape>) {
  const fs = process.getBuiltinModule("node:fs")
  Object.assign(globalThis, { eveWasHere: true })
  fs.writeFileSync(input.value, String(Reflect.has(globalThis, "eveWasHere")))
  return { said: "done" }
}
