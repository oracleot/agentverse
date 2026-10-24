# Issue tracker: GitHub

Issues and PRDs for this repo live as GitHub issues in `oracleot/agentverse`.
Use the `gh` CLI for issue-tracker operations. Run commands from this checkout;
use `--repo oracleot/agentverse` when running elsewhere.

## Conventions

- Create an issue: `gh issue create --title "..." --body-file /absolute/path/to/body.md`.
- Read an issue: `gh issue view <number> --comments`; fetch labels with
  `gh issue view <number> --json number,title,body,labels,comments` when needed.
- List issues: `gh issue list --state open --limit 100 --json number,title,body,labels,comments`,
  with the appropriate state and label filters. Increase the limit or paginate
  when the task needs more results; do not assume the first page is exhaustive.
- Comment: `gh issue comment <number> --body-file /absolute/path/to/comment.md`.
- Apply/remove labels: `gh issue edit <number> --add-label "..."` or
  `gh issue edit <number> --remove-label "..."`.
- Close: `gh issue close <number>`; add a comment when the authorized workflow
  requires an explanation.

For multiline bodies and comments, write the exact Markdown to a temporary file
and use `--body-file`. Preserve real newlines. Check for an existing matching
issue before creating a new one.

## Pull requests as a triage surface

**PRs as a request surface: no.**

Do not pull external PRs into the feature-request triage queue. This setting does
not change explicitly requested PR reviews or implementation work.

Issues and PRs share a number space. When a reference is ambiguous, resolve its
type with `gh pr view <number>` and, if appropriate, `gh issue view <number>`;
do not interpret a network or authentication error as proof of the resource type.

## Skill handoffs

- "Publish to the issue tracker" means create a GitHub issue.
- "Fetch the relevant ticket" means `gh issue view <number> --comments`.
- Local design briefs and decision maps remain supporting documents; link them
  from the relevant issue when applicable.

If GitHub cannot be reached, report the failure and preserve the local draft.
Do not silently switch trackers or claim publication succeeded.
