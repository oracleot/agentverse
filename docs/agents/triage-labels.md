# Triage labels

Use this mapping whenever an engineering skill refers to a canonical triage role.

| Canonical role | GitHub label | Meaning |
| --- | --- | --- |
| `needs-triage` | `needs-triage` | Maintainer needs to evaluate the issue. |
| `needs-info` | `needs-info` | Waiting on the reporter for more information. |
| `ready-for-agent` | `ready-for-agent` | Fully specified for an agent to implement without missing human context. |
| `ready-for-human` | `ready-for-human` | Requires human implementation. |
| `wontfix` | `wontfix` | Will not be actioned. |

Apply these exact strings rather than inventing synonyms. Unrelated labels can
coexist with this vocabulary.

## GitHub verification

The mapping is approved. Remote label existence is unverified: the setup session
could not resolve `api.github.com`.

When connectivity is available, run
`gh label list --repo oracleot/agentverse --limit 100 --json name,description`
and ensure all five labels exist before using them. Preserve unrelated labels;
create only missing labels as part of completing the setup. Remove this pending
verification note after checking the remote labels successfully.
