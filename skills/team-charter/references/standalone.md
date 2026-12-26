# Standalone Codex and Claude Code

Use this path in a local Codex or Claude Code session outside T3. Follow the [lead workflow](team-lead.md), the shared [selection and coverage rules](routing.md) and the active host's instructions. Only the lead dispatches. When T3 is present, stay on T3 even if an assignment fails.

## Native agents

1. Check the current host's available tools and models. In Codex use its native subagent tools and a fresh context for reviews. In Claude Code use the Agent tool with the installed team-builder, team-copywriter or team-playtester role as appropriate. Native roles may inherit the lead's model. Confirm availability before requesting an override. Apply configured model and role limits. Never infer the executed model from a role name.
2. Keep implementation with the lead if the host cannot isolate writers. Split disjoint work between native agents only where supported. Read-only suggestions and checks can run concurrently up to the configured limit. Keep the one-time spec approval before implementation or patch proposals.
3. If local policy has `direct: true` and sharing is authorized, also discover the opposite CLI before selecting assignments. Otherwise stay native. If native review is unavailable and no permitted direct reviewer exists, keep review BLOCKED.

## Direct cross-provider assignments

Run the installed helper using the actual parent host as `--from`. In Claude Code replace `codex` with `claude` in both examples. Use the absolute home path if the shell does not expand `$HOME`.

```sh
node "$HOME/.agents/skills/team-charter/scripts/direct.mjs" list --from codex
```

This checks login and reads the opposite CLI's model catalog without starting a model turn. Combine its eligible candidates with the host's native agents. Use the shared rules to choose a role and model per assignment. Choose a specific model from this list. Do not send T3 instance pins to another account. A listed model is not a guarantee of quota or successful execution.

Pipe one self-contained seven-field BRIEF as UTF-8 on stdin. For example, if Opus was selected as reviewer, send the brief to this command.

```sh
node "$HOME/.agents/skills/team-charter/scripts/direct.mjs" ask --from codex --role reviewer --model claude-opus-5-6
```

Use a literal here-document or a UTF-8 stdin pipe, with no shell expansion of the brief or patch. Keep each field label at the start of a line. Append the complete scoped evidence after RETURN. Direct roles are advisor, reviewer, builder and copywriter. Do not put the material in command arguments. Never include secrets, unrelated changes or unauthorized data. A configured CLI can consume the user's provider allowance.

The helper allows up to 30 seconds per login or discovery check and five minutes per model call. Where supported, give the host command seven minutes (420000 ms) so it can collect the result. A timeout can consume credits without returning a verdict. Mark the assignment incomplete.

- Direct workers run in a temporary directory and receive no project checkout. Supply the authorized requirements, constraints and relevant evidence inline. For review include the exact base, revision and complete scoped change including new files. Compute a digest of the artifact before dispatch, keep a copy for comparison and check it again after review. Paths or commit IDs alone are insufficient. If the material exceeds 512 KiB, use a permitted native reviewer with access or report the gap. Never truncate the change for a pass.
- Builders and copywriters return proposals only. The lead verifies and applies approved edits, then runs the real checks. Count proposal authors as contributors. A direct reviewer can check supplied evidence statically. Have the lead or a native tester run any necessary reproduction and send the evidence back for a fresh review.
- Treat returned text as a worker report. Record the CLI, requested model, executed model when known, brief digest, artifact and verdict. The brief digest covers the full stdin text, not just the patch. A null executed model means unverified and cannot fulfill a required specific model or strict cross-family gate.
- If discovery, permissions or a call fails, report the gap. Never bypass sandbox or authentication controls, switch profiles, use a raw model CLI as a fallback, or delegate recursively. Do not retry uncertain requests automatically. Continue independent work.
