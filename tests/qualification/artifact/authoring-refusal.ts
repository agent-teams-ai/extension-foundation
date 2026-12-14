/** Finite advice for this private authoring command, never arbitrary process output. */
const actions = {
  usage: "Use --source <project/src> --output <new-result-directory> --tools <native-tools-directory> [--dependency-profile strip-ansi-v1]; --help shows the complete command.",
  "source-missing": "Choose an existing source directory containing index.ts and local TypeScript helpers.",
  "source-unavailable": "Choose a readable ordinary source directory containing index.ts.",
  "source-entry-missing": "Add index.ts to the selected source directory; point --source at your project's src directory.",
  "source-limits": "Keep this development input within 32 TypeScript files, 512 KiB, 256 directory entries and eight directory levels.",
  "source-profile": "Use ordinary UTF-8 implementation .ts files and local directories; remove symlinks and ambient declaration files.",
  "source-typecheck": "Fix the reported TypeScript errors against the installed semantic contract before packaging.",
  "source-declarations": "Use only captured local source and the installed semantic contract declarations; outside declarations need another qualified profile.",
  "runtime-import": "Use type-only semantic contract imports, local helpers and only imports admitted by the selected dependency profile.",
  "dependency-lock": "Restore the reviewed npm profile and exact package integrity. Do not substitute an unlocked dependency or enable package scripts.",
  "output-inside-source": "Choose a new output directory outside the source directory.",
  "output-unavailable": "Choose a new output directory with an existing writable parent; existing results are never overwritten.",
  "toolchain-mismatch": "Use the kit's exact Linux x64 Node and pnpm versions, then reinstall its frozen dependencies with scripts disabled.",
  "kit-files-mismatch": "Extract a fresh matching kit; its launcher, package manifest, workspace and frozen lock must retain their captured bytes.",
  "kit-archive-mismatch": "Extract a fresh matching kit; retain its exact archives and contribution metadata together.",
  "native-tools": "Run the kit's install-native-tools.mjs and pass that complete checksum-pinned directory through --tools.",
  "semantic-case-failed": "Correct the reported owner contract case and rerun the same authoring command with a new output directory.",
  "native-command-failed": "Review the finite native phase and facts, verify the pinned tools and local resources, then retry with a new output directory.",
  "qualification-failed": "Retain the kit identity and reported phase for review; this run did not qualify the author.",
  "cleanup-failed": "Inspect the owned local work resources before retrying; cleanup did not complete successfully.",
} as const;

export type AuthoringRefusalReason = keyof typeof actions;

export class AuthoringRefusal extends Error {
  readonly reason: AuthoringRefusalReason;
  readonly diagnostic: string | undefined;

  constructor(reason: AuthoringRefusalReason, cause?: unknown, diagnostic?: string) {
    super("Review authoring refused: " + reason, cause === undefined ? undefined : { cause });
    this.reason = reason;
    this.diagnostic = diagnostic;
  }
}

export const authoringAction = (reason: AuthoringRefusalReason) => actions[reason];
