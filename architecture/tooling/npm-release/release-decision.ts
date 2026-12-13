// Decides what a release run may do from the admitted archives and the npm
// registry state. Pure, so the release gate is tested without a registry.

export interface PackageRegistryState {
  readonly name: string;
  readonly version: string;
  /** sha512 integrity of the admitted archive. */
  readonly integrity: string;
  readonly packageExists: boolean;
  /** Integrity of this exact version on npm, or undefined when the version is absent. */
  readonly publishedIntegrity: string | undefined;
  readonly latest: string | undefined;
}

export interface ReleaseDecision {
  /** Something to upload or promote, and nothing blocks it. */
  readonly ready: boolean;
  /** Every package exists on npm and no version changed bytes, so the publisher can run. */
  readonly registered: boolean;
  /** Packages that need the owner's first upload. */
  readonly bootstrap: readonly string[];
  /** Versions whose admitted bytes differ from the ones already on npm. */
  readonly unreleased: readonly string[];
  readonly message: string;
}

export function releaseDecision(states: readonly PackageRegistryState[]): ReleaseDecision {
  const bootstrap = states.filter(state => !state.packageExists).map(state => state.name);
  const unreleased = states
    .filter(state => state.publishedIntegrity !== undefined && state.publishedIntegrity !== state.integrity)
    .map(state => `${state.name}@${state.version}`);
  const pending = states.some(state => state.publishedIntegrity === undefined || state.latest !== state.version);
  const registered = bootstrap.length === 0 && unreleased.length === 0;
  const ready = registered && pending;
  const message = unreleased.length > 0
    ? `Not a release: ${unreleased.join(", ")} changed without a new version. ` +
      "Add a changeset for each changed package and run pnpm release:version."
    : bootstrap.length > 0
      ? `First publication of ${bootstrap.join(", ")} needs the owner bootstrap from docs/architecture/package-releases.md.`
      : ready ? "Release is ready to publish or promote." : "Every version is already published and latest.";
  return { ready, registered, bootstrap, unreleased, message };
}
