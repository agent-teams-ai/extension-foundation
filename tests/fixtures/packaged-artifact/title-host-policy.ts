/** Private plain-data fingerprint accepted by the Host owner; actual LMU adapter checks structural compatibility. */
export interface TitleGeneration {
  readonly generationId: string;
  readonly closureId: string;
  readonly contract: { readonly id: string; readonly revision: string };
  readonly profile: string;
}

/** TEST inputs only. No title value, document reader, session or owner port crosses into a guest. */
export interface TitleContext {
  readonly user: string;
  readonly workspace: string;
  readonly document: string;
  readonly revision: string;
}
export interface TitleClick extends TitleContext {
  readonly planId: string;
  readonly installation: string;
  readonly generationId: string;
  readonly configurationRevision: string;
}
export interface TitleConsent {
  readonly planId: string;
  readonly user: string;
  readonly workspace: string;
  readonly installation: string;
  readonly artifacts: readonly string[];
  readonly policyRevision: string;
  readonly configurationRevision: string;
  readonly permission: "personal-title/button/self";
}
export interface TitleSelection extends TitleConsent {
  readonly candidate: TitleGeneration;
}
export type TitleOutcome = { readonly status: "fits" } | { readonly status: "remark"; readonly text: string }
  | { readonly status: "error"; readonly code: "execution-failed" | "invalid-output" | "cancelled" }
  | { readonly status: "refused"; readonly code: "stale-context" | "no-consent" | "inactive-generation" | "no-document-access" | "serving-unavailable" | "budget" };
export interface TitleHostPorts {
  /** Existing project owner; reads are synchronous snapshots. */
  readonly current: () => TitleContext;
  readonly selection: () => TitleSelection;
  readonly consent: () => TitleConsent | undefined;
  /** Existing owner epoch changes on access, actor, recipient or grant changes, including ABA. */
  readonly authorityRevision: () => string;
  readonly isActiveCandidate: (candidate: TitleGeneration) => boolean;
  readonly canRead: (context: TitleContext) => boolean;
  /** Explicit serving owner may close a failed generation. Cancellation/resource failures do not imply closure. */
  readonly canServe?: (candidate: TitleGeneration) => boolean;
  /** Existing TEST state owner records consent only after current actor and preview equality. */
  readonly confirm: (preview: TitleConsent) => boolean;
  readonly readTitle: (context: TitleContext) => string;
  /** Actual LMU-owned invocation of the admitted RUN/GM cohort; not a publisher JS import. */
  readonly invoke: (title: string, signal: AbortSignal) => Promise<readonly string[]>;
  /** Owner revalidates and performs the personal panel effect atomically. */
  readonly receive: (context: TitleContext, candidate: TitleGeneration, outcome: TitleOutcome) => boolean;
}
export interface TitlePlanProjection {
  readonly dependencies: readonly { readonly publisher: string; readonly id: string; readonly version: string; readonly target: string; readonly digest: string }[];
  readonly bindings: readonly { readonly consumer: string; readonly contributionId: string; readonly point: string; readonly revision: number;
    readonly provider: { readonly publisher: string; readonly id: string; readonly digest: string } }[];
  readonly omissions: readonly ({ readonly kind: "point"; readonly owner: string; readonly contributionId: string; readonly point: string; readonly reason: string }
    | { readonly kind: "optional"; readonly owner: string; readonly capability: string; readonly reason: string })[];
}
export interface TitleAdditionalControl {
  readonly input: "[BUG] (A) Empty title";
  readonly before: "fits";
  readonly expectedAfter: "remark";
  readonly description: string;
}
export type TitlePanelSnapshot = { readonly visible: false; readonly revision: string } | {
  readonly visible: true; readonly revision: string; readonly commandRevision: number;
  readonly author: string; readonly label: string; readonly click: TitleClick;
  readonly preview: TitleConsent; readonly needsConfirmation: boolean;
  readonly plan: TitlePlanProjection;
  readonly pendingUpdate?: { readonly preview: TitleConsent; readonly plan: TitlePlanProjection;
    readonly examples: readonly { readonly input: string; readonly outcome: "fits" | "remark" }[];
    readonly additionalControl?: TitleAdditionalControl };
};

const sameContext = (a: TitleContext, b: TitleContext) => a.user === b.user && a.workspace === b.workspace &&
  a.document === b.document && a.revision === b.revision;
const consentKey = (a: TitleConsent) => JSON.stringify([a.user, a.workspace, a.installation, a.artifacts,
  a.policyRevision, a.configurationRevision, a.planId, a.permission]);
const captureSelection = (s: TitleSelection): TitleSelection => Object.freeze({ ...s, artifacts: Object.freeze([...s.artifacts]),
  candidate: Object.freeze({ ...s.candidate, contract: Object.freeze({ ...s.candidate.contract }) }) });

/** Private personal-panel adapter. State/grants and LMU operation remain with their existing owners. */
export function createTitleHost(ports: TitleHostPorts, maxActive = 2) {
  if (!Number.isSafeInteger(maxActive) || maxActive < 1 || maxActive > 4) throw new Error("invalid-title-budget");
  let latest = 0;
  let active = 0;
  let stopped = false;
  const running = new Set<AbortController>();
  const check = (context: TitleContext, selection: TitleSelection): Extract<TitleOutcome, { status: "refused" }> | undefined => {
    if (stopped || !sameContext(context, ports.current())) return { status: "refused", code: "stale-context" };
    const current = ports.selection();
    if (!ports.isActiveCandidate(selection.candidate) || consentKey(current) !== consentKey(selection)) {
      return { status: "refused", code: "inactive-generation" };
    }
    if (selection.planId !== selection.candidate.closureId || selection.permission !== "personal-title/button/self") return { status: "refused", code: "no-consent" };
    const consent = ports.consent();
    if (selection.user !== context.user || selection.workspace !== context.workspace || consent === undefined ||
      consentKey(consent) !== consentKey(selection)) return { status: "refused", code: "no-consent" };
    if (!ports.canRead(context)) return { status: "refused", code: "no-document-access" };
    return undefined;
  };
  return Object.freeze({
    preview: (): TitleConsent => {
      const s = captureSelection(ports.selection());
      // Intentionally contains neither a title nor a document result.
      return Object.freeze({ planId: s.planId, user: s.user, workspace: s.workspace, installation: s.installation, artifacts: s.artifacts,
        policyRevision: s.policyRevision, configurationRevision: s.configurationRevision, permission: s.permission });
    },
    confirm: (preview: TitleConsent): boolean => {
      const current = ports.current();
      const selected = captureSelection(ports.selection());
      if (stopped || selected.planId !== selected.candidate.closureId || selected.permission !== "personal-title/button/self" || current.user !== preview.user ||
        current.workspace !== preview.workspace || consentKey(preview) !== consentKey(selected)) return false;
      return ports.confirm(Object.freeze({ ...preview, artifacts: Object.freeze([...preview.artifacts]) }));
    },
    button: (): TitleClick => {
      const context = ports.current();
      const selection = ports.selection();
      return Object.freeze({ ...context, planId: selection.planId, installation: selection.installation,
        generationId: selection.candidate.generationId, configurationRevision: selection.configurationRevision });
    },
    run: async (button: TitleClick): Promise<TitleOutcome> => {
      const context = Object.freeze({ ...button });
      const selection = captureSelection(ports.selection());
      if (button.planId !== selection.planId || button.installation !== selection.installation || button.generationId !== selection.candidate.generationId ||
        button.configurationRevision !== selection.configurationRevision) return { status: "refused", code: "stale-context" };
      const denied = check(context, selection);
      if (denied !== undefined) return denied;
      if (ports.canServe?.(selection.candidate) === false) return { status: "refused", code: "serving-unavailable" };
      if (active >= maxActive) return { status: "refused", code: "budget" };
      const authorityRevision = ports.authorityRevision();
      const sequence = ++latest;
      for (const controller of running) controller.abort();
      const controller = new AbortController();
      running.add(controller);
      active++;
      let outcome: TitleOutcome;
      try {
        // Recheck directly before the only read. No await separates authorization and read.
        const refusal = check(context, selection);
        if (refusal !== undefined) return refusal;
        if (authorityRevision !== ports.authorityRevision()) return { status: "refused", code: "stale-context" };
        const findings = await ports.invoke(ports.readTitle(context), controller.signal);
        if (!Array.isArray(findings) || findings.length > 8 || findings.some(text => typeof text !== "string" ||
          !/^[\p{L}\p{N} .,;():!?'-]{1,160}$/u.test(text))) outcome = { status: "error", code: "invalid-output" };
        else outcome = findings.length === 0 ? { status: "fits" } : { status: "remark", text: findings.join("; ") };
      } catch {
        outcome = { status: "error", code: controller.signal.aborted ? "cancelled" : "execution-failed" };
      } finally {
        active--;
        running.delete(controller);
      }
      const refusal = check(context, selection);
      if (refusal !== undefined) return refusal;
      if (authorityRevision !== ports.authorityRevision()) return { status: "refused", code: "stale-context" };
      if (sequence !== latest || controller.signal.aborted) return { status: "error", code: "cancelled" };
      if (!ports.receive(context, selection.candidate, outcome)) return { status: "refused", code: "stale-context" };
      return outcome;
    },
    cancel: () => { latest++; for (const controller of running) controller.abort(); },
    close: () => { stopped = true; latest++; for (const controller of running) controller.abort(); },
  });
}

/** Closed TEST projection decoder; this validates transport, never plans or grants an operation. */
export function readTitlePlanProjection(value: unknown): TitlePlanProjection {
  const record = (row: unknown): row is Record<string, unknown> => row !== null && typeof row === "object" && !Array.isArray(row);
  const id = (field: unknown): string => {
    if (typeof field !== "string" || !/^[A-Za-z0-9@_.:/ -]{1,256}$/u.test(field)) throw new Error("invalid-title-plan-text");
    return field;
  };
  const digest = (field: unknown): string => {
    const result = id(field);
    if (!/^sha256:[a-f0-9]{64}$/u.test(result)) throw new Error("invalid-title-plan-digest");
    return result;
  };
  if (!record(value) || !Array.isArray(value.dependencies) || value.dependencies.length < 1 || value.dependencies.length > 3 ||
    !Array.isArray(value.bindings) || value.bindings.length > 2 || !Array.isArray(value.omissions) || value.omissions.length > 16) throw new Error("invalid-title-plan");
  const dependencies = value.dependencies.map((row: unknown) => {
    if (!record(row)) throw new Error("invalid-title-plan-dependency");
    return Object.freeze({ publisher: id(row.publisher), id: id(row.id), version: id(row.version), target: id(row.target), digest: digest(row.digest) });
  });
  const bindings = value.bindings.map((row: unknown) => {
    if (!record(row) || !record(row.provider) || typeof row.revision !== "number" || !Number.isSafeInteger(row.revision) || row.revision < 1) throw new Error("invalid-title-plan-binding");
    const provider = Object.freeze({ publisher: id(row.provider.publisher), id: id(row.provider.id), digest: digest(row.provider.digest) });
    if (!dependencies.some(item => item.publisher === provider.publisher && item.id === provider.id && item.digest === provider.digest)) throw new Error("title-plan-provider-outside-set");
    return Object.freeze({ consumer: id(row.consumer), contributionId: id(row.contributionId), point: id(row.point), revision: row.revision, provider });
  });
  const omissions = value.omissions.map((row: unknown): TitlePlanProjection["omissions"][number] => {
    if (!record(row)) throw new Error("invalid-title-plan-omission");
    const reason = id(row.reason);
    if (row.kind === "point" && ["owner-absent", "point-absent", "binding-absent"].includes(reason)) return Object.freeze({ kind: "point", owner: id(row.owner), contributionId: id(row.contributionId), point: id(row.point), reason });
    if (row.kind === "optional" && ["absent", "incompatible", "denied"].includes(reason)) return Object.freeze({ kind: "optional", owner: id(row.owner), capability: id(row.capability), reason });
    throw new Error("unsupported-title-plan-omission");
  });
  return Object.freeze({ dependencies: Object.freeze(dependencies), bindings: Object.freeze(bindings), omissions: Object.freeze(omissions) });
}
