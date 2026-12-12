// Released API baselines and changelogs are written only by the Changesets
// version step (`pnpm release:version`). A feature change that edits them could
// hide an API change from the public API check, so a pull request may change
// them only together with that package's version (ADR-0020).
//
//   node architecture/checks/release-owned-files.ts <base-commit>
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export interface ChangedFile { readonly status: string; readonly path: string }

const releaseOwned = /^(?:architecture\/public-api\/([a-z0-9-]+)\.json|packages\/([a-z0-9-]+)\/CHANGELOG\.md)$/u;

export function releaseOwnedErrors(changes: readonly ChangedFile[], versionChanged: (packageName: string) => boolean): string[] {
  const errors: string[] = [];
  for (const { status, path } of changes) {
    const match = releaseOwned.exec(path);
    if (match === null) continue;
    const packageName = match[1] ?? match[2]!;
    if (status === "D") errors.push(`${path}: a release-owned file cannot be deleted`);
    else if (!versionChanged(packageName)) {
      errors.push(`${path}: changes only in a release with a new packages/${packageName}/package.json version`);
    }
  }
  return errors;
}

function versionAt(revision: string, packageName: string): string | undefined {
  try {
    const manifest = JSON.parse(execFileSync("git", ["show", `${revision}:packages/${packageName}/package.json`],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })) as { version?: unknown };
    return typeof manifest.version === "string" ? manifest.version : undefined;
  } catch {
    return undefined;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = process.argv[2];
  if (base === undefined || !/^[0-9a-f]{40}$/u.test(base)) throw new Error("usage: release-owned-files.ts <base-commit-sha>");
  const changes = execFileSync("git", ["diff", "--name-status", "--no-renames", base, "HEAD"], { encoding: "utf8" })
    .split("\n").filter(line => line.length > 0).map(line => {
      const [status, path] = line.split("\t");
      return { status: status!, path: path! };
    });
  const errors = releaseOwnedErrors(changes, packageName => versionAt(base, packageName) !== versionAt("HEAD", packageName));
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  console.log("Release-owned files changed only with their package versions.");
}
