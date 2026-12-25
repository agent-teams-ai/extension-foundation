import assert from "node:assert/strict";

export function replaceHarborConfigurationLine(configuration: string, before: string, after: string): string {
  assert.ok(!/[\r\n]/u.test(before) && !/[\r\n]/u.test(after), "Harbor replacements must each occupy one line");
  let matches = 0;
  const lines = configuration.split("\n").map(line => {
    const suffix = line.endsWith("\r") ? "\r" : "";
    if (line !== before + suffix) return line;
    matches++;
    return after + suffix;
  });
  assert.equal(matches, 1, "The pinned upstream configuration must match exactly");
  return lines.join("\n");
}
