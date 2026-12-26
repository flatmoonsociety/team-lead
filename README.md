# Team Lead

[![Tests](https://github.com/flatmoonsociety/team-lead/actions/workflows/test.yml/badge.svg)](https://github.com/flatmoonsociety/team-lead/actions/workflows/test.yml) · [MIT](LICENSE) · Node.js 22+ · No npm dependencies

Give one coding agent responsibility for a change from spec to verification. The lead chooses a team from your available models, splits independent work, and asks fresh reviewers to test the integrated result. You approve the spec once and keep control of delivery.

Run Team Lead in **Codex**, **Claude Code** or **T3 Code**. Start the conversation with your preferred lead. It stays in charge throughout the task. The default configuration prefers GPT-6.3 Astra and includes Claude Fable 5.2, Opus 5.6, GPT-6.2 Sol and Claude Sonnet 5.6. You can change every model.

## Install

You need Git, Node.js 22 or newer, and a host with the providers you want to use already connected. Run these commands in PowerShell, Bash or a similar shell.

```sh
git clone https://github.com/flatmoonsociety/team-lead.git
cd team-lead
node setup.mjs install
node setup.mjs doctor
```

The default install adds the Codex skills and shared charter for your user account. To start the workflow from either standalone client, install both adapters from the clone. Append `,gemini` to the target list for the optional Gemini adapter.

```sh
node setup.mjs install --targets codex,claude
```

Restart your agent session to discover the skills. The Claude adapter also includes three native agent roles. Standalone sessions use their own host's agents by default. In T3, the default Codex install can already delegate to a connected Claude provider.

### Optional cross-provider work without T3

Install both CLIs and sign in to each. The lead needs permission to run Node.js and the other CLI, with network access to its provider. Enable direct mode to let Codex request help from Claude Code or vice versa. These requests share the supplied material with the other provider and can consume credits.

```sh
node setup.mjs configure --direct on
```

Check either direction without sending a model prompt. Each command checks the opposite CLI's login and lists eligible models.

```sh
node "$HOME/.agents/skills/team-charter/scripts/direct.mjs" list --from codex
node "$HOME/.agents/skills/team-charter/scripts/direct.mjs" list --from claude
```

Direct requests use the CLI environment by default. To select a named sign-in directory, use `node setup.mjs configure --claude-profile claude_work` or `node setup.mjs configure --codex-profile codex-work`. Pass `default` as the profile name to clear that override. Installing skills into a named profile is a separate step.

The workflow reserves direct requests for the lead. Each runs in a fresh session in a temporary directory. The lead sends a self-contained brief and only the authorized material needed for that assignment. Direct workers review supplied changes or propose code and copy. The lead or an isolated native agent applies changes and runs project checks.

[Claude Code](https://code.claude.com/docs/en/cli-reference) runs with `--restricted`. [Codex](https://developers.openai.com/codex/noninteractive) runs in ephemeral read-only mode with its shell disabled and user configuration excluded. Direct workers have no project checkout, write access or publishing role.

Use `node setup.mjs configure --direct off` to return to native agents only. T3 always uses its own delegation tools and never falls back to direct mode.

## Try it

In Codex or a T3 conversation led by Codex, try this prompt.

```text
$team-lead Add CSV export to the orders screen.
Respect active filters, preserve Unicode and test empty exports.
Keep changes local. Show me the spec and proposed team first.
```

In Claude Code, replace `$team-lead` with `/team-lead`. To draft a handoff without dispatching anyone, use `$brief` or `/brief`.

1. **Plan.** The lead inspects the project and live capabilities, seeks read-only advice when useful and writes `SPEC.md`. It waits for your approval before implementation.
2. **Build.** The lead owns the hardest part and the integration. Independent builders use separate host-managed worktrees where available. Without isolation the lead keeps the edits. Shared decisions and changed assumptions go back to the affected owners.
3. **Review.** Fresh reviewers get the criteria and a pinned revision or complete change. They check behavior and failure cases, reproduce defects and return PASS, FAIL or BLOCKED. After fixes, the lead requests a fresh check of the updated artifact.
4. **Verify.** The lead runs the project's checks and reports model execution, coverage, fixes and remaining uncertainty. Approval of the spec alone never authorizes a push, merge or deployment.

For example, on a risky data migration Astra might ask Fable to challenge the plan, keep the migration itself and ask Opus to test rollback. A second reviewer can check behavior independently. If Claude also wrote part of the change, a fresh OpenAI reviewer can examine that part. Fable and Opus are different models in the same family. A fresh agent using Astra can review Claude’s work even if the lead uses Astra. The authors themselves cannot approve any part of the change. For a small fix the lead can do the edit and use one reviewer.

## Configure your team

From the clone, choose a profile, concurrency limit and review policy. These settings apply to future skill runs.

```sh
node setup.mjs configure --profile quality --max-parallel 3 --review prefer-cross-family
node setup.mjs doctor
```

| Profile | How the lead spends agent time |
| --- | --- |
| `quality` (default) | Split independent work. Request two complementary fresh reviews for high-impact changes. |
| `balanced` | Use a primary reviewer and add a focused review for high impact or a disputed finding. |
| `lean` | Keep most edits with the lead and combine checks in a single independent review. |

- Set `--max-parallel 1` to serialize assignments. This limits simultaneous children. Provider charges and quota limits still apply.
- Set `--review require-cross-family` to block delivery unless each author's work was checked by a different model family. The default `prefer-cross-family` reports gaps. `any` permits a fresh reviewer from the same family.
- Set `--lead MODEL_ID` to change the preferred lead. Select that model in the host when starting the thread.

Edit **`~/.agents/team-lead/config.json`** to add or remove eligible models. On Windows, `~` means your user profile. Start with the [defaults](skills/team-charter/defaults.json). For example, you can restrict a model to two roles and request a supported effort level by replacing its entry in `models`.

```json
{
  "driverKind": "claudeAgent",
  "model": "claude-opus-5-6",
  "family": "anthropic",
  "roles": ["advisor", "reviewer"],
  "options": { "effort": "high" }
}
```

Use the exact driver and model IDs from your host. Keep the same `family` for models from the same family even across providers. Omit `roles` to allow advisor, builder, reviewer and copywriter. Omit `options` to use provider defaults. Optionally pin `providerInstanceId` if you have multiple accounts. Keep credentials out of this file.

### What runs automatically

The skill instructs the lead to inspect the active host's capabilities, filter the pool and pick a model for **each assignment**. The [local helper](skills/team-charter/scripts/team.mjs) validates configuration and filters disabled instances, unsupported options and unavailable routes. The lead uses task risk, available tools, independent coverage and cost to choose among the candidates. See [routing and review rules](skills/team-charter/references/routing.md).

If a required route is unavailable, the lead reports the gap and supplies a handoff. Independent review requires a fresh reviewer. Under `require-cross-family`, the reviewer’s model family must also be verified. For example, `codex exec` JSON may omit the executed model. When that happens, the review can inform the lead but cannot satisfy this strict check.

**Privacy and cost.** Review your provider settings and model pool before using private code. Delegated agents may receive code and use your accounts' credits. Role instructions guide behavior. Use host permissions and isolation to enforce access restrictions.

## Updates and removal

```sh
git pull --ff-only
node setup.mjs install
node setup.mjs doctor
```

- `install` updates previously installed targets and keeps your policy. Preview changes with `--dry-run`. To try a separate installation use `--home PATH` consistently on setup commands.
- If a pre-existing skill differs, installation stops before changing files. Inspect the paths first. `node setup.mjs install --replace` saves original file contents in the local `~/.agents/team-lead/install.json` and takes over those paths. Keep that record private.
- `doctor` checks local configuration and installed files. Live provider availability is checked during a task. Rerun `install` to repair missing files. If an interrupted first replacement left the exact original in place, repeat `install --replace`. If a managed file has local edits, save your changes separately and restore its installed version before updating or removing it.
- `node setup.mjs uninstall` removes managed files across all installed targets and restores pre-existing contents. Your configuration and unrelated files stay in place.

The installer uses the standard home locations `~/.codex/skills`, `~/.claude/skills`, `~/.claude/agents`, `~/.gemini/config/skills` and `~/.agents/skills/team-charter`. It leaves global instruction files and provider credentials alone.

For another home profile such as `~/.claude_work` or `~/.codex-local`, use `node setup.mjs install --targets claude_work,codex-local`. Named targets accept a lowercase `claude` or `codex` prefix, a hyphen or underscore, and a suffix of lowercase letters, digits, hyphens and underscores beginning with a letter or digit. The installer does not infer custom directories from environment variables or support arbitrary paths outside the home. All profiles share one policy.

## Development

Run `node --test` from the checkout. The tests use temporary homes and synthetic catalogs. They require no API keys. The [shared charter](skills/team-charter/SKILL.md) defines the handoff and [lead workflow](skills/team-charter/references/team-lead.md). Keep routing changes there so every adapter gets the same behavior.
