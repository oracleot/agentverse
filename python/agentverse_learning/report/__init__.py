"""Python implementation of the ``agentverse.learning-report/1`` structural contract.

Strict bounded parsing, closed-record validation, canonical bytes
(``agentverse.canonical-json/1``) and SHA-256 content fingerprints. Standard library
only. Structural validity only: learning adequacy, import publication and export are
other tickets' work, and nothing here ever runs a tool, a provider or uploaded code.
"""

from .canonical import (
    CANONICALIZATION_VERSION,
    Fingerprint,
    canonical_bytes,
    canonical_json,
    fingerprint,
    fingerprint_bytes,
)
from .errors import ERROR_CODES, ERROR_MESSAGES, MAX_ERRORS, MAX_MESSAGE_LENGTH, ReportError
from .ledger import result_bytes
from .registries import REPORT_SCHEMA, ContentRegistry, FixtureManifest, load_registry
from .strict_json import MAX_DEPTH, MAX_INPUT_BYTES, JsonFault, JsonResult, parse_json_bytes, parse_json_text
from .validate import ValidationResult, validate_report

__all__ = [
    "CANONICALIZATION_VERSION",
    "ERROR_CODES",
    "ERROR_MESSAGES",
    "MAX_DEPTH",
    "MAX_ERRORS",
    "MAX_INPUT_BYTES",
    "MAX_MESSAGE_LENGTH",
    "REPORT_SCHEMA",
    "ContentRegistry",
    "Fingerprint",
    "FixtureManifest",
    "JsonFault",
    "JsonResult",
    "ReportError",
    "ValidationResult",
    "canonical_bytes",
    "canonical_json",
    "fingerprint",
    "fingerprint_bytes",
    "load_registry",
    "parse_json_bytes",
    "parse_json_text",
    "result_bytes",
    "validate_report",
]
