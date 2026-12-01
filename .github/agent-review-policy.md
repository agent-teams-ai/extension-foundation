# Agent Review and Reviewer-Assignment Policy

This policy applies to every agent, automation, and contributor acting on this repository's pull requests.

## Reviewer assignment requires explicit owner instruction

- Do **not** request, assign, add, or substitute individual or team reviewers on a pull request unless the repository owner directly and explicitly asks for reviewer assignment in the current task.
- Do not infer permission from a request to “review”, “finish E2E”, “merge”, “get approval”, or “follow the usual process”. Those requests authorize the agent to review and improve the change itself; they do not authorize assigning another person or team.
- Do not assign reviewers merely because an approval would be convenient, because a reviewer was named in an older task, or because a workflow/branch-protection gate is pending.
- If an earlier agent or automation requested reviewers without authorization, remove those outstanding requests where permitted and continue with the self-review workflow below. Do not dismiss or alter reviews already submitted.

## Required self-review workflow

For every PR in scope, the agent must:

1. Read the complete current PR diff against its actual base and verify the exact head/base revisions before reviewing.
2. Review all changed production code, tests, workflows, manifests, generated artifacts and documentation. Check scope, correctness, security, compatibility, dependency integrity, error handling, concurrency, rollback/recovery behavior and test quality as applicable.
3. Record actionable findings by severity and location. Fix every in-scope finding rather than merely describing it; do not expand the scope to unrelated refactors.
4. Add or improve regression coverage for each corrected defect. Run focused tests first, then the required native, package, security, documentation and end-to-end gates for the exact resulting head.
5. Repeat the review → fix → test cycle until no actionable in-scope findings remain. Re-read the final diff after the last code change; previous review results do not automatically apply to a new head.
6. Keep the PR description and evidence current. Distinguish completed, failed, skipped, queued and running checks; never count a skip or a queued check as a pass.

## Approval and protected-merge boundaries

- An agent's self-review is not an independent human review and must never be represented as a GitHub APPROVED review.
- Never fabricate, impersonate, or submit a review on another person's behalf.
- Never bypass branch protection, required status checks, required approvals, repository permissions or normal merge rules.
- If a protected branch requires an independent approval that cannot be satisfied without an explicitly authorized reviewer assignment, keep the PR unmerged, finish all other independent work, and report the exact remaining gate to the owner. Do not assign someone silently or weaken the protection.
