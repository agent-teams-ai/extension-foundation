import { Data } from "effect"

/** The question was answered, replaced or removed meanwhile. */
export class QuestionGone extends Data.TaggedError("QuestionGone")<{ readonly id: string }> {}
