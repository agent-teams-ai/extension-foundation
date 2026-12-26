// Words that cannot name an exported constant in a generated module.
const reserved: ReadonlySet<string> = new Set([
  "arguments", "await", "break", "case", "catch", "class", "const", "continue", "debugger", "default", "delete", "do",
  "else", "enum", "eval", "export", "extends", "false", "finally", "for", "function", "if", "implements", "import", "in",
  "instanceof", "interface", "let", "new", "null", "package", "private", "protected", "public", "return", "static",
  "super", "switch", "this", "throw", "true", "try", "typeof", "undefined", "var", "void", "while", "with", "yield",
])

/**
 * Whether a generator may write this text as the name of an exported constant.
 * `$` is not allowed, so the names of the generator itself never meet the names of the author.
 */
export const isExportName = (text: string): boolean =>
  text.length <= 100 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(text) && !reserved.has(text)
