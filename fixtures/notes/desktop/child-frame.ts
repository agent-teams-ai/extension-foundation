/** A terminal refusal belongs to the same routed connection as ordinary frames. */
export function relayChildFrame(text: string, deliver: (connection: number, text: string | undefined) => void): void {
  const value: unknown = JSON.parse(text);
  if (value === null || typeof value !== "object" || !("connection" in value) || !Number.isSafeInteger(value.connection) || typeof value.connection !== "number" || value.connection < 1 || !("kind" in value)) return;
  if (value.kind === "closed") deliver(value.connection, undefined);
  else if (value.kind === "message" && "text" in value && typeof value.text === "string") deliver(value.connection, value.text);
}
