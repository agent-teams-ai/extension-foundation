import { readTitlePlanProjection } from "./title-host.js";
import type { TitleClick, TitleConsent, TitleOutcome, TitlePanelSnapshot } from "./title-host.js";

export type { TitlePanelSnapshot } from "./title-host.js";

/** Browser transport receives no title value, authority port, session token or publisher function. */
export interface TitlePanelPorts {
  readonly readSnapshot: () => Promise<TitlePanelSnapshot>;
  readonly invoke: (click: TitleClick) => Promise<TitleOutcome>;
  readonly confirm: (preview: TitleConsent) => Promise<boolean>;
}
const plain = (value: unknown, limit: number): value is string => typeof value === "string" && value.length > 0 &&
  value.length <= limit && /^[\p{L}\p{N} @.,():!?/'_-]+$/u.test(value);
const sameClick = (a: TitleClick, b: TitleClick) => a.user === b.user && a.workspace === b.workspace &&
  a.document === b.document && a.revision === b.revision && a.installation === b.installation &&
  a.generationId === b.generationId && a.planId === b.planId && a.configurationRevision === b.configurationRevision;
function validSnapshot(value: TitlePanelSnapshot): boolean {
  if (value === null || typeof value !== "object" || !plain(value.revision, 256)) return false;
  if (value.visible === false) return true;
  if (value.visible !== true || !Number.isSafeInteger(value.commandRevision) || !plain(value.author, 120) ||
    !plain(value.label, 120) || typeof value.needsConfirmation !== "boolean") return false;
  try { readTitlePlanProjection(value.plan); } catch { return false; }
  const pending = value.pendingUpdate;
  if (pending !== undefined) {
    try { readTitlePlanProjection(pending.plan); } catch { return false; }
    if (pending.preview === null || typeof pending.preview !== "object" || pending.preview.permission !== "personal-title/button/self" ||
      ![pending.preview.planId, pending.preview.user, pending.preview.workspace, pending.preview.installation, pending.preview.policyRevision,
        pending.preview.configurationRevision].every(field => plain(field, 256)) || !Array.isArray(pending.preview.artifacts) ||
      JSON.stringify([...pending.preview.artifacts].sort()) !== JSON.stringify(pending.plan.dependencies.map(row => row.digest).sort()) ||
      !Array.isArray(pending.examples) || pending.examples.length !== 3 || pending.examples.some(row => !["[BUG] (UI) Empty title", "[BUG] Empty title", "Empty title"].includes(row.input) || !["fits", "remark"].includes(row.outcome))) return false;
  }
  const additional = pending?.additionalControl;
  if (additional !== undefined && (additional.input !== "[BUG] (A) Empty title" || additional.before !== "fits" ||
    additional.expectedAfter !== "remark" || !plain(additional.description, 200))) return false;
  const click = value.click;
  const preview = value.preview;
  return click !== null && typeof click === "object" && [click.planId, click.user, click.workspace, click.document, click.revision,
    click.installation, click.generationId, click.configurationRevision].every(field => plain(field, 256)) &&
    preview !== null && typeof preview === "object" && preview.user === click.user && preview.workspace === click.workspace &&
    preview.planId === click.planId && preview.installation === click.installation && preview.configurationRevision === click.configurationRevision && preview.permission === "personal-title/button/self" &&
    [preview.planId, preview.user, preview.workspace, preview.installation, preview.policyRevision, preview.configurationRevision]
      .every(field => plain(field, 256)) && Array.isArray(preview.artifacts) && preview.artifacts.length > 0 &&
    preview.artifacts.length <= 16 && preview.artifacts.every(field => plain(field, 256)) &&
    JSON.stringify([...preview.artifacts].sort()) === JSON.stringify(value.plan.dependencies.map(row => row.digest).sort());
}
function outcomeText(value: TitleOutcome): string {
  if (value === null || typeof value !== "object") return "Check not performed";
  if (value.status === "fits") return "Title fits";
  // Host permits eight 160-character findings plus seven two-character separators.
  if (value.status === "remark" && typeof value.text === "string" &&
    /^[\p{L}\p{N} .,;():!?'-]{1,1294}$/u.test(value.text)) return value.text;
  if (value.status === "refused") return "Check unavailable";
  return "Check not performed";
}

/** Trusted TEST presentation helper, not a plugin DOM API or a separate application Host. */
export function attachTitlePanel(root: HTMLElement, ports: TitlePanelPorts) {
  let closed = false;
  let sequence = 0;
  let detach: (() => void) | undefined;
  let current: TitlePanelSnapshot | undefined;
  const clear = () => { detach?.(); detach = undefined; root.replaceChildren(); };
  const render = (snapshot: TitlePanelSnapshot, message = "") => {
    if (closed) return;
    clear();
    current = snapshot;
    if (!snapshot.visible) return;
    const section = document.createElement("section");
    section.dataset.titlePanel = "personal";
    section.dataset.snapshotRevision = snapshot.revision;
    const heading = document.createElement("h2"); heading.textContent = snapshot.label;
    const author = document.createElement("p"); author.dataset.titleAuthor = ""; author.textContent = snapshot.author;
    const access = document.createElement("p"); access.dataset.titleAccess = "";
    access.textContent = "One explicit click reads one title and returns a result only to your personal panel. At most 256 UTF-8 bytes, isolated execution, explicit click, initiating user only. Network, background work and shared changes are unavailable.";
    const scope = document.createElement("p"); scope.dataset.titleScope = "";
    scope.textContent = "Personal scope: " + snapshot.preview.user + " / " + snapshot.preview.workspace +
      ". Policy: " + snapshot.preview.policyRevision + ". Configuration: " + snapshot.preview.configurationRevision;
    const artifacts = document.createElement("ul"); artifacts.dataset.titleArtifacts = "";
    for (const digest of snapshot.preview.artifacts) { const item = document.createElement("li"); item.textContent = digest; artifacts.append(item); }
    const dependencies = document.createElement("ul"); dependencies.dataset.titleDependencies = "";
    for (const row of snapshot.plan.dependencies) { const item = document.createElement("li"); item.dataset.titleDependency = "";
      item.textContent = row.publisher + "/" + row.id + "@" + row.version + " (" + row.target + ") " + row.digest; dependencies.append(item); }
    const bindings = document.createElement("ul"); bindings.dataset.titleBindings = "";
    for (const row of snapshot.plan.bindings) { const item = document.createElement("li");
      item.textContent = row.consumer + ": " + row.contributionId + " to " + row.point + "@" + row.revision + " from " + row.provider.publisher + "/" + row.provider.id; bindings.append(item); }
    const omissions = document.createElement("ul"); omissions.dataset.titleOmissions = "";
    for (const row of snapshot.plan.omissions) { const item = document.createElement("li");
      item.textContent = row.owner + ": " + (row.kind === "point" ? row.contributionId : row.capability) + " omitted: " + row.reason; omissions.append(item); }
    const status = document.createElement("output"); status.dataset.titleStatus = ""; status.setAttribute("aria-live", "polite");
    const compatible = snapshot.commandRevision === 1;
    status.textContent = compatible ? message : "Check unavailable: incompatible command";
    const run = document.createElement("button"); run.type = "button"; run.dataset.titleAction = "run";
    run.textContent = "Check title"; run.disabled = !compatible || snapshot.needsConfirmation;
    const confirm = document.createElement("button"); confirm.type = "button"; confirm.dataset.titleAction = "confirm";
    confirm.textContent = "Confirm personal check"; confirm.disabled = !compatible; confirm.hidden = !snapshot.needsConfirmation;
    const update = document.createElement("button"); update.type = "button"; update.dataset.titleAction = "approve-update";
    update.textContent = "Confirm reviewed update"; update.hidden = snapshot.pendingUpdate === undefined; update.disabled = !compatible;
    const pendingDetails = document.createElement("div"); pendingDetails.dataset.titlePendingUpdate = "";
    if (snapshot.pendingUpdate !== undefined) {
      const target = document.createElement("p"); target.textContent = "Reviewed update plan: " + snapshot.pendingUpdate.preview.planId +
        ". Scope: " + snapshot.pendingUpdate.preview.user + "/" + snapshot.pendingUpdate.preview.workspace +
        ". Policy: " + snapshot.pendingUpdate.preview.policyRevision + ". Configuration: " + snapshot.pendingUpdate.preview.configurationRevision; pendingDetails.append(target);
      for (const row of snapshot.pendingUpdate.plan.bindings) { const text = document.createElement("p"); text.textContent = row.consumer + ": " + row.contributionId + " to " + row.point + "@" + row.revision + " from " + row.provider.publisher + "/" + row.provider.id; pendingDetails.append(text); }
      for (const row of snapshot.pendingUpdate.plan.omissions) { const text = document.createElement("p"); text.textContent = row.owner + ": " + (row.kind === "point" ? row.contributionId : row.capability) + " omitted: " + row.reason; pendingDetails.append(text); }
      for (const row of snapshot.pendingUpdate.plan.dependencies) { const text = document.createElement("p"); text.textContent = row.publisher + "/" + row.id + "@" + row.version + " " + row.digest; pendingDetails.append(text); }
      const additional = snapshot.pendingUpdate.additionalControl;
      if (additional !== undefined) { const text = document.createElement("p"); text.dataset.titleAdditionalControl = "";
        text.textContent = additional.description + " Example: " + additional.input + ". Previously: " + additional.before +
          ". Expected after update: " + additional.expectedAfter + "."; pendingDetails.append(text); }
      for (const row of snapshot.pendingUpdate.examples) { const text = document.createElement("p"); text.dataset.titleTrialCase = ""; text.textContent = row.input + ": " + row.outcome; pendingDetails.append(text); }
    }
    const perform = async (kind: "run" | "confirm" | "update") => {
      const operation = ++sequence;
      run.disabled = true; confirm.disabled = true; update.disabled = true;
      try {
        const result = kind === "run" ? { kind: "run" as const, value: await ports.invoke(snapshot.click) }
          : { kind, value: await ports.confirm(kind === "update" && snapshot.pendingUpdate !== undefined ? snapshot.pendingUpdate.preview : snapshot.preview) };
        const fresh = await ports.readSnapshot();
        if (closed || operation !== sequence) return;
        if (!validSnapshot(fresh)) { clear(); current = undefined; return; }
        const stillCurrent = fresh.visible && sameClick(snapshot.click, fresh.click) && fresh.commandRevision === 1;
        if (result.kind === "update") {
          render(fresh, result.value && fresh.visible && fresh.preview.planId === snapshot.pendingUpdate?.preview.planId ? "Personal check updated" : "Update unavailable");
          return;
        }
        render(fresh, result.kind === "run" && outcomeText(result.value) === "Check unavailable" ? "Check unavailable"
          : stillCurrent ? result.kind === "run" ? outcomeText(result.value)
            : result.value === true ? "Personal check confirmed" : "Confirmation unavailable" : "");
      } catch {
        if (!closed && operation === sequence && current === snapshot) render(snapshot, "Check not performed");
      }
    };
    const onRun = () => { if (!run.disabled && !closed) void perform("run"); };
    const onConfirm = () => { if (!confirm.disabled && !confirm.hidden && !closed) void perform("confirm"); };
    const onUpdate = () => { if (!update.disabled && !update.hidden && !closed) void perform("update"); };
    update.addEventListener("click", onUpdate);
    run.addEventListener("click", onRun); confirm.addEventListener("click", onConfirm);
    detach = () => { update.removeEventListener("click", onUpdate); run.removeEventListener("click", onRun); confirm.removeEventListener("click", onConfirm); };
    section.append(heading, author, access, scope, artifacts, dependencies, bindings, omissions, pendingDetails, run, confirm, update, status); root.append(section);
  };
  return Object.freeze({
    refresh: async () => {
      if (closed) return;
      const operation = ++sequence;
      try {
        const snapshot = await ports.readSnapshot();
        if (closed || operation !== sequence) return;
        if (!validSnapshot(snapshot)) { clear(); current = undefined; return; }
        render(snapshot);
      } catch { if (!closed && operation === sequence) { clear(); current = undefined; } }
    },
    close: () => { if (closed) return; closed = true; sequence++; clear(); current = undefined; },
  });
}
