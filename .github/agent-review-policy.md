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
- Before reporting a missing maintainer approval, follow the organization's [maintainer identity resolution](https://github.com/agent-teams-ai/.github/blob/main/GOVERNANCE.md#maintainer-identity-resolution). The owner confirmed on 2026-12-11 that the owner and `main-maintainer` are the same GitHub account, `777genius` (numeric user ID `13103045`). An authenticated agent acts under that account's delegated task authority; it is not another human reviewer.
- For an owner-authored PR whose delivery/merge the owner has directed, follow the existing [GitHub plugin merge route](https://github.com/agent-teams-ai/.github/blob/main/GOVERNANCE.md#github-plugin-merge-route). Verify the active authenticated login and numeric ID, the exact reviewed head/base and source commit identities, and the live target ruleset. Use only the owner exception already granted to that account. Do not demand an additional person merely because GitHub displays a generic missing-review state for the owner's own PR.
- That existing owner exception may satisfy only the approval restriction allowed by the live ruleset. Every applicable CI, security, documentation, package-admission, source-identity, E2E and release gate must actually pass for the current head, with no unresolved blocking findings. Independent technical review remains required wherever the project requires it. Pending, failed, missing or stale checks do not become passes through owner authority.
- Use the normal merge operation with the full reviewed `expected_head_sha` and allowed merge method. Keep branch protection, required checks, repository permissions and reviewer assignments unchanged. Never create or broaden an exception to finish a task, and never describe owner delivery as independent APPROVED.
- After merge, verify the actual merged PR, resulting commit and author/committer identity, then wait for and inspect the applicable resulting-main checks.
- If the authenticated account or existing ruleset does not allow that route, keep the PR unmerged, complete all independent work and report the exact missing permission or genuinely independent approval. Reviewer assignment still requires explicit owner instruction. An unavailable CLI alone is not a blocker when the authorized GitHub plugin route is available.
