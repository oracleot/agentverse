"""Entry point: validate one learning-report submission and produce its canonical bytes.

Stages run in this fixed order and validation stops after the first stage that finds a
problem (so one fault cannot cascade into misleading later errors):

1. input     size, BOM, UTF-8                    (before any parsing)
2. json      strict grammar, depth, members, surrogates, integers
3. shape     closed records, registries, bounds, source/connection/route consistency
4. content   registered versions/IDs, exact fixture spans, forbidden markers
5. ledger    per run, in run order, then events in order
6. relations checks, comparisons, labs, bundles (incl. explicit S1 lab selector)

Within a stage, errors come in the order documented in the contract, up to
:data:`MAX_ERRORS`; the ledger stage reports at most one error per run.

Valid means *structurally well-formed learner-supplied declarations*. It never means a
tool ran, a provider answered, a lab profile is verified, or a checkpoint is met. This
module never executes code, opens files named by the report, or touches the network.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Optional, Union

from .canonical import Fingerprint, canonical_bytes, fingerprint_bytes
from .content import check_content
from .errors import ERROR_MESSAGES, Collector, ReportError
from .ledger import check_ledger
from .registries import ContentRegistry
from .relations import check_relations
from .shape import read_shape
from .strict_json import parse_json_bytes


@dataclass(frozen=True)
class ValidationResult:
    """Outcome of validation.

    When ``ok``: ``report`` is the parsed, validated report (plain dict) and
    ``canonical`` its canonical UTF-8 bytes; ``errors`` is empty. Otherwise ``errors``
    holds at most 20 bounded, safe records in discovery order and ``truncated`` says
    more were dropped.
    """

    ok: bool
    report: Optional[dict] = None
    canonical: Optional[bytes] = None
    errors: tuple = ()
    truncated: bool = False

    def fingerprint(self) -> Fingerprint:
        """SHA-256 over the canonical bytes, with the canonicalization version."""
        if not self.ok or self.canonical is None:
            raise ValueError("only a valid report has a fingerprint")
        return fingerprint_bytes(self.canonical)


def _validate_report_value(value: Any, registry: ContentRegistry) -> ValidationResult:
    """Stages 3-6 on an already-parsed value. INTERNAL, deliberately not exported.

    A value that did not come from :func:`parse_json_bytes` has skipped the size, BOM,
    UTF-8, duplicate-member, number-spelling and surrogate guarantees, so public callers
    must go through :func:`validate_report`. It is importable from this module for tests
    only. It returns bounded errors rather than raising for any JSON-shaped value
    (floats, NaN, -0.0, huge integers and surrogate code points are all ``schema.type``
    or ``json.lone-surrogate`` errors, never exceptions).
    """
    c = Collector()

    def failure() -> ValidationResult:
        return ValidationResult(False, errors=tuple(c.errors), truncated=c.truncated)

    report = read_shape(value, c)
    if report is None or c.errors:
        return failure()

    check_content(c, report, registry)
    if c.errors:
        return failure()

    fixture = registry.fixtures[report["versions"]["fixture"]]  # present: the content stage passed
    for ri, run in enumerate(report["runs"]):
        check_ledger(c, run, ri, fixture)
    if c.errors:
        return failure()

    check_relations(c, report)
    if c.errors:
        return failure()

    return ValidationResult(True, report=report, canonical=canonical_bytes(value))


def validate_report(data: Union[bytes, bytearray, memoryview], registry: ContentRegistry) -> ValidationResult:
    """Validate raw submitted bytes (all stages). The only public entry point."""
    parsed = parse_json_bytes(data)
    if not parsed.ok:
        fault = parsed.fault
        assert fault is not None
        return ValidationResult(False, errors=(ReportError(fault.code, "", ERROR_MESSAGES[fault.code], fault.offset),))
    return _validate_report_value(parsed.value, registry)
