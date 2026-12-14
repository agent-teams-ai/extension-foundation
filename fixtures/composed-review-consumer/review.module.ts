import { effectFor, implement, input } from "@get-modular/effect";
import type { AnyContract } from "@get-modular/assembly";
import { Effect } from "effect";
import type { ReviewPlugin } from "../../tests/fixtures/packaged-artifact/review-contract.js";
import { reviewArtifactBinding } from "../../tests/fixtures/packaged-artifact/review-contributions.js";
import type { CapturedReviewCandidate } from "./contracts.js";
import { reviewConfiguration } from "./candidate.js";
import { acquireReviewFile, ioError, readMarker, type ScopedReviewEnvironment } from "./native-resource.js";
import { BorrowedFile, OwnedFile, Review, ReviewRoots, borrowedDeclaration, providerDeclaration,
  reviewDeclaration, type ReviewMap, type RunReview } from "./review.declaration.js";
import { assertReviewWiring } from "./wiring.js";

const isReviewPlugin = (value: unknown): value is ReviewPlugin => value !== null && typeof value === "object" &&
  "review" in value && typeof value.review === "function" && "publishFinding" in value && typeof value.publishFinding === "function";
const borrowedInput = input<ReviewMap>()(borrowedDeclaration);

// Host compatibility policy for this admitted EF/artifact profile; Review is the sole GM descriptor.
// A coordinated provider/caller descriptor bump is not an automatic profile migration.
const supportedReviewCapability = Object.freeze({ id: "document/review-rule", revision: 2 } as const);

export async function prepareReviewGraph(candidate: CapturedReviewCandidate, environment: ScopedReviewEnvironment,
  capabilityProfile: Pick<AnyContract, "id" | "revision"> = Review) {
  if (capabilityProfile.id !== supportedReviewCapability.id || capabilityProfile.revision !== supportedReviewCapability.revision) {
    throw new Error("unsupported-review-capability-profile");
  }
  const settings = reviewConfiguration(candidate);
  const provider = implement<ReviewMap>()(providerDeclaration, () => Effect.gen(function* () {
    const native = yield* acquireReviewFile(candidate.description, environment);
    yield* Effect.tryPromise({ try: () => native.file.writeFile(candidate.description.generationId), catch: ioError });
    const afterAcquire = environment.afterAcquire;
    if (afterAcquire !== undefined) yield* Effect.promise(() => afterAcquire(native));
    const evaluated = yield* Effect.tryPromise({ try: () => candidate.artifact.evaluate({
      ...reviewArtifactBinding,
      authorize: facts => environment.mayEvaluate() && facts.digest === candidate.artifact.facts.digest,
      validate: (value): value is ReviewPlugin => {
        // The actual evaluated namespace reached this Host-owned boundary.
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
      yield* Effect.promise(() => environment.beforeInvoke(candidate.description.generationId));
      yield* readMarker(file, candidate.description.generationId);
      const finding = reviewTitle(command.title, settings);
      const published = command.publish === true && finding !== null &&
        publishFinding(finding, value => environment.receive(candidate.description, value));
      return { finding, published };
    });
    return { instance: run, capabilities: {} };
  }));
  const result = await effectFor<ReviewMap>().prepare({ profileId: "fixture/review", modules: [provider, review],
    roots: { review }, inputs: { sibling: borrowedInput } });
  if (result.status !== "prepared") throw new Error("review-composition-refused", { cause: result });
  assertReviewWiring(result.composition.plan);
  return result.prepared.layer(ReviewRoots, { inputs: { sibling: { [BorrowedFile.id]: environment.borrowed } } });
}
