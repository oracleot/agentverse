# Domain docs

AgentVerse uses a single shared domain context across its frontend, backend,
shared contracts and workflows.

## Before exploring

- Read root `CONTEXT.md`, when it exists, for the domain vocabulary.
- Read relevant architectural decision records in `docs/adr/`.
- If a future root `CONTEXT-MAP.md` exists, follow it to the contexts relevant
  to the task and read any relevant context-scoped ADRs.

If these documents do not exist, proceed silently. Do not flag their absence or
create placeholder documents. The domain-modeling skill creates them as terms
and architectural decisions are resolved.

## Intended layout

- `/CONTEXT.md`: the shared domain vocabulary.
- `/docs/adr/`: architectural decision records.

For the agreed Learn rework, also read `docs/learning-rework.md`; consult
`docs/tracker.md` for implementation status. These remain product-direction and
tracking documents rather than replacements for the glossary and ADRs.

## Vocabulary and decisions

Use terms as defined in `CONTEXT.md` in issues, implementation proposals,
hypotheses and test names. Avoid synonyms that the glossary explicitly excludes.
If a necessary concept is missing, check existing usage before identifying a gap
for domain-modeling work.

If a proposal contradicts an existing ADR, name the conflict and explain why the
decision should be revisited rather than silently overriding it.
