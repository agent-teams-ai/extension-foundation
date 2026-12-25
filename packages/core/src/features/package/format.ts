/** The names of a plugin package: an npm tarball whose root folder is `package/`. */
export const packageLayout = Object.freeze({
  root: "package",
  manifest: "plugin.json",
  packageJson: "package.json",
  readme: "README.md",
  license: "LICENSE",
})

/** The npm name of the package of a plugin. */
export const pluginPackageName = (plugin: string): string => `@${plugin}`

const allowed = /^[A-Za-z0-9._/-]+$/u
// Windows reserves these names, with any extension.
const reserved = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/iu
const maximumLength = 200

const badSegment = (segment: string): boolean =>
  segment === "" || segment === "." || segment === ".." || reserved.test(segment)

/** True for a path that a package may not hold, on any operating system. */
export const isBadPackagePath = (path: string): boolean =>
  path.length > maximumLength || !allowed.test(path) || path.split("/").some(badSegment)
