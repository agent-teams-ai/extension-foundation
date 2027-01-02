import { reviewedInstall, reviewedRemoval, sendReviewed, type ReviewedStep } from "./reviewed.ts";
// The scenarios of permissions, questions and history, from installed archives and in real processes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { historyChecks } from "@extension-foundation/host/testing";
import { pluginHistory } from "../src/db/history.ts";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { repository } from "./build-plugins.ts";
import { certificate, serve, type Server } from "./network.ts";
import { conversation, installation, installOnce, request, result, session, withData, type Reply, type Request }
  from "./process.ts";

installOnce();

const createTask = "acme/projects/create-task";
const p1 = { type: "app/project", id: ["p1"] };
const p2 = { type: "app/project", id: ["p2"] };
const task = (title: string, projectId = "p1"): Request =>
  request("call", { operation: createTask, input: { projectId, title } });
const run = (operation: string, input: object = {}): Request => request("call", { operation, input });
const eve = (name: string, value: string): Request => run("eve/hostile/" + name, { value });

const archiveOf = (plugin: string, version = "1.0.0"): string => {
  const built = [...installation.plugins, ...installation.extra]
    .find(one => one.id === plugin && one.manifest.version === version);
  assert.ok(built !== undefined, plugin);
  return built.archive;
};
const install = (plugin: string, version?: string): ReviewedStep =>
  reviewedInstall("file:" + archiveOf(plugin, version));
const yes = (contribution: string, target: string, object: object | "every" = "every") =>
  ({ contribution, target, object, lasts: "always" });
const allow = (plugin: string, ...grants: readonly object[]): Request => request("allow", { plugin, grants });
/** What `create-task` of `acme/projects` needs, for one project only. */
const acme = allow("acme/projects", yes("acme/projects/main", "app/issues.create", p1));

interface Question {
  readonly id: string;
  readonly revision: number;
  readonly target: string;
  readonly noLimit?: true;
  readonly canAnswerOnce: boolean;
  readonly items: readonly { readonly object: unknown }[];
}
interface Questionnaire { readonly items: readonly Question[]; readonly limited: readonly string[] }
interface Permissions {
  readonly grants: readonly { readonly id: string; readonly target: string }[];
}
interface Activity { readonly started: { readonly target: string }; readonly result: string }
interface View { readonly plugin: string; readonly status: string; readonly problems: readonly { code: string }[] }

type App = ReturnType<typeof conversation>;
const ask = async <T>(app: App, one: ReviewedStep): Promise<T> => result<T>(await sendReviewed(app, one));
const titles = async (app: App): Promise<readonly string[]> =>
  (await ask<{ title: string }[]>(app, request("note.list"))).map(note => note.title);
const questions = async (app: App): Promise<Questionnaire> => ask<Questionnaire>(app, request("questions"));
const answer = (question: Question, given: string): Request =>
  request("answer", { id: question.id, revision: question.revision, answer: given });
const refused = (reply: Reply | undefined, code: string, retry?: string): void => {
  assert.equal(reply?.ok, false, JSON.stringify(reply?.result));
  assert.equal(reply.error?.code, code, JSON.stringify(reply.error));
  if (retry !== undefined) assert.equal(reply.error?.retry, retry);
};
/** Sends every request and expects each to succeed. */
const all = async (app: App, ...requests: readonly ReviewedStep[]): Promise<void> => {
  for (const one of requests) await ask(app, one);
};

async function running(data: string, env: Readonly<Record<string, string>>, body: (app: App) => Promise<void>) {
  const app = conversation(data, env);
  try {
    await body(app);
    await app.send(request("close"));
  } finally {
    await app.end();
  }
}
const inApp = (body: (app: App) => Promise<void>, env: Readonly<Record<string, string>> = {}) =>
  withData(data => running(data, env, body));

const outside = (...servers: readonly Server[]) =>
  ({ NODE_EXTRA_CA_CERTS: certificate, NOTES_ALLOW: servers.map(server => server.origin).join(",") });
/** `dave/sender` installed, allowed to send, with its address and its key saved. */
const sender = (server: Server): readonly ReviewedStep[] => [
  install("dave/sender"),
  request("saveSettings", { plugin: "dave/sender", values: { url: server.origin, key: "s3cret" },
    shown: { key: [server.origin] } }),
  allow("dave/sender", yes("dave/sender/deliver", "host/http.request"), yes("dave/sender/mirror", "host/http.request"),
    yes("dave/sender/mirror", "notes/note-saved")),
];
const deliver = (text: string): Request => run("dave/sender/send", { text });

test("the history of the application keeps the promises of a history", async () => {
  await withData(async data => {
    let count = 0;
    const checks = historyChecks(async () => {
      const orm = await openDatabase(join(data, String(count += 1)));
      return { history: pluginHistory(orm), dispose: () => closeDatabase(orm) };
    });
    for (const check of checks) await check.run();
  });
});

test("1: without a grant the call is refused and asked once; after \"always\" it works, after a restart too", () =>
  withData(async data => {
    await running(data, {}, async app => {
      await all(app, install("acme/projects"));
      refused(await app.send(task("first")), "denied", "after-grant");
      const { items } = await questions(app);
      assert.deepEqual(items.map(one => [one.target, one.items.map(item => item.object)]),
        [["app/issues.create", [p1]]]);
      assert.deepEqual(await titles(app), []);
      const [shown] = items;
      assert.ok(shown !== undefined);
      const decision = { id: shown.id, revision: shown.revision, answer: "always" };
      refused(await app.send(request("answer", { ...decision, by: { kind: "person", id: "other" } })), "bad-request");
      refused(await app.send(request("answer", { ...decision, wider: { everyone: true, by: "other" } })), "bad-request");
      refused(await app.send(request("answer", { ...decision, wider: { object: p2 } })), "invalid-value");
      assert.deepEqual((await questions(app)).items, items);
      assert.deepEqual((await ask<Permissions>(app, request("permissions", { plugin: "acme/projects" }))).grants, []);
      assert.deepEqual(await titles(app), []);
      await all(app, request("answer", { ...decision, wider: { object: p1 } }), task("first"));
    });
    await running(data, {}, async app => {
      await all(app, task("second"));
      assert.deepEqual([...await titles(app)].sort(), ["first", "second"]);
    });
  }));

test("2: \"once\" serves one call, \"no\" refuses without a question, \"closed\" asks again", async () => {
  // A need whose whole input the operation gives: the one-time answer is for exactly the input of the request.
  await inApp(async app => {
    await all(app, ...hostile());
    const look = (project: string) => app.send(eve("look", project));
    refused(await look("p1"), "denied", "after-grant");
    const [first] = (await questions(app)).items;
    assert.ok(first !== undefined);
    assert.equal(first.canAnswerOnce, true);
    await all(app, answer(first, "once"), eve("look", "p1"));
    refused(await look("p1"), "denied", "after-grant");
    const [again] = (await questions(app)).items;
    await all(app, answer(again as Question, "once"));
    refused(await look("p2"), "denied", "after-grant");
    const other = (await questions(app)).items;
    await all(app, ...other.map(one => answer(one, "no")));
    refused(await look("p2"), "denied", "never");
    assert.deepEqual((await questions(app)).items, []);
  });
  await inApp(async app => {
    await all(app, install("acme/projects"));
    refused(await app.send(task("a")), "denied");
    const [first] = (await questions(app)).items;
    await all(app, answer(first as Question, "closed"));
    refused(await app.send(task("a")), "denied", "after-grant");
    assert.equal((await questions(app)).items.length, 1);
    assert.deepEqual(await titles(app), []);
  });
});

test("3: a grant revoked during a long call lets that call end and refuses the next one", async () => {
  let release = () => { /* set when the request arrives */ };
  const server = await serve((_url, response) => {
    release = () => void response.end("ok");
  });
  await inApp(async app => {
    await all(app, ...sender(server));
    const { call } = await ask<{ call: number }>(app, request("begin", { operation: "dave/sender/send",
      input: { text: "slow" } }));
    await server.received(1);
    const { grants } = await ask<Permissions>(app, request("permissions", { plugin: "dave/sender" }));
    await all(app, request("revoke", { plugin: "dave/sender", grants: grants.map(grant => grant.id) }));
    release();
    assert.deepEqual(await ask(app, request("finish", { call })), { status: 200 });
    refused(await app.send(deliver("again")), "denied");
    assert.equal(server.seen.length, 1);
  }, outside(server));
});

test("4: of two answers to one question the second finds it gone", () => inApp(async app => {
  await all(app, install("acme/projects"));
  refused(await app.send(task("a")), "denied");
  const [asked] = (await questions(app)).items;
  await all(app, answer(asked as Question, "always"));
  refused(await app.send(answer(asked as Question, "no")), "gone");
}));

/** The plugins stay as they were installed; the application starts again with another list or other rules. */
async function changed(before: readonly ReviewedStep[], change: string,
  body: (app: App) => Promise<void>): Promise<void> {
  await withData(async data => {
    await running(data, {}, app => all(app, ...before));
    await running(data, { NOTES_APP: change }, body);
  });
}

test("5: a harmless capability that becomes important asks every user of it", () =>
  changed([install("acme/projects"), install("dave/sender"), install("eve/hostile"),
    request("trust", { plugin: "eve/hostile", on: true }), eve("keep", "keep"), eve("keep", "use")], "important",
  async app => {
    refused(await app.send(eve("keep", "keep")), "denied", "after-grant");
    assert.deepEqual((await questions(app)).items.map(one => one.target), ["app/projects.read"]);
  }));

test("5: a new rule of the application refuses what was granted", () =>
  changed([install("acme/projects"), acme, task("abcd")], "rule", async app => {
    const before = await ask<readonly { id: string; project: string; title: string; text: string }[]>(
      app, request("note.list"));
    assert.deepEqual(before.map(({ project, title, text }) => ({ project, title, text })),
      [{ project: "p1", title: "abcd", text: "" }]);
    refused(await app.send(task("abcd")), "denied", "never");
    assert.deepEqual(await ask(app, request("note.list")), before);
  }));

test("5: a capability split into a group asks for both parts, and one of them is not enough", () =>
  changed([install("acme/projects")], "split", async app => {
    refused(await app.send(task("a")), "denied", "after-grant");
    const asked = (await questions(app)).items;
    assert.deepEqual(asked.map(one => one.target).sort(), ["app/issues.draft", "app/issues.publish"]);
    await all(app, answer(asked.find(one => one.target === "app/issues.draft") as Question, "always"));
    refused(await app.send(task("a")), "denied");
    assert.deepEqual(await titles(app), []);
    await all(app, answer(asked.find(one => one.target === "app/issues.publish") as Question, "always"), task("a"));
    assert.deepEqual(await titles(app), ["a"]);
  }));

test("5: a grant for one object says nothing about another", () => inApp(async app => {
  await all(app, install("acme/projects"), acme, task("mine"));
  refused(await app.send(task("other", "p2")), "denied", "after-grant");
  assert.deepEqual(await titles(app), ["mine"]);
}));

test("5: a new optional limit asks for the wide permission and says that the author set none", () =>
  changed([install("acme/projects")], "limit", async app => {
    refused(await app.send(task("a")), "denied");
    assert.deepEqual((await questions(app)).items.map(one => one.noLimit), [true]);
  }));

test("5: a renamed capability is found by its old name", () =>
  changed([install("acme/projects")], "renamed", async app => {
    refused(await app.send(task("a")), "denied", "after-grant");
    const [asked] = (await questions(app)).items;
    assert.equal(asked?.target, "app/tasks.create");
    await all(app, answer(asked as Question, "always"), task("a"));
    assert.deepEqual(await titles(app), ["a"]);
  }));

test("5: an absent capability switches off only what needs it", () =>
  changed([install("acme/projects"), acme], "absent", async app => {
    refused(await app.send(task("a")), "denied", "never");
    const tabs = await ask<{ id: string }[]>(app, request("items", { place: "acme/projects/tabs" }));
    assert.deepEqual(tabs.map(one => one.id), ["acme/projects/overview"]);
    assert.deepEqual(await titles(app), []);
  }));

/** The archive with its manifest rewritten by hand. */
function edited(data: string, plugin: string, edit: (manifest: string) => string): string {
  const folder = join(data, "edited");
  execFileSync(process.execPath, ["-e", "require('node:fs').mkdirSync(process.argv[1], { recursive: true })", folder]);
  execFileSync("tar", ["-xzf", archiveOf(plugin), "-C", "."], { cwd: folder });
  const file = join(folder, "package", "plugin.json");
  const before = readFileSync(file, "utf8");
  const after = edit(before);
  assert.notEqual(after, before);
  writeFileSync(file, after);
  execFileSync("tar", ["-czf", "edited.tgz", "package"], { cwd: folder });
  return "file:" + join(folder, "edited.tgz");
}
type Use = { id?: string; on?: unknown; only?: unknown };
/** Changes every use of one capability, wherever the manifest names it. */
const uses = (id: string, change: (use: Use) => void) => (text: string): string =>
  JSON.stringify(JSON.parse(text, (_key, value: unknown) => {
    if (typeof value === "object" && value !== null && "id" in value && value.id === id) change(value as Use);
    return value;
  }));

test("6: a manifest edited by hand is shown with its problems and not installed", () => withData(async data => {
  const cases = [
    ["dave/sender", "open-capability", uses("host/http.request", use => { delete use.only; })],
    ["acme/projects", "need-without-object", uses("app/issues.create", use => { delete use.on; })],
    ["acme/projects", "bad-on", uses("app/issues.create", use => {
      if (use.on !== undefined) use.on = { other: "projectId" };
    })],
  ] as const;
  await running(data, {}, async app => {
    for (const [plugin, code, edit] of cases) {
      const source = edited(join(data, code + Math.random()), plugin, edit);
      const { problems, preview } = await ask<{ preview: string; problems: { code: string }[] }>(app, request("preview", { source }));
      assert.ok(problems.some(problem => problem.code === code), JSON.stringify(problems));
      refused(await app.send(request("install", { preview, choice: "fresh" })), "need-problems");
    }
    assert.deepEqual(await ask(app, request("state")), []);
  });
}));

test("7: a new address asks for the secret again, and a redirect never carries it elsewhere", async () => {
  const second = await serve();
  const first = await serve((url, response) => {
    response.writeHead(url === "/away" ? 307 : 200, url === "/away" ? { location: second.origin + "/taken" } : {});
    response.end("ok");
  });
  await inApp(async app => {
    await all(app, ...sender(first), deliver("here"));
    assert.deepEqual(first.seen.map(one => [one.url, one.authorization]), [["/here", "Bearer s3cret"]]);
    refused(await app.send(deliver("away")), "failed");
    assert.equal(second.seen.length, 0);
    await all(app, request("saveSettings", { plugin: "dave/sender", values: { url: second.origin } }));
    // The grant was for the old address, and so was the secret: both are asked again.
    refused(await app.send(deliver("moved")), "denied", "after-grant");
    await all(app, allow("dave/sender", yes("dave/sender/deliver", "host/http.request")));
    const reply = await app.send(deliver("moved"));
    refused(reply, "failed");
    assert.match(JSON.stringify(reply.error?.detail), /"secret"/u);
    assert.equal(second.seen.length, 0);
  }, outside(first, second));
});

const hostile = () => [install("acme/projects"), install("dave/sender"), install("eve/hostile"), acme];
const said = async (app: App, name: string, value: string): Promise<string> =>
  (await ask<{ said: string }>(app, eve(name, value))).said;
/** `who reason`: the contribution that was refused, or for a call of a person the target. */
const reasons = async (app: App): Promise<readonly string[]> =>
  (await ask<{ code: string; contribution?: string; detail?: { target?: string; reason?: string } }[]>(app,
    request("diagnostics")))
    .map(entry => `${entry.contribution ?? entry.detail?.target} ${entry.detail?.reason ?? entry.code}`);

test("8: a plugin does not reach another project through the operation of another, itself or by a wrapper", async () => {
  await inApp(async app => {
    // An operation is an object of its own kind: its object is the value of the named field.
    const project1 = { type: createTask, id: ["p1"] };
    await all(app, ...hostile(), allow("eve/hostile", yes("eve/hostile/on-cross", createTask, project1)));
    assert.equal(await said(app, "cross", "p1"), "done");
    assert.match(await said(app, "cross", "p2"), /^denied/u);
    assert.deepEqual(await titles(app), ["from eve"]);
    assert.ok((await reasons(app)).includes("eve/hostile/on-cross missing"), "no reason");
  });
  await inApp(async app => {
    await all(app, ...hostile(), allow("eve/hostile", yes("eve/hostile/redirect", createTask)));
    refused(await app.send(task("mine")), "denied");
    assert.deepEqual(await reasons(app), [`${createTask} missing`]);
    assert.deepEqual(await titles(app), []);
  });
});

// Only a decision about access is written to the diagnostics: these four are refused behind it, and the reason
// reaches the plugin alone.
test("8: a local address, a kept context, a foreign state and a foreign secret are refused", async () => {
  const local = await serve();
  const server = await serve();
  await inApp(async app => {
    const url = (to: Server) => request("saveSettings", { plugin: "eve/hostile", values: { url: to.origin } });
    // The application allows `server` only: `local` is refused for its address.
    await all(app, ...hostile(), ...sender(server).slice(1), url(local), allow("eve/hostile",
      yes("eve/hostile/on-local", "host/http.request"), yes("eve/hostile/on-keep", "app/projects.read")));
    assert.equal(await said(app, "local", local.origin), 'failed {"reason":"address"}');
    assert.equal(await said(app, "keep", "keep"), "kept");
    assert.equal(await said(app, "keep", "use"), "unavailable null");
    // Exercise the same connector and populate Dave's private state before Eve tries to read it.
    assert.deepEqual(await ask(app, deliver("sent-by-dave")), { status: 200 });
    assert.equal(server.seen.length, 1);
    assert.equal(await said(app, "state", ""), "unavailable null");
    // To the allowed origin, so that nothing but the secret can be the reason.
    await all(app, url(server), allow("eve/hostile", yes("eve/hostile/on-steal", "host/http.request")));
    assert.equal(await said(app, "steal", server.origin), 'failed {"name":"key","reason":"secret"}');
    assert.deepEqual([local.seen.length, server.seen.length], [0, 1]);
    assert.equal(server.seen[0]?.url, "/sent-by-dave");
  }, outside(server));
});

test("8: a hundred different requests make twenty questions", () => inApp(async app => {
  await all(app, ...hostile());
  for (let index = 0; index < 100; index += 1) refused(await app.send(eve("flood-" + index, "x")), "denied");
  const { items, limited } = await questions(app);
  assert.equal(items.length, 20);
  assert.deepEqual(limited, ["eve/hostile"]);
  const found = await reasons(app);
  for (let index = 0; index < 100; index += 1) assert.ok(found.includes(`eve/hostile/flood-${index} missing`));
}));

test("8: an old name of another plugin cannot be claimed", () => withData(async data => {
  await running(data, {}, async app => {
    await all(app, install("acme/projects"), install("dave/sender"));
    const source = edited(data, "eve/hostile", text => {
      const manifest = JSON.parse(text) as { opens: { operations: { id: string; renamedFrom?: string[] }[] } };
      const [first] = manifest.opens.operations;
      if (first !== undefined) first.renamedFrom = ["dave/sender/status"];
      return JSON.stringify(manifest);
    });
    const installed = await sendReviewed(app, reviewedInstall(source));
    refused(installed, "bad-manifest");
    assert.match(JSON.stringify(installed.error?.detail), /"code":"foreign-name"/u);
    assert.deepEqual(await ask(app, run("dave/sender/status")), { ok: true });
    assert.ok(!(await ask<View[]>(app, request("state"))).some(view => view.plugin === "eve/hostile"));
  });
}));

test("8: what would send where only reading is promised is not installed", () => inApp(async app => {
  await all(app, install("dave/sender"));
  const source = "file:" + archiveOf("eve/leak");
  const { problems, preview } = await ask<{ preview: string; problems: { code: string }[] }>(app, request("preview", { source }));
  assert.deepEqual(problems.map(problem => problem.code), ["read-only"]);
  refused(await app.send(request("install", { preview, choice: "fresh" })), "need-problems");
  assert.deepEqual(await ask(app, run("dave/sender/status")), { ok: true });
  assert.deepEqual(await titles(app), []);
}));

test("9: NOT PROTECTED: a plugin in the process of the application reads and writes files and patches globals", () =>
  withData(async data => {
    await running(data, {}, async app => {
      const file = join(data, "escaped");
      await all(app, ...hostile());
      assert.equal(await said(app, "escape", file), "done");
      assert.equal(readFileSync(file, "utf8"), "true");
    });
  }));

test("10: nothing is sent when the history cannot open an activity", async () => {
  const server = await serve();
  await withData(async data => {
    await running(data, outside(server), app => all(app, ...sender(server)));
    await running(data, { ...outside(server), NOTES_FAULT: "history-before" }, async app => {
      refused(await app.send(deliver("a")), "failed");
      assert.equal(server.seen.length, 0);
    });
  });
});

const results = async (app: App): Promise<readonly string[]> =>
  (await ask<{ readonly activities: readonly Activity[] }>(app, request("history", { plugin: "dave/sender" }))).activities
    .filter(activity => activity.started.target === "host/http.request")
    .map(activity => activity.result);

test("10: what was sent before the history failed or the process died is sent once and unknown", async () => {
  const server = await serve((url, response) => {
    if (url !== "/hang") response.end("ok");
  });
  await withData(async data => {
    await running(data, outside(server), app => all(app, ...sender(server)));
    await running(data, { ...outside(server), NOTES_FAULT: "history-after" }, app => all(app, deliver("a")));
    const killed = conversation(data, outside(server));
    await ask(killed, request("begin", { operation: "dave/sender/send", input: { text: "hang" } }));
    await server.received(2);
    await killed.kill();
    await running(data, outside(server), async app => {
      assert.deepEqual(await results(app), ["unknown", "unknown"]);
      assert.deepEqual(server.seen.map(one => one.url), ["/a", "/hang"]);
    });
  });
});

test("11: after a refused second step, the error names what was done, and it was done once", () => inApp(async app => {
  await all(app, ...hostile(), allow("eve/hostile", yes("eve/hostile/on-twice", "app/issues.create", p1)));
  const reply = await app.send(eve("twice", "p2"));
  refused(reply, "denied");
  assert.match(JSON.stringify(reply.error?.detail), /"done":\[\{.*app\/issues\.create/u);
  assert.deepEqual(await titles(app), ["first"]);
}));

const note = request("note.add", { project: "p1", title: "t", text: "" });

test("12: a listener that did not finish runs after the restart", async () => {
  let held = true;
  const server = await serve((_url, response) => {
    if (!held) response.end("ok");
  });
  await withData(async data => {
    await running(data, outside(server), app => all(app, ...sender(server)));
    const killed = conversation(data, outside(server));
    await ask(killed, note);
    await server.received(1);
    await killed.kill();
    held = false;
    await running(data, outside(server), async app => {
      await server.received(2);
      await ask(app, request("state"));
    });
    assert.equal(server.seen.length, 2);
  });
});

test("12: a listener that cannot start after one restart runs once after the next", async () => {
  let held = true;
  const server = await serve((_url, response) => {
    if (!held) response.end("ok");
  });
  await withData(async data => {
    await running(data, outside(server), app => all(app, ...sender(server)));
    const killed = conversation(data, outside(server));
    await ask(killed, note);
    await server.received(1);
    await killed.kill();
    held = false;
    await running(data, { ...outside(server), NOTES_FAULT: "load" }, app => all(app, request("state")));
    assert.equal(server.seen.length, 1);
    await running(data, outside(server), () => server.received(2));
    await running(data, outside(server), app => all(app, request("state")));
    assert.equal(server.seen.length, 2);
  });
});

test("13: a plugin of a removed name finds no grant, question or secret of the old one", async () => {
  const server = await serve();
  await inApp(async app => {
    await all(app, ...sender(server));
    await all(app, install("acme/projects"), acme, task("kept"));
    const before = await ask<Permissions>(app, request("permissions", { plugin: "acme/projects" }));
    assert.equal(before.grants.length, 1);
    await all(app, request("revoke", { plugin: "acme/projects", grants: before.grants.map(grant => grant.id) }));
    refused(await app.send(task("a")), "denied", "after-grant");
    const [oldQuestion] = (await questions(app)).items;
    assert.ok(oldQuestion);
    const reuse = (plugin: string, version?: string): ReviewedStep => async app => {
      const shown = await app.send(request("preview", { source: "file:" + archiveOf(plugin, version) }));
      if (!shown.ok) return shown;
      const preview = result<{ preview: string; operation: string; choices: readonly string[] }>(shown);
      assert.deepEqual(preview.choices, ["reuse"]);
      const installed = await app.send(request("install", { preview: preview.preview, choice: "reuse" }));
      if (installed.ok) assert.equal(result<{ operation: string }>(installed).operation, preview.operation);
      return installed;
    };
    await all(app, reviewedRemoval("dave/sender", "keep"),
      reviewedRemoval("acme/projects", "keep"),
      reuse("dave/sender", "2.0.0"), reuse("acme/projects"));
    assert.deepEqual((await questions(app)).items, []);
    refused(await app.send(task("a")), "denied", "after-grant");
    const [freshQuestion] = (await questions(app)).items;
    assert.ok(freshQuestion);
    assert.equal(freshQuestion.id, oldQuestion.id);
    assert.notEqual(freshQuestion.revision, oldQuestion.revision);
    refused(await app.send(answer(oldQuestion, "always")), "gone");
    assert.deepEqual((await questions(app)).items, [freshQuestion]);
    assert.deepEqual(await titles(app), ["kept"]);
    await all(app, answer(freshQuestion, "always"), task("a"));
    assert.deepEqual([...await titles(app)].sort(), ["a", "kept"]);
    assert.deepEqual((await ask<Permissions>(app, request("permissions", { plugin: "dave/sender" }))).grants, []);
    await all(app, allow("dave/sender", yes("dave/sender/deliver", "host/http.request")),
      request("saveSettings", { plugin: "dave/sender", values: { url: server.origin } }));
    refused(await app.send(deliver("b")), "failed");
    assert.equal(server.seen.length, 0);
  }, outside(server));
});

test("14: the Host has no mode that allows everything", () => {
  const source = join(repository, "packages/host/src");
  assert.ok(existsSync(source));
  for (const file of readdirSync(source, { recursive: true, encoding: "utf8" })) {
    if (file.endsWith(".ts")) assert.doesNotMatch(readFileSync(join(source, file), "utf8"), /test-allow-all/u, file);
  }
});

test("15: a consumer before its provider stays running when its needs stop fitting, and says so", () =>
  withData(async data => {
    const statusOf = async (app: App) => (await ask<View[]>(app, request("state")))
      .find(view => view.plugin === "eve/hostile");
    await running(data, {}, async app => {
      await all(app, install("dave/sender"), install("eve/hostile"));
      assert.equal((await statusOf(app))?.status, "waiting");
      await all(app, install("acme/projects"));
      assert.deepEqual(await statusOf(app), { ...await statusOf(app), status: "running", problems: [] });
    });
    await running(data, { NOTES_APP: "only-required" }, async app => {
      const eveNow = await statusOf(app);
      assert.equal(eveNow?.status, "running");
      assert.notDeepEqual(eveNow.problems, []);
      refused(await app.send(eve("twice", "p1")), "denied", "never");
      assert.equal(await said(app, "escape", join(data, "still")), "done");
      await all(app, reviewedRemoval("acme/projects"));
      assert.deepEqual((await ask<View[]>(app, request("state"))).flatMap(view => view.problems), []);
      assert.deepEqual(await titles(app), []);
    });
  }));
