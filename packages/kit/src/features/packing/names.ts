const reserved = new Set([
  "arguments", "await", "break", "case", "catch", "class", "const", "continue", "debugger", "default", "delete", "do",
  "else", "enum", "eval", "export", "extends", "false", "finally", "for", "function", "if", "implements", "import",
  "in", "instanceof", "interface", "let", "new", "null", "package", "private", "protected", "public", "return",
  "static", "super", "switch", "this", "throw", "true", "try", "typeof", "var", "void", "while", "with", "yield",
])

/**
 * The export name of a definition: the last segment of its ID in camel case, `create-task` as `createTask`.
 * A reserved word or a name starting with a digit gets a leading underscore.
 */
export const exportName = (id: string): string => {
  const name = id.slice(id.lastIndexOf("/") + 1).replace(/-+([a-z0-9])/gu, (_, next: string) => next.toUpperCase())
  return reserved.has(name) || /^[0-9]/u.test(name) ? `_${name}` : name
}
