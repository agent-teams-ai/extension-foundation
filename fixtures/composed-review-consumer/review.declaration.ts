import type { FileHandle } from "node:fs/promises";
import { declareModule, defineContract, type CapabilitiesOf } from "@get-modular/assembly";
import { required } from "@get-modular/core";
import { Context, type Effect } from "effect";
import type { ReviewPlugin } from "../../tests/fixtures/packaged-artifact/review-contract.js";
import type { ReviewCommand, ReviewResult } from "./contracts.js";

// These are TEST composition descriptors, not additions to the semantic contract package.
export const Review = defineContract<ReviewPlugin>()({ id: "document/review-rule", revision: 1 });
export const OwnedFile = defineContract<FileHandle>()({ id: "fixture/review-resource", revision: 1 });
export const BorrowedFile = defineContract<FileHandle>()({ id: "fixture/borrowed-resource", revision: 1 });
export interface ReviewMap extends CapabilitiesOf<typeof Review>, CapabilitiesOf<typeof OwnedFile>, CapabilitiesOf<typeof BorrowedFile> {}
export type RunReview = (command: ReviewCommand) => Effect.Effect<ReviewResult, Error>;
export class ReviewRoots extends Context.Service<ReviewRoots, { readonly review: RunReview }>()("fixture/ReviewRoots") {}

const owner = { authority: "fixture", path: ["review"] } as const;
export const providerDeclaration = declareModule({ moduleId: "fixture/review-provider", implementationId: "fixture/verified-review",
  owner, provides: [Review.provide(), OwnedFile.provide()], slots: [] });
export const reviewDeclaration = declareModule({ moduleId: "fixture/review-operation", implementationId: "fixture/review-operation",
  owner, provides: [], slots: [Review.slot("plugin", required()), OwnedFile.slot("file", required()),
    BorrowedFile.slot("borrowed", required())] });
export const borrowedDeclaration = declareModule({ moduleId: "fixture/borrowed-input", implementationId: "fixture/borrowed-input",
  owner, provides: [BorrowedFile.provide()], slots: [] });
