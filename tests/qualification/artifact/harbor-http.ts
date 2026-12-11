import assert from "node:assert/strict";
import { request } from "node:https";

export interface HarborResponse { readonly status: number; readonly data: unknown }

/** Fixture-owned API client; CA verification and credentials stay on this request. */
export function harborApi(address: string, ca: Buffer, password: string) {
  const authorization = "Basic " + Buffer.from("admin:" + password).toString("base64");
  return async (method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<HarborResponse> => {
    assert.ok(path.startsWith("/") && !path.startsWith("//") && !path.includes(".."));
    const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    return new Promise((resolve, reject) => {
      const outgoing = request("https://" + address + "/api/v2.0" + path, {
        method, ca, minVersion: "TLSv1.2", agent: false, signal: AbortSignal.timeout(5_000),
        headers: { Authorization: authorization, Accept: "application/json",
          ...(payload === undefined ? {} : { "Content-Type": "application/json", "Content-Length": payload.byteLength }) },
      }, incoming => {
        const chunks: Buffer[] = [];
        let size = 0;
        incoming.once("error", reject);
        incoming.on("data", (chunk: Buffer) => {
          size += chunk.byteLength;
          if (size > 1024 * 1024) {
            incoming.destroy(new Error("Harbor fixture API response exceeded its bound"));
            return;
          }
          chunks.push(chunk);
        });
        incoming.once("end", () => {
          try {
            const text = Buffer.concat(chunks).toString("utf8");
            const data: unknown = text.length === 0 ? undefined : JSON.parse(text);
            assert.ok(incoming.statusCode !== undefined);
            resolve({ status: incoming.statusCode, data });
          } catch (error) { reject(error); }
        });
      });
      outgoing.once("error", reject);
      outgoing.end(payload);
    });
  };
}
