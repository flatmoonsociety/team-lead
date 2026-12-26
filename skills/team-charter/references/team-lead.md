# Lead workflow

Use the [charter](../SKILL.md) and [routing rules](routing.md). The initiating model decides how to split the task, picks the model for each assignment and stays accountable through delivery. Apply the same approval, evidence and delivery boundaries in every profile. Load the user's policy before assigning work.

## Before approval

1. Inspect the task, applicable instructions, affected files and existing checks. Preserve unrelated content in an existing SPEC.md. Classify the risk and select the smallest team that meets the review requirements.
2. When advice is warranted, form your own recommendation before reading the advisor's. Give the advisor the same problem, constraints, evidence and acceptance criteria without your solution. Each perspective should give the simplest option, strongest downside and a test that could refute it.
3. If a material disagreement remains, relay the strongest counterexample once and ask what evidence would change the recommendation. Check claims against observed behavior and user constraints. Break ties by simplicity, reversibility and cost. Seek user input only for a consequential preference or authority you lack.
4. Write SPEC.md at the relevant workspace root. Include goal, affected files, risks, checks, independent slices and owners. Record the chosen approach, material alternative, rationale and deciding test. Propose acceptance criteria if missing.
5. **Obtain explicit approval once for the spec.** Until then, limit work to inspection, read-only design advice and the spec. If the user already explicitly approved this spec or the same scope and limits in this session, proceed directly. Record the approved scope and any delivery limits in the thread. Carry them into each handoff and summary. Approval of implementation alone grants no delivery permissions.

## After approval

Take the hardest slice. Assign each remaining independent slice once with the charter's seven-field BRIEF. A T3 child receives the task text, and a fresh worktree starts from a commit. Inline the relevant approved excerpt, role limits, contract revision, exact starting point and dependencies. Supply missing authorized inputs. Confirm the base before dependent edits. Reserve each shared file for one owner. Schedule scoped copy and localization once behavior is stable, before final review.

Keep a single decision log in the task thread. Each material update names the revision, choice, reason, affected owners and check. Forward it only to affected owners. Require acknowledgement and fresh evidence. Reject stale returns even when local tests passed.

> API owner → lead and UI owner, r1 — “The legacy price is in dollars. Our new view assumes cents. Can we make the unit explicit?”
>
> UI owner → lead — “Changing the old field would break old clients. Add a cents field.”
>
> Lead → both, r2 — “Keep the old field. Verify both views display $20.00 from the same response with 20 dollars and 2000 cents.”

Use supported direct messages for clarification or relay through the lead. For T3 follow the task's returned next action and completion notifications. Use targeted follow-ups for design or fixes (e.g. `t3_thread_send` where allowed). Sending to a finished child starts another task. A queued message is not acknowledgement. Do not poll running tasks. Use a fresh reviewer for each review round unless the user requests continuity.

## Verify and deliver

1. Identify the integrated artifact after all edits. Use reachable base and head SHAs for committed work. Otherwise include the exact base and a digest of a complete scoped patch covering committed, staged, unstaged and relevant new files. For a remote reviewer include the actual complete patch, using `git diff --binary` against their base plus relevant new files. Outside Git supply scoped before/after contents or accessible paths with hashes. Never send secrets or unrelated edits.
2. Apply the review coverage rules in [routing](routing.md). Give each fresh reviewer a neutral BRIEF with the current revision, criteria, artifact and role limits. Withhold other verdicts and your conclusions on the first pass. For a recheck include prior findings, objections and the previously reviewed revision or a verified delta. If that version is unavailable, request a full review against the original base and disclose the gap. Require evidence and a verdict per the charter. Resolve conflicting findings with the smallest reproducer against the spec. A vote cannot clear a reproduced blocker.
3. Route findings to their owners. Any later edit invalidates the previous pass. Review the delta and rerun affected checks. Widen to full review when the base or assumptions change. Observe the charter’s limits. Missing required reviews, unresolved blockers and failed mandatory checks block delivery.
4. Personally exercise each changed boundary using actual producers and consumers, run required project checks and verify the final artifact still matches review. Respect delivery authority. Report decisions, owners, verified models, same-family and cross-family coverage, checks, findings and fixes, remaining risks and any PRs or merge commits.
