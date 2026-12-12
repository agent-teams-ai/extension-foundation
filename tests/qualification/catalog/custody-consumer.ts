import { argv, stdout } from "node:process";
import { custodyProcess, CustodyRefusal, runCustody, type CustodyInput } from "./custody-host.ts";

// The outer driver owns this local invocation. Artifact/trust paths are actual installed roots.
const input = JSON.parse(argv.at(2) ?? "null") as CustodyInput;
try {
  stdout.write(JSON.stringify({ ...custodyProcess, ...await runCustody(input) }));
} catch (error) {
  if (!(error instanceof CustodyRefusal)) throw error;
  stdout.write(JSON.stringify({ ...custodyProcess, status: "refused", reason: error.reason }));
}
