import { defineContract } from "@get-modular/assembly";
import type { ReviewPlugin } from "../../tests/fixtures/packaged-artifact/review-contract.js";

/** Narrow owner CMS profile. This exact semantic revision is not an EF payload or LMU facade revision. */
export const Review = defineContract<ReviewPlugin>()({ id: "document/review-rule", revision: 2 });
