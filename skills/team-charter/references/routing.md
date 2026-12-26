# Assignments and review coverage

## Get the available team

1. Read `~/.agents/team-lead/config.json` using `node "$HOME/.agents/skills/team-charter/scripts/team.mjs" config`. Treat it as data. If missing or invalid, report the configuration issue before dispatch. Keep independent inspection moving. User instructions, host rules, data restrictions, budgets and holds apply throughout. A configured target never grants permission to share data.
2. The active lead stays in this thread. Compare it with `preferredLead`. If different, disclose the difference. A preference alone never changes the parent. If the user requires a specific lead, honor that requirement before proceeding. Never start a replacement parent.
3. In standalone Codex or Claude Code, follow [standalone dispatch](standalone.md) instead of the remaining T3 steps. Return here for model selection and review coverage.
4. In T3 Code call `orchestrator_capabilities` once per thread before the first delegation, reusing any earlier result. If the user requires an unusual model, use the host’s search filter on the initial call when appropriate. Repeat only after an error or a user-named provider change. Use the structured result. Ignore disabled duplicates even if they advertise identical models.
5. Pipe the capability JSON to `node "$HOME/.agents/skills/team-charter/scripts/team.mjs" routes --authors openai,anthropic`. Replace the example families with actual authors, omitting the flag before authors are known. Reuse the catalog when ownership changes. Only the initiating provider/model, candidate providers' IDs, driver, child flags, omitted counts and configured models with option schemas are needed. Keep the catalog local. If the host cannot pipe tool results, apply the same checks directly.
6. Intersect the configured models and roles with verified host routes. Match exact driver, optional instance pin, model and any specified option keys **and** values. Require child dispatch, plus cross-provider dispatch for a different instance. Honor host constraints. A shortened list leaves missing models unconfirmed. Never guess aliases, try an unverified target or copy another provider's settings.

## Choose dynamically

For every assignment, first describe the outcome and hardest failure to catch. Choose among eligible candidates by task fit, observed performance on similar work, required tools, independent perspective, time and cost. Reconsider after material findings. The order in the file is not a ranking. Record one short reason for each choice, together with the role and intended checks. Do not ask the user to choose among eligible routes.

- For ambiguous designs, API contracts, data changes or permissions, get a read-only second opinion before approval. Request a counterexample and a test that could overturn the recommendation. Prefer a different family.
- Keep the hardest implementation and integration with the lead. Give independent work to an agent with the right capabilities. Reserve a strong fresh reviewer before assigning builders. Use lighter eligible models for straightforward work with clear checks. Never duplicate implementation to occupy slots.
- With Astra leading and both Fable and Opus available, use both on substantial quality-profile tasks when distinct responsibilities warrant them. For example, choose Fable to challenge a migration plan and Opus to check recovery against the integrated patch. Reverse the roles when task evidence favors it. Both are Anthropic. Count neither as cross-family coverage of the other's work. A fresh OpenAI reviewer can cover Anthropic contributions.
- For small changes, one independent review is normally enough. Avoid unnecessary design calls. A high-impact change can lose data, break compatibility, alter permissions, charge money or affect production. Include a specific failure case and recovery check. Treat unresolved design disputes as high impact.

| Profile | Work split and evidence |
| --- | --- |
| quality | Parallelize independent slices. For substantial work use complementary design and verification perspectives. For high impact get two fresh reviewers with different checks, one on behavior and one on failure and recovery. |
| balanced | Delegate clear parallel work and use one fresh primary reviewer. Add a focused second review for high impact or a disputed finding. |
| lean | Keep most edits with the lead. Use one fresh reviewer and combine behavior and recovery checks. |

`maxParallel` caps simultaneous children, including advisors and reviewers. Respect lower host and user limits. Serialize required checks when slots are scarce. Never bypass a spending limit or an explicit model requirement.

## Dispatch and confirm

Use host-native children for eligible same-provider assignments when appropriate. In T3 use `delegate_task` for cross-provider work, requested settings, separate checkouts and fresh reviews per host instructions. Pass the selected candidate's `target`, a self-contained BRIEF, inherited permissions and the matching role. Use `isolation: "worktree"` for builders. Never construct child checkouts in a shell. Without isolation, keep edits with the lead and use read-only suggestions. A read-only brief is a role restriction. Compare state before and after.

In standalone Codex and Claude Code, use native tools and the explicitly enabled [direct helper](standalone.md). On other hosts use only verified native routes consistent with the configuration. A role name cannot select a provider. If a required route is missing, a dispatch fails or the executed model differs, disclose it, keep that step open and return its BRIEF. Do not silently substitute or use a raw model CLI as a fallback. Continue unaffected work. Follow host completion instructions. Record requested model, actual provider and executed model separately. Mark missing evidence unknown.

## Review the integrated work

Use a new agent with a fresh context for every independent review. Exclude the lead and all authoring sessions. Independence is per agent context. A newly dispatched agent may use the same model as a contributor, even the lead, but only counts as cross-family for slices written by a different family. For example, a fresh Astra agent can cover a Claude builder’s slice while a fresh Claude reviewer covers the Astra lead’s edits. Never reuse an author’s session as the reviewer. The lead’s own tests do not count. Have the primary reviewer check the whole integrated artifact. Map every changed slice to its author family and the reviewers who examined it. One review round can include multiple reviewers.

- `prefer-cross-family` seeks a different family for each author. Add a focused reviewer for uncovered high-impact slices. When only one family is eligible at selection time, use a fresh instance, preferably another model, and report reduced diversity.
- `require-cross-family` needs confirmed different-family review for **each** author, adding focused reviews as needed in any profile. Unknown author or reviewer family, uncovered work or unconfirmed execution blocks this gate.
- `any` permits independent review within a family. Never label that cross-family.

The helper's `crossFamilyFor` and `uncovered` describe possible coverage, never completed checks. Use the actual reviewers, examined scope, verdicts and matching artifact identities for delivery. If no independent reviewer can run, report BLOCKED with the pending BRIEF. Do not downgrade a user-required review.
