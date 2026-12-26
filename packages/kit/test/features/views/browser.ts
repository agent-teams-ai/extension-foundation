// A Chromium page whose only server is a map of files.
import type { TestContext } from "node:test"
import { chromium } from "playwright"
import type { Page } from "playwright"

export const origin = "http://kit.test"
const types: Readonly<Record<string, string>> = { js: "text/javascript", css: "text/css", html: "text/html" }

/** `undefined` when this machine has no browser; the check job on Linux installs one and must run. */
export async function openPage(context: TestContext, files: ReadonlyMap<string, string | Uint8Array>): Promise<Page | undefined> {
  const executablePath = process.env["EF_QUALIFICATION_BROWSER"]
  const required = executablePath !== undefined || (process.platform === "linux" && process.env["CI"] === "true")
  const launch = chromium.launch({ headless: true, ...(executablePath !== undefined && { executablePath }), args: ["--no-sandbox"] })
  const browser = await launch.catch((error: unknown) => {
    if (required) throw error
    context.skip("no Chromium is installed")
    return undefined
  })
  if (browser === undefined) return undefined
  context.after(() => browser.close())
  const page = await browser.newPage()
  await page.route(`${origin}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1)
    const body = path === "" ? "<!doctype html><div id=root></div>" : files.get(path)
    if (body === undefined) return route.fulfill({ status: 404 })
    const type = types[path.split(".").at(-1) ?? ""] ?? "text/html"
    await route.fulfill({ contentType: type, body: typeof body === "string" ? body : Buffer.from(body) })
  })
  await page.goto(`${origin}/`)
  return page
}
