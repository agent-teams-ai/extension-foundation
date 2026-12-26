// Run by request.test.ts, which gives this process the test certificate and a proxy.
import assert from "node:assert/strict"
import test from "node:test"
import { blockedAddress } from "../../../src/features/network/domain/blocked-addresses.ts"
import type { ReadSecret } from "../../../src/features/network/application/ports/request.ts"
import { client, refusal, refused, serve } from "./support.ts"
import type { Answerer } from "./support.ts"

const MEGABYTE = 1_048_576
const VALUE = "token-4f1c9"

test("1: only an exact allowed origin is reached", async () => {
  const server = await serve()
  const other = await serve()
  const send = client({ to: [server.origin()], allow: [server.origin(), server.origin("other.test"), other.origin()] })
  assert.deepEqual((await send({ url: `${server.origin()}/a?b=1` })).body, "ok")
  assert.equal(server.seen[0]?.url, "/a?b=1")
  for (const url of [
    server.origin("other.test"), other.origin(), server.origin().replace("https:", "http:"),
    server.origin().replace("//", "//user:password@"), server.origin().replace("//", "//user@"), "not a url", "file:///etc/passwd",
    `ftp://allowed.test:${server.port}`,
  ]) {
    await refused(send({ url }), "address")
  }
  assert.equal(server.seen.length, 1)
  assert.equal(other.seen.length, 0)
})

test("1: plain HTTP and no limit at all are refused", async () => {
  const plain = await serve(undefined, "http")
  await refused(client({ to: [plain.origin()], allow: [] })({ url: plain.origin() }), "address")
  assert.equal((await client({ to: [plain.origin()] })({ url: plain.origin() })).status, 200)
  const send = client({ to: [], allow: [plain.origin()] })
  await refused(send({ url: plain.origin() }, { limits: [] }), "address")
  await refused(send({ url: plain.origin() }, { limits: [null, { to: "x" }] }), "address")
  assert.equal(plain.seen.length, 1)
})

test("2: the checked address is the connected one", async () => {
  const server = await serve()
  const local = client({ to: [server.origin()], allow: [] })
  await refused(local({ url: server.origin() }), "address")
  const mixed = client({
    to: [server.origin()], allow: [],
    resolve: async () => [{ address: "93.184.216.34", family: 4 }, { address: "127.0.0.1", family: 4 }],
  })
  await refused(mixed({ url: server.origin() }), "address")
  assert.equal(server.seen.length, 0)
  let asked = 0
  const rebinding = client({
    to: [server.origin()], allow: [],
    isBlocked: (address) => address !== "127.0.0.1",
    resolve: async () => [{ address: asked++ === 0 ? "127.0.0.1" : "127.0.0.2", family: 4 }],
  })
  assert.equal((await rebinding({ url: server.origin() })).body, "ok")
  assert.equal(asked, 1)
  assert.equal(server.seen.length, 1)
})

test("2: a resolver that fails or finds nothing is a network refusal", async () => {
  const url = "https://allowed.test"
  await refused(client({ to: [url], allow: [], resolve: async () => [] })({ url }), "network")
  await refused(client({ to: [url], allow: [], resolve: () => Promise.reject(new Error("ENOTFOUND 10.1.1.1")) })({ url }), "network")
})

test("3: a local address in any notation is refused", async () => {
  const urls = [
    "https://127.0.0.1", "https://127.1", "https://2130706433", "https://0x7f.1", "https://0177.0.0.1", "https://127.0.0.1.",
    "https://0.0.0.0", "https://[::1]", "https://[::]", "https://[::ffff:127.0.0.1]", "https://[::ffff:7f00:1]",
    "https://[0:0:0:0:0:ffff:a00:1]", "https://[64:ff9b::7f00:1]", "https://[2002:7f00:1::]", "https://[::7f00:1]",
    "https://[fe80::1]", "https://[fd00::1]", "https://169.254.169.254", "https://10.0.0.1", "https://192.168.1.1",
  ]
  for (const url of urls) {
    const send = client({ to: [new URL(url).origin], allow: [], resolve: () => assert.fail("a literal address is not resolved") })
    await refused(send({ url }), "address")
  }
})

test("3: every blocked range, and public addresses are not blocked", () => {
  for (const address of [
    "0.1.2.3", "10.255.0.1", "100.64.0.1", "100.127.255.255", "127.9.9.9", "169.254.0.1", "172.16.0.1", "172.31.255.255",
    "192.0.0.8", "192.0.2.1", "192.168.0.1", "198.18.0.1", "198.19.255.255", "198.51.100.1", "203.0.113.1", "224.0.0.1",
    "240.0.0.1", "255.255.255.255", "::", "::1", "fc00::1", "fdff::1", "fe80::1", "fec0::1", "ff02::1", "2001:db8::1",
    "2001:0:4136:e378:8000:63bf:3fff:fdd2", "::ffff:8.8.8.8", "::ffff:0:808:808", "64:ff9b::808:808", "64:ff9b:1::1",
    "2002:808:808::1", "fe80::1%eth0", "not an address", "",
  ]) {
    assert.equal(blockedAddress(address), true, address)
  }
  for (const address of ["8.8.8.8", "93.184.216.34", "100.128.0.1", "172.32.0.1", "192.0.1.1", "2606:4700:4700::1111", "2a00:1450::1"]) {
    assert.equal(blockedAddress(address), false, address)
  }
})

const redirect = (status: number, location: string): Answerer => (_request, response) => {
  response.writeHead(status, { location })
  response.end()
}

test("4: each redirect passes the same checks", async () => {
  const target = await serve()
  const foreign = await serve()
  const first = await serve((request, response) => redirect(302, request.url.slice(1))(request, response))
  const send = client({
    to: [first.origin(), target.origin(), "https://127.0.0.1:1"],
    allow: [first.origin(), target.origin(), foreign.origin()],
  })
  assert.equal((await send({ url: `${first.origin()}/${target.origin()}/done` })).body, "ok")
  await refused(send({ url: `${first.origin()}/${foreign.origin()}` }), "address")
  await refused(send({ url: `${first.origin()}/https://127.0.0.1:1` }), "address")
  await refused(send({ url: `${first.origin()}/http://allowed.test:${target.port}` }), "address")
  await refused(send({ url: `${first.origin()}/https://[` }), "redirect")
  assert.equal(foreign.seen.length, 0)
  assert.equal(target.seen.length, 1)
})

test("4: five redirects are followed, the sixth is not", async () => {
  const server = await serve((request, response) => {
    const left = Number(request.url.slice(1))
    if (left === 0) return void response.end("end")
    redirect(302, `/${left - 1}`)(request, response)
  })
  const send = client({ to: [server.origin()] })
  assert.equal((await send({ url: `${server.origin()}/5` })).body, "end")
  await refused(send({ url: `${server.origin()}/6` }), "redirect")
  assert.equal(server.seen.length, 12)
})

test("4: the method and the body after a redirect", async () => {
  const server = await serve((request, response) => {
    if (request.url === "/end") return void response.end("ok")
    redirect(Number(request.url.slice(1)), "/end")(request, response)
  })
  const send = client({ to: [server.origin()] })
  const after = async (status: number, method: "POST" | "PUT" | "HEAD" | "GET") => {
    await send({ url: `${server.origin()}/${status}`, method, ...(method === "POST" || method === "PUT" ? { body: "data", headers: { "content-type": "text/plain" } } : {}) })
    const last = server.seen.at(-1)
    return [last?.method, last?.body, last?.headers["content-type"]]
  }
  for (const status of [301, 302, 303]) {
    assert.deepEqual(await after(status, "POST"), ["GET", "", undefined])
  }
  assert.deepEqual(await after(303, "PUT"), ["GET", "", undefined])
  assert.deepEqual(await after(302, "PUT"), ["PUT", "data", "text/plain"])
  assert.deepEqual(await after(307, "POST"), ["POST", "data", "text/plain"])
  assert.deepEqual(await after(308, "PUT"), ["PUT", "data", "text/plain"])
  assert.deepEqual(await after(303, "HEAD"), ["HEAD", "", undefined])
})

test("4: other headers of the plugin stay with the first origin, also after coming back", async () => {
  const second = await serve((request, response) => redirect(302, `${request.url.slice(1)}/back`)(request, response))
  const first = await serve((request, response) => {
    if (request.url === "/back") return void response.end("ok")
    redirect(302, `${second.origin()}/${first.origin()}`)(request, response)
  })
  const send = client({ to: [first.origin(), second.origin()] })
  await send({ url: first.origin(), headers: { accept: "text/plain", "content-type": "a/b", "x-own": "1", authorization: "mine" } })
  const carried = [...first.seen, ...second.seen].map(({ headers }) => [headers["x-own"], headers.authorization, headers.accept])
  assert.deepEqual(carried, [["1", "mine", "text/plain"], [undefined, undefined, "text/plain"], [undefined, undefined, "text/plain"]])
})

const header = { secret: { secret: true as const, name: "token" }, prefix: "Bearer " }

// The secrets of `acme/sender` only.
const secrets = (sendTo: readonly string[], value = VALUE): ReadSecret => async (key, subject, name) =>
  key.plugin === "acme/sender" && key.area === "area" && subject.id === "ann" && name === "token" ? { value, sendTo } : undefined

const nameOf = (detail: unknown): unknown => Reflect.get(Object(detail), "name")

test("5 and 8: a secret goes only where the person agreed, and no error tells it", async () => {
  const server = await serve()
  const elsewhere = await serve()
  const first = await serve(redirect(302, `${elsewhere.origin()}/`))
  const to = [server.origin(), first.origin(), elsewhere.origin()]
  const input = { url: server.origin(), headers: { authorization: header } }
  await client({ to, secret: secrets([server.origin()]) })(input)
  assert.equal(server.seen[0]?.headers.authorization, `Bearer ${VALUE}`)
  const errors = [
    await refused(client({ to, secret: secrets([elsewhere.origin()]) })(input), "secret"),
    await refused(client({ to, secret: secrets([server.origin()]) })(input, { caller: { plugin: "acme/other", version: "1.0.0", contribution: "c" } }), "secret"),
    await refused(client({ to, secret: secrets([server.origin()]) })(input, { subject: { kind: "person", id: "bob" } }), "secret"),
    await refused(client({ to, secret: secrets([server.origin()], `${VALUE}\r\nx: 1`) })(input), "secret"),
    await refused(client({ to, secret: secrets([server.origin()]) })({ ...input, headers: { authorization: { ...header, prefix: "a\nb" } } }), "secret"),
    await refused(client({ to, secret: () => Promise.reject(new Error(VALUE)) })(input), "secret", "later"),
  ]
  assert.equal(server.seen.length, 1)
  errors.push(await refused(client({ to, secret: secrets(to), anonymous: true })(input), "secret"))
  errors.push(await refused(client({ to, secret: secrets([first.origin()]) })({ url: first.origin(), headers: { authorization: header } }), "redirect"))
  assert.equal(elsewhere.seen.length, 0)
  assert.equal(nameOf(errors[0]?.detail), "token")
  for (const error of errors) {
    const text = `${error.message} ${JSON.stringify(error.detail)} ${JSON.stringify(error)} ${String(error.cause)}`
    assert.ok(!text.includes(VALUE) && !text.includes("127.0.0.1"), text)
  }
})

test("5: between two origins of the secret the request goes on without the header", async () => {
  const second = await serve()
  const first = await serve(redirect(307, `${second.origin()}/`))
  const to = [first.origin(), second.origin()]
  await client({ to, secret: secrets(to) })({ url: first.origin(), headers: { "x-key": header } })
  assert.equal(second.seen.length, 1)
  assert.equal(second.seen[0]?.headers["x-key"], undefined)
})

const body = (bytes: Buffer | string, headers: Record<string, string> = {}): Answerer => (_request, response) => {
  response.writeHead(200, headers)
  response.end(bytes)
}

test("6: the sizes of the answer and of the request", async () => {
  const full = await serve(body(Buffer.alloc(MEGABYTE, "a")))
  assert.equal((await client({ to: [full.origin()] })({ url: full.origin() })).body.length, MEGABYTE)
  const over = await serve(body(Buffer.alloc(MEGABYTE + 1, "a")))
  await refused(client({ to: [over.origin()] })({ url: over.origin() }), "too-large")
  const wide = await serve(body("", { "x-wide": "a".repeat(17_000) }))
  await refused(client({ to: [wide.origin()] })({ url: wide.origin() }), "too-large")
  const server = await serve()
  const send = client({ to: [server.origin()] })
  await refused(send({ url: server.origin(), method: "POST", body: "é".repeat(MEGABYTE / 2 + 1) }), "too-large")
  await refused(send({ url: server.origin(), headers: { "x-wide": "a".repeat(17_000) } }), "too-large")
  assert.equal(server.seen.length, 0)
})

test("6: an endless answer is stopped and an abort closes the socket", async () => {
  const closed: Promise<void>[] = []
  let started = (): void => {}
  const writing = new Promise<void>((resolve) => { started = resolve })
  const server = await serve((request, response) => {
    closed.push(new Promise((resolve) => response.on("close", resolve)))
    const chunk = Buffer.alloc(65_536, "a")
    const pour = (): void => {
      while (!response.destroyed && response.write(chunk)) { /* until the socket is full */ }
    }
    if (request.url === "/endless") {
      response.on("drain", pour)
      return pour()
    }
    response.write("some", started)
  })
  const send = client({ to: [server.origin()] })
  await refused(send({ url: `${server.origin()}/endless` }), "too-large")
  const controller = new AbortController()
  const work = refusal(send({ url: server.origin() }, { signal: controller.signal }))
  await writing
  controller.abort()
  const error = await work
  assert.deepEqual([error.code, error.retry], ["cancelled", "later"])
  await Promise.all(closed)
  assert.equal((await refusal(send({ url: server.origin() }, { signal: controller.signal }))).code, "cancelled")
  assert.equal(server.seen.length, 2)
})

test("6: an answer that is not UTF-8 text, is compressed or is cut off", async () => {
  for (const [answer, reason] of [
    [body(Buffer.from([0xff, 0xfe, 0x00])), "not-text"],
    [body("data", { "content-encoding": "gzip" }), "not-text"],
    [(_request, response) => {
      response.writeHead(200, { "content-length": "10" })
      response.write("abc", () => response.socket?.destroy())
    }, "network"],
    [(_request, response) => void response.socket?.destroy(), "network"],
  ] satisfies readonly (readonly [Answerer, string])[]) {
    const server = await serve(answer)
    await refused(client({ to: [server.origin()] })({ url: server.origin() }), reason)
  }
})

test("7: forbidden headers and line breaks are refused before the connection", async () => {
  const server = await serve()
  const send = client({ to: [server.origin()] })
  const names = ["Host", "connection", "Content-Length", "transfer-encoding", "upgrade", "te", "trailer", "expect", "Cookie",
    "proxy-authorization", "Proxy-x", "sec-fetch-site", "bad name", "", "a:b"]
  for (const name of names) {
    await refused(send({ url: server.origin(), headers: { [name]: "1" } }), "header")
  }
  await refused(send({ url: server.origin(), headers: { "x-a": "1\r\nx-b: 2" } }), "header")
  await refused(send({ url: server.origin(), headers: { "x-a": "1\u0000" } }), "header")
  await refused(send({ url: server.origin(), headers: { "x-a": "snow \u2603" } }), "header")
  await refused(send({ url: server.origin(), headers: { "x-a": "1", "X-A": "2" } }), "header")
  await refused(send({ url: server.origin(), headers: { cookie: header } }), "header")
  assert.equal(server.seen.length, 0)
})

test("7: the answer has no cookies, and the request asks for no compression", async () => {
  const server = await serve(body("ok", { "set-cookie": "a=1", "x-kept": "yes" }))
  const answer = await client({ to: [server.origin()] })({ url: server.origin(), headers: { "Accept-Encoding": "gzip" } })
  assert.equal(answer.headers["set-cookie"], undefined)
  assert.equal(answer.headers["x-kept"], "yes")
  assert.equal(server.seen[0]?.headers["accept-encoding"], "identity")
})

test("9: the proxy of the environment is not used", async () => {
  assert.equal(process.env["HTTPS_PROXY"], "http://127.0.0.1:1")
  const server = await serve()
  assert.equal((await client({ to: [server.origin()] })({ url: server.origin() })).body, "ok")
})
