import { matchPointContributions, type OwnerContract } from "@extension-foundation/core";

interface Heading { readonly text: string; readonly style: "plain" | "upper" }
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const contract: OwnerContract<Heading> = {
  id: "editor/heading", revision: 3,
  validate: (value): value is Heading => object(value) && Object.keys(value).length === 2 &&
    typeof value["text"] === "string" && (value["style"] === "plain" || value["style"] === "upper"),
};
const point = { id: "editor/headings", revision: 1, contracts: [{ ...contract, operation: "add" as const }] };
const contribution = {
  schemaVersion: 2, id: "document/heading", extensionPoint: { id: point.id, revision: 1 },
  contract: { id: contract.id, revision: 3 }, operation: "add", required: true,
  payload: { text: "early work", style: "upper" },
};

export function observe() {
  const optional = { schemaVersion: 2, id: "future/panel", extensionPoint: { id: "presentation/panels", revision: 1 },
    contract: { id: "presentation/panel", revision: 1 }, operation: "add",
    required: false, payload: { title: "Optional view" } };
  const matched = matchPointContributions([optional, contribution], [point]);
  if (!matched.ok) throw new Error(matched.reason);
  const rendered = matched.selected.map(({ payload }) =>
    `Title: ${payload.style === "upper" ? payload.text.toUpperCase() : payload.text}`);

  let evaluated = 0;
  const rejected = matchPointContributions([contribution, { ...optional, required: true }], [point]);
  if (rejected.ok) for (const _entry of rejected.selected) evaluated += 1;
  const malformed = matchPointContributions([{ ...contribution, required: false, payload: { text: 5, style: "upper" } }], [point]);
  const throwing: OwnerContract<Heading> = { ...contract, validate: (_payload): _payload is Heading => {
    throw new Error("trusted owner validator failed");
  } };
  const validatorFailure = matchPointContributions([contribution], [{ ...point, contracts: [{ ...throwing, operation: "add" }] }]);
  const retained = matched.selected[0];
  if (!retained) throw new Error("heading omitted");
  contribution.payload.text = "changed after matching";
  const mutationRefused = !Reflect.set(retained.payload, "text", "changed after validation");
  return {
    rendered,
    omitted: matched.omitted,
    requiredFailure: rejected.ok ? "unexpected-success" : rejected.reason,
    malformedFailure: malformed.ok ? "unexpected-success" : malformed.reason,
    validatorFailure: validatorFailure.ok ? "unexpected-success" : validatorFailure.reason,
    evaluatedOnRefusal: evaluated,
    retainedText: retained.payload.text,
    mutationRefused,
  };
}
