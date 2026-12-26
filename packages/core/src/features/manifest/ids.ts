/** One part of an ID: it becomes a part of file and package names. */
export const isSegment = (text: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*$/u.test(text)

/** The name of a step of a state. A leading digit would change the order of the keys. */
export const isStepName = (text: string): boolean => /^[a-z][a-z0-9-]{0,62}$/u.test(text)

/** `<owner>/<name>`. The namespace `host` belongs to the platform. */
export function isPluginId(text: string): boolean {
  const segments = text.split("/")
  return segments.length === 2 && segments.every(isSegment) && segments.at(0) !== "host"
}
