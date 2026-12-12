// The external qualification rewrites only this facade to the editable project's own source.
export { captureProjectBasis, selectProjectReview } from "../../../fixtures/composed-review-consumer/project-selection.js";
export { createProjectReviewOwner } from "../../../fixtures/composed-review-consumer/project-authority.js";
export { createProjectReviewHost, type ProjectReviewRuntime } from "../../../fixtures/composed-review-consumer/project-host.js";
export { createProjectReviewPorts, type ProjectReviewEnvironment } from "../../../fixtures/composed-review-consumer/project-preparation.js";
export type { ProjectArtifactBinding, ProjectConfiguration, ProjectInstallation, ProjectPlanningInput,
  ProjectSelection } from "../../../fixtures/composed-review-consumer/project-contracts.js";
export { invocationBarriers } from "./project-controls.js";
export { createNativeReviewBudget, type NativeReviewRecord } from "../../../fixtures/composed-review-consumer/native-resource.js";
