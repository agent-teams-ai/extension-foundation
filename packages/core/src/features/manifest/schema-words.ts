/** The JSON Schema keywords a manifest schema may use. */
export const schemaWords: readonly string[] = Object.freeze([
  "type", "properties", "required", "additionalProperties", "items", "enum", "const", "anyOf", "allOf",
  "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf",
  "minLength", "maxLength", "minItems", "maxItems", "title", "description", "default", "examples",
])
