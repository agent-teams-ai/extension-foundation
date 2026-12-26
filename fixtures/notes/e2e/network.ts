// Outside services of the scenarios: local HTTPS and HTTP servers that only write down what reaches them.
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer as createPlain, type RequestListener, type ServerResponse } from "node:http";
import { createServer } from "node:https";
import { join } from "node:path";
import { after } from "node:test";
import { repository } from "./build-plugins.ts";

// The certificate of the network tests of the Host: its names include 127.0.0.1.
const certificates = join(repository, "packages/host/test/features/network/cert");
export const certificate = join(certificates, "cert.pem");

export interface Server {
  readonly origin: string;
  readonly seen: readonly { readonly url: string; readonly authorization: string | undefined }[];
  /** Resolves when the server has received `count` requests. */
  readonly received: (count: number) => Promise<void>;
}

export type Answer = (url: string, response: ServerResponse) => void;

export async function serve(answer: Answer = (_url, response) => void response.end("ok"),
  scheme: "https" | "http" = "https"): Promise<Server> {
  const seen: { url: string; authorization: string | undefined }[] = [];
  const waiting = new Set<() => void>();
  const listener: RequestListener = (request, response) => {
    request.resume().on("end", () => {
      seen.push({ url: request.url ?? "", authorization: request.headers.authorization });
      for (const check of waiting) check();
      answer(request.url ?? "", response);
    });
  };
  const server = scheme === "http" ? createPlain(listener) : createServer(
    { key: readFileSync(join(certificates, "key.pem")), cert: readFileSync(certificate) }, listener);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  after(() => {
    server.closeAllConnections();
    server.close();
  });
  const address = server.address();
  if (typeof address !== "object" || address === null) throw new Error("no port");
  return {
    origin: `${scheme}://127.0.0.1:${address.port}`,
    seen,
    received: count => new Promise(resolve => {
      const check = () => {
        if (seen.length < count) return;
        waiting.delete(check);
        resolve();
      };
      waiting.add(check);
      check();
    }),
  };
}
