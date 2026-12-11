import type { PublicationBridge, PublicationReply, RendererDriver, RendererState } from "./contracts.js";

declare global {
  interface Window {
    readonly publication: PublicationBridge;
    readonly desktopFixture: RendererDriver;
  }
}

const title = document.querySelector<HTMLInputElement>("#title");
const button = document.querySelector<HTMLButtonElement>("#publish");
const output = document.querySelector<HTMLOutputElement>("#result");
if (title === null || button === null || output === null) throw new Error("Incomplete Desktop fixture");
const inputElement = title;
const buttonElement = button;
const outputElement = output;
const retainedPublish = window.publication.publish;
let completion: Promise<PublicationReply> | undefined;

buttonElement.addEventListener("click", () => {
  buttonElement.disabled = true;
  completion = retainedPublish(inputElement.value).then(result => {
    outputElement.textContent = result.ok
      ? "Published " + result.value.title + " as " + result.value.slug
      : "Denied: " + result.reason;
    return result;
  }).finally(() => { buttonElement.disabled = false; });
});

const driver: RendererDriver = Object.freeze({
  state: (): RendererState => ({
    visibleResult: outputElement.textContent ?? "",
    buttonLabel: buttonElement.textContent ?? "",
    bridgeKeys: Object.keys(window.publication).sort(),
    hasNodeRequire: Reflect.has(globalThis, "require"),
    hasNodeProcess: Reflect.has(globalThis, "process"),
    environment: window.publication.environment,
  }),
  clickPublish: (): Promise<PublicationReply> => {
    buttonElement.click();
    if (completion === undefined) throw new Error("The real Publish button did not start a request");
    return completion;
  },
  wrongArgument: (): Promise<PublicationReply> => retainedPublish({ title: "Wrong argument shape" }),
  retained: (value: string): Promise<PublicationReply> => retainedPublish(value),
});
Object.defineProperty(window, "desktopFixture", { value: driver });
