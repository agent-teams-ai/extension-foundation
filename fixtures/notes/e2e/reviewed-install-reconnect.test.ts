import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import type { PluginClient } from "@extension-foundation/host/client";
import { ReviewedInstall } from "../desktop/management.tsx";

test("reconnect checks the original uncertain install without submitting again", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://notes.invalid/" });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import("react-dom/client");
  const element = document.createElement("div"); document.body.append(element);
  const root = createRoot(element);
  let resolveInstall!: (value: unknown) => void;
  const submitted = new Promise<unknown>(resolve => { resolveInstall = resolve; });
  const calls: { name: string; args: unknown }[] = [];
  const client = { do: {
    preview: async (args: unknown) => { calls.push({ name: "preview", args }); return {
      preview: "review-1", operation: "op-1", digest: "sha256:fixture", expiresAt: 1,
      manifest: { id: "test/plugin", version: "1.0.0", contributes: [] },
      permissions: [], missing: [], problems: [], grown: [], waits: [], choices: ["fresh"],
    }; },
    install: (args: unknown) => { calls.push({ name: "install", args }); return submitted; },
    operation: async (args: unknown) => { calls.push({ name: "operation", args }); return {
      operation: "op-1", status: "selected", action: "install", adoption: "matched", cleanup: "pending",
    }; },
  } } as unknown as PluginClient;
  const render = async (active: boolean, currentClient: PluginClient = client) => { await act(async () => root.render(createElement(ReviewedInstall, { client: currentClient, active, visible: true }))); };
  const button = (label: string) => {
    const found = Array.from(element.querySelectorAll("button")).find(value => value.textContent === label);
    assert.ok(found, `missing button ${label}`); return found;
  };
  try {
    await render(true);
    await act(async () => { element.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })); });
    await act(async () => button("Install fresh").click());
    assert.equal(calls.filter(call => call.name === "install").length, 1);
    await render(false);
    await act(async () => { resolveInstall({ operation: "op-1", status: "selected", action: "install", adoption: "matched", cleanup: "pending" }); await submitted; });
    await render(true);
    assert.equal(element.querySelector('[aria-label="Installation preview"]'), null);
    assert.equal(button("Preview package").disabled, true);
    assert.doesNotMatch(element.textContent ?? "", /Installation: selected/);
    await act(async () => button("Check installation status").click());
    assert.deepEqual(calls.filter(call => call.name === "operation"), [{ name: "operation", args: { plugin: "test/plugin", operation: "op-1" } }]);
    assert.equal(calls.filter(call => call.name === "install").length, 1);
    assert.match(element.textContent ?? "", /Installation: selected/);
    assert.equal(button("Preview package").disabled, false);
    const otherCalls: unknown[] = [];
    const other = { do: { operation: async (args: unknown) => { otherCalls.push(args); } } } as unknown as PluginClient;
    await render(true, other);
    assert.equal(Array.from(element.querySelectorAll("button")).some(value => value.textContent === "Check installation status"), false);
    assert.doesNotMatch(element.textContent ?? "", /Installation: selected/);
    assert.deepEqual(otherCalls, []);
  } finally {
    await act(async () => root.unmount()); dom.window.close();
  }
});
