"""Stable, bounded, safe error feedback for ``agentverse.learning-report/1``.

Every message is a static string chosen by code. No message, path or code ever
contains a value copied from the submitted input (not even an unknown field name):
``path`` is a JSON pointer built only from schema member names and array indexes.
Codes are part of the cross-language contract (mirrored from the TypeScript
``errors.ts`` and the conformance vectors' ``errorCodes``); add new ones, never
repurpose.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional, Sequence, Union

MAX_ERRORS = 20
MAX_MESSAGE_LENGTH = 160

ERROR_MESSAGES = {
    # Raw input, before any JSON structure is considered.
    "input.too-large": "Input exceeds 262144 bytes.",
    "input.bom": "Input starts with a UTF-8 byte order mark.",
    "input.invalid-utf8": "Input is not valid UTF-8.",
    # Strict JSON grammar and numeric lexical rules.
    "json.syntax": "Input is not valid JSON.",
    "json.depth": "Nesting is deeper than 20 levels.",
    "json.duplicate-member": "An object repeats a member name.",
    "json.trailing-data": "Data follows the JSON document.",
    "json.lone-surrogate": "A string contains an unpaired surrogate.",
    "json.number-not-integer": "Numbers must be plain decimal integers without fraction or exponent.",
    "json.number-negative": "Negative numbers are not accepted.",
    "json.negative-zero": "Negative zero is not accepted.",
    "json.number-too-large": "Integer exceeds 9007199254740991.",
    # Closed record shape.
    "schema.type": "Value has the wrong JSON type.",
    "schema.unknown-field": "Record contains a field this schema does not define.",
    "schema.missing-field": "Required field is missing.",
    "schema.unknown-version": "Unsupported schema version.",
    "schema.enum": "Value is not in the registry for this field.",
    "schema.pattern": "Identifier has an invalid form or length.",
    "schema.string-length": "String length is out of bounds.",
    "schema.array-length": "Collection size is out of bounds.",
    "schema.integer-range": "Integer is outside the allowed bounds.",
    "schema.range-order": "Range start is greater than its end.",
    "schema.duplicate-id": "Identifier is not unique in its collection.",
    "schema.total-events": "Total events across runs exceed 512.",
    "run.connection-required": "This source requires a connection record.",
    "run.connection-forbidden": "Scripted runs must have a null connection.",
    "run.route-mismatch": "Route does not match the provider profile.",
    "usage.cost-amount": "Cost amount is not an exact decimal string within bounds.",
    "tool.args-unknown-tool": "Unregistered tool names require malformed unknown-tool arguments.",
    "tool.args-shape": "Arguments do not match any safe shape for this tool.",
    # Registered teaching content and fixtures.
    "content.unknown-version": "Version is not in the supplied registry.",
    "content.unknown-instructions": "Instructions ID is not in the fixture manifest.",
    "content.unknown-task": "Task ID is not in the fixture manifest.",
    "content.unknown-profile": "Provider profile version is not in the supplied registry.",
    "content.synthetic-mismatch": "Report using a synthetic fixture must be marked synthetic.",
    "content.forbidden-marker": "A string contains a registered forbidden marker.",
    "span.unknown-path": "Path is not a pinned fixture file or directory.",
    "span.out-of-range": "Span lines exceed the pinned fixture file.",
    "span.mismatch": "Span text differs from the pinned fixture lines.",
    # Event ledger.
    "ledger.seq": "Sequence must be contiguous from 1.",
    "ledger.duplicate-id": "Event ID is reused in this run.",
    "ledger.reserved-id": "Event ID is reserved.",
    "ledger.time-order": "Event time moves backwards.",
    "ledger.timeout-exceeded": "Event occurs after the run timeout.",
    "ledger.duplicate-call-id": "Call ID is reused in this run.",
    "ledger.duplicate-request-id": "Tool request ID is reused in this run.",
    "ledger.post-stop": "Event follows the terminal run.stop.",
    "ledger.missing-stop": "Run does not end with run.stop.",
    "ledger.overlapping-request": "A model request is already awaiting its response.",
    "ledger.request-with-pending": "Model request issued while tool requests are unanswered.",
    "ledger.model-limit-exceeded": "Model request exceeds the call limit.",
    "ledger.dispatch-after-model-limit": "Tool dispatch after the model-call cap was reached.",
    "ledger.dispatch-limit-exceeded": "Tool dispatch exceeds the dispatch limit.",
    "ledger.tool-bytes-exceeded": "Tool result exceeds the per-result byte limit.",
    "ledger.total-bytes-exceeded": "Tool results exceed the total byte limit.",
    "ledger.response-unmatched": "Response has no outstanding model request.",
    "ledger.call-id-mismatch": "Response call ID differs from the outstanding request.",
    "ledger.tools-stop-empty": "Tools stop has no tool requests.",
    "ledger.tool-requests-unexpected": "Only a tools stop may carry tool requests.",
    "ledger.result-unmatched": "Tool result matches no unanswered tool request.",
    "ledger.result-duplicate": "Tool request was already answered.",
    "ledger.reference-unknown": "Reference is not a preceding event.",
    "ledger.reference-type": "Reference points to an event of the wrong type.",
    "ledger.reference-order": "References must be unique and in event order.",
    "ledger.response-not-terminal": "Only a tools response may be followed by more work; others must be followed by run.stop.",
    "ledger.counts-mismatch": "Claimed count differs from the recomputed count.",
    "ledger.pending-mismatch": "Pending requests differ from the unanswered set.",
    "ledger.success-with-pending": "Answer terminal has pending or unanswered work.",
    "ledger.unanswered-invocation": "Unanswered model request needs a timeout, cancellation or provider-error stop.",
    "ledger.stop-mismatch": "Terminal reason does not match the final response.",
    "ledger.limit-not-reached": "Limit terminal without reaching the limit or pending work.",
    "result.decision-not-denied": "Unadvertised or malformed request must be denied.",
    "result.data-forbidden": "Denied or missing results carry no file data.",
    "result.data-shape": "Result data does not fit the requested tool.",
    "result.scope-invalid": "Requested path is not a canonical in-fixture scope for this tool.",
    "result.path-mismatch": "Result path is outside the requested path or scope.",
    "result.range-mismatch": "Result lines fall outside the requested range.",
    # Final answer.
    "answer.missing": "An answer stop requires both text and a parsed answer.",
    "answer.unexpected": "Only an answer stop may carry a parsed answer.",
    "answer.text-not-json": "The entire output text is not strict JSON.",
    "answer.mismatch": "Parsed answer differs from the output text.",
    "answer.citation-unresolved": "Citation evidence is not context or a preceding tool result.",
    "answer.citation-range": "Citation lines are not covered by the evidence span.",
    # Cross-record relationships.
    "ref.unknown-run": "Run reference does not exist.",
    "ref.unknown-check": "Check reference does not exist.",
    "ref.unknown-comparison": "Comparison reference does not exist.",
    "ref.unknown-lab": "Lab reference does not exist.",
    "ref.duplicate": "Reference list repeats an identifier.",
    "comparison.runs": "A comparison needs two distinct runs.",
    "lab.check-subject": "Lab check belongs to a different subject run.",
    "bundle.comparison-runs": "Bundle does not contain the comparison runs.",
    "bundle.check-subject": "Bundle check belongs to a run outside the bundle.",
    "bundle.lab-required": "An S1 bundle must name its lab.",
    "bundle.lab-forbidden": "Only an S1 bundle may name a lab.",
    "bundle.lab-subject": "Lab subject run is not one of the bundle runs.",
    "bundle.lab-checks": "Lab checks are not all in the bundle.",
    "bundle.p1-comparison": "A P1 bundle needs a context comparison.",
    "bundle.p1-branch": "P1 branches use one model call and no tools.",
}

ERROR_CODES = tuple(ERROR_MESSAGES)

Path = Sequence[Union[str, int]]


@dataclass(frozen=True)
class ReportError:
    """One bounded feedback record: a stable code, a schema-only pointer, a static message."""

    code: str
    #: JSON pointer to the offending location; schema member names and indexes only.
    path: str
    message: str
    #: Parse-stage diagnostic only: code-point offset into the decoded text. Not part
    #: of the contract (the TypeScript implementation reports UTF-16 offsets).
    offset: Optional[int] = None


def pointer(path: Path) -> str:
    """RFC 6901 pointer from schema names and indexes."""
    return "".join("/" + str(part).replace("~", "~0").replace("/", "~1") for part in path)


class Collector:
    """Accumulates at most ``MAX_ERRORS`` errors in discovery (document) order."""

    def __init__(self) -> None:
        self.errors: list[ReportError] = []
        #: True when more than MAX_ERRORS problems were found and the rest were dropped.
        self.truncated = False

    def fail(self, code: str, path: Path) -> None:
        if len(self.errors) >= MAX_ERRORS:
            self.truncated = True
            return
        self.errors.append(ReportError(code, pointer(path), ERROR_MESSAGES[code]))
