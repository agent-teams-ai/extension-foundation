import type { FileHandle } from "node:fs/promises";
import { declareModule, defineContract, type CapabilitiesOf } from "@get-modular/assembly";
import { required } from "@get-modular/core";
import { effectFor, implement, input } from "@get-modular/effect";
import { Context, Effect } from "effect";
import { projectReviewArtifactBinding, projectReviewCapability, projectReviewCompositionProfile, type ProjectSelection } from "./project-contracts.js";
import { projectReviewConfiguration } from "./project-metadata.js";
import type { ReviewPlugin } from "./project-review-contract.js";
import { acquireReviewFile, ioError, readMarker, type ScopedReviewEnvironment } from "./native-resource.js";
import type { ReviewInvocation, ReviewInvocationResult } from "./review-custody.js";

const Review = defineContract<ReviewPlugin>()(projectReviewCapability);
const OwnedFile = defineContract<FileHandle>()({ id: "project/review-resource", revision: 1 });
const BorrowedFile = defineContract<FileHandle>()({ id: "project/borrowed-resource", revision: 1 });
interface ReviewMap extends CapabilitiesOf<typeof Review>, CapabilitiesOf<typeof OwnedFile>, CapabilitiesOf<typeof BorrowedFile> {}
type RunReview = (command: ReviewInvocation) => Effect.Effect<ReviewInvocationResult, Error>;
export class ProjectReviewRoots extends Context.Service<ProjectReviewRoots, { readonly review: RunReview }>()("project/ReviewRoots") {}
const owner = { authority: "project", path: ["review"] } as const;
const providerDeclaration = declareModule({ moduleId: "project/review-provider", implementationId: "project/verified-review",
  owner, provides: [Review.provide(), OwnedFile.provide()], slots: [] });
const reviewDeclaration = declareModule({ moduleId: "project/review-operation", implementationId: "project/review-operation",
  owner, provides: [], slots: [Review.slot("plugin", required()), OwnedFile.slot("file", required()), BorrowedFile.slot("borrowed", required())] });
const borrowedDeclaration = declareModule({ moduleId: "project/borrowed-input", implementationId: "project/borrowed-input",
  owner, provides: [BorrowedFile.provide()], slots: [] });
const borrowedInput = input<ReviewMap>()(borrowedDeclaration);
const isReviewPlugin = (value: unknown): value is ReviewPlugin => value !== null && typeof value === "object" &&
  "review" in value && typeof value.review === "function" && "publishFinding" in value && typeof value.publishFinding === "function";

/** Literal project-owned declarations consume the exact selected provider; artifact requires never create GM slots. */
export async function prepareProjectReviewGraph(selection: ProjectSelection, environment: ScopedReviewEnvironment) {
  const candidate = selection.candidate;
  const settings = projectReviewConfiguration(candidate);
  const beforeInvoke = environment.beforeInvoke;
  const mayEvaluate = environment.mayEvaluate;
  const receive = environment.receive;
  const provider = implement<ReviewMap>()(providerDeclaration, () => Effect.gen(function* () {
    const native = yield* acquireReviewFile(candidate.description, environment);
    yield* Effect.tryPromise({ try: () => native.file.writeFile(candidate.description.generationId), catch: ioError });
    const afterAcquire = environment.afterAcquire;
    if (afterAcquire !== undefined) yield* Effect.promise(() => afterAcquire(native));
    const evaluated = yield* Effect.tryPromise({ try: () => candidate.artifact.evaluate({
      ...projectReviewArtifactBinding,
      authorize: facts => mayEvaluate() && facts.digest === candidate.artifact.facts.digest,
      validate: (value): value is ReviewPlugin => {
        environment.observations.evaluations++;
        return isReviewPlugin(value);
      },
    }), catch: ioError });
    return { instance: evaluated.value, capabilities: { [Review.id]: evaluated.value, [OwnedFile.id]: native.file } };
  }));
  const review = implement<ReviewMap>()(reviewDeclaration, ({ plugin, file, borrowed }) => Effect.sync(() => {
    const reviewTitle = plugin.review;
    const publishFinding = plugin.publishFinding;
    const run: RunReview = command => Effect.gen(function* () {
      yield* readMarker(file, candidate.description.generationId);
      yield* Effect.tryPromise({ try: () => borrowed.stat(), catch: ioError });
      yield* Effect.promise(() => beforeInvoke(candidate.description.generationId));
      yield* readMarker(file, candidate.description.generationId);
      const finding = reviewTitle(command.title, settings);
      const published = command.publish === true && finding !== null &&
        publishFinding(finding, value => receive(candidate.description, value));
      return { finding, published };
    });
    return { instance: run, capabilities: {} };
  }));
  const result = await effectFor<ReviewMap>().prepare({ profileId: projectReviewCompositionProfile,
    modules: [provider, review], roots: { review }, inputs: { sibling: borrowedInput } });
  if (result.status !== "prepared") throw new Error("project-review-composition-refused", { cause: result });
  return result.prepared.layer(ProjectReviewRoots, { inputs: { sibling: { [BorrowedFile.id]: environment.borrowed } } });
}
