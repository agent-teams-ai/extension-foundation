import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { act, createElement, type ReactNode } from "react";
import { ComponentsProvider } from "@extension-foundation/core/ui/react";
import Desk from "../../plugins/hana-desk/view.tsx";

const Text = ({ children }: { children?: ReactNode }) => createElement("span", null, children);
const Field = (props: { value: string; onChange: (value: string) => void }) => createElement("textarea", { value: props.value, onChange: event => props.onChange(event.currentTarget.value) });
const Action = (props: { label: string; disabled?: boolean; onPress?: () => void }) => createElement("button", { disabled: props.disabled, onClick: props.onPress }, props.label);
const resolve = (kind: string) => ({ text: Text, field: Field, action: Action } as Record<string, unknown>)[kind] as never;

test("saved edit is discarded on reopen; newer edit survives a held save", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "https://notes.invalid/" });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = await import("react-dom/client");
  const element = document.createElement("div"); document.body.append(element);
  let root = createRoot(element);
  const match = "same-authorized-identity";
  let snapshot = { value: { text: "initial" }, drafts: [{ field: "/text", match }] };
  const listeners = new Set<() => void>();
  const source = { snapshot: () => snapshot, watch: (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); } };
  const status = { read: () => "ready", watch: () => () => {} };
  let pending: { resolve: () => void; text: string } | undefined;
  const ctx = { input: { projectId: "test-draft-regression" }, signal: new AbortController().signal,
    state: (descriptor: { id: string }) => descriptor.id === "hana/desk/draft" ? source : status,
    prepare: () => ({}), call: (_operation: unknown, input: { text: string }) => new Promise<void>(resolve => { pending = { resolve, text: input.text }; }),
  };
  const draw = () => createElement(ComponentsProvider, { resolve }, createElement(Desk, { ctx: ctx as never, draftSlot: "regression" }));
  const show = async () => { await act(async () => root.render(draw())); };
  const type = async (value: string) => {
    const field = element.querySelector("textarea")!;
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value")!.set!;
    await act(async () => { setter.call(field, value); field.dispatchEvent(new dom.window.Event("input", { bubbles: true })); });
  };
  const save = async () => { await act(async () => { Array.from(element.querySelectorAll("button")).find(button => button.textContent === "Save Desk draft")!.click(); }); };
  const publish = async (value: string) => { await act(async () => { snapshot = { value: { text: value }, drafts: [{ field: "/text", match }] }; for (const listener of listeners) listener(); }); };
  try {
    await show(); await type("saved"); await save(); assert.equal(pending?.text, "saved");
    await act(async () => { pending!.resolve(); await Promise.resolve(); });
    assert.equal(element.querySelector("textarea")!.value, "saved", "successful save must remain visible while the old state frame is current");
    await act(async () => root.unmount()); root = createRoot(element); await show();
    assert.equal(element.querySelector("textarea")!.value, "saved", "reopen before delivery keeps the confirmed value");
    await save(); assert.equal(pending?.text, "saved", "another Save cannot submit the old state value");
    await act(async () => { pending!.resolve(); await Promise.resolve(); });
    await publish("saved");
    await publish("fresh after save");
    await act(async () => root.unmount()); root = createRoot(element); await show();
    assert.equal(element.querySelector("textarea")!.value, "fresh after save");
    await type("first"); await save(); assert.equal(pending?.text, "first");
    await type("newer");
    await act(async () => { pending!.resolve(); await Promise.resolve(); });
    await publish("first");
    await act(async () => root.unmount()); root = createRoot(element); await show();
    assert.equal(element.querySelector("textarea")!.value, "newer");
  } finally { await act(async () => root.unmount()); dom.window.close(); }
});
