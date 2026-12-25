import assert from "node:assert/strict";
import test from "node:test";
import { replaceHarborConfigurationLine } from "./artifact/harbor-configuration.ts";

const upstream = "http:\n  port: 80\nhttps:\n  port: 443\n";
const configurePorts = (http: number) => replaceHarborConfigurationLine(
  replaceHarborConfigurationLine(upstream, "  port: 80", `  port: ${http}`), "  port: 443", "  port: 50000");

test("Harbor port substitutions match complete lines, including prefix-colliding ports", () => {
  assert.equal(configurePorts(40001), "http:\n  port: 40001\nhttps:\n  port: 50000\n");
  assert.equal(configurePorts(44300), "http:\n  port: 44300\nhttps:\n  port: 50000\n");
  assert.equal(replaceHarborConfigurationLine("http:\r\n  port: 80\r\n", "  port: 80", "  port: 44300"),
    "http:\r\n  port: 44300\r\n");
});

test("Harbor substitutions reject absent or duplicated configuration lines", () => {
  assert.throws(() => replaceHarborConfigurationLine("http:\n  port: 8080\n", "  port: 80", "  port: 1"), /must match exactly/u);
  assert.throws(() => replaceHarborConfigurationLine("http:\n  port: 80\n  port: 80\n", "  port: 80", "  port: 1"), /must match exactly/u);
  assert.throws(() => replaceHarborConfigurationLine(upstream, "  port: 80", "  port: 1\nextra: true"), /must each occupy one line/u);
});
