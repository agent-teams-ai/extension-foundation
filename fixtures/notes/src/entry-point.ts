import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** A script path can carry a symlinked directory: os.tmpdir() is /var/folders on macOS,
 * which is a link to /private/var/folders. Comparing real paths keeps the same installed
 * entry file runnable through either spelling. */
export function isEntryPoint(argv1: string | undefined, moduleUrl: string): boolean {
  if (argv1 === undefined) return false;
  try {
    return realpathSync(argv1) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}
