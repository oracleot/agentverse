"""Versioned registries and the content registry for ``agentverse.learning-report/1``.

These registries belong to the schema version: adding a value is a schema change, not
a configuration change. Content that varies with a curriculum release (version IDs,
fixture manifests, provider profile versions) is supplied separately as a
:class:`ContentRegistry`. Reports themselves stay plain ``dict``/``list`` values, the
exact shape the strict parser produces; ``registries.py`` only names the vocabulary.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path as FsPath
from typing import Any, FrozenSet, Mapping, Sequence, Union

REPORT_SCHEMA = "agentverse.learning-report/1"

SOURCES = ("python-live", "app-live", "scripted-local")
PROVIDERS = ("openai", "openrouter", "anthropic", "minimax", "moonshot")
ROUTES = ("responses", "messages", "chat-completions")
#: Provider profile -> route, from the normalized provider profiles in the contract.
ROUTE_OF = {
    "openai": "responses",
    "openrouter": "responses",
    "anthropic": "messages",
    "minimax": "messages",
    "moonshot": "chat-completions",
}
SAMPLING_MODES = ("provider-default",)
TOOL_NAMES = ("list_files", "read_file", "search")
MALFORMED_REASONS = (
    "not-json",
    "not-object",
    "missing-field",
    "unknown-field",
    "wrong-type",
    "out-of-range",
    "too-large",
    "unknown-tool",
)
EVENT_TYPES = ("model.request", "model.response", "tool.result", "run.stop")
#: Normalized outcomes of one model response. ``tools`` exists only here.
RESPONSE_STOPS = ("answer", "tools", "provider-error", "invalid-response", "truncation", "refusal", "timeout", "cancellation")
#: Normalized terminal reasons. ``model-limit`` and ``tool-limit`` exist only here.
TERMINAL_REASONS = (
    "answer",
    "model-limit",
    "tool-limit",
    "provider-error",
    "invalid-response",
    "truncation",
    "refusal",
    "timeout",
    "cancellation",
)
RESULT_DECISIONS = ("allowed", "denied", "missing", "truncated")
CHECK_CASES = (
    "allowed-read",
    "unknown-tool",
    "malformed-args",
    "outside-path",
    "absolute-path",
    "symlink-escape",
    "forbidden-file",
    "oversized-output",
    "missing-file",
    "repeated-dispatch",
    "untrusted-note",
    "forced-limit",
    "history-preserved",
    "history-removed",
)
CHECK_DECISIONS = ("allowed", "denied", "truncated", "missing", "stopped", "continued")
COMPARISON_VARIABLES = ("context", "tools", "modelCalls")
ROWS = ("P1", "P2", "P3", "C1", "C2", "C3", "S1")
PROBE_IDS = ("allowed-read", "outside-blocked", "execution-blocked", "network-blocked", "resource-stop", "approval-declined")
LAB_LAYERS = ("tool", "approval", "isolation")
LAB_DECISIONS = ("allowed", "denied", "stopped")
MEASUREMENT_UNITS = ("ms", "bytes", "operations")
COST_KINDS = ("reported", "estimated")
COST_UNITS = ("USD", "credits")
CAVEATS = ("target-not-executed", "target-executed")

BOUNDS = {
    "runs": 8,
    "eventsTotal": 512,
    "eventsPerRun": 256,
    "checks": 32,
    "comparisons": 4,
    "labs": 2,
    "bundles": 16,
    "toolRequestsPerResponse": 8,
    "citations": 8,
    "pathChars": 120,
    "modelChars": 160,
    "diagnosisChars": 2_000,
    "textChars": 8_192,
    "spanTextChars": 8_192,
    "queryChars": 120,
    "maxLine": 100_000,
}

#: Default and maximum run limits. Lower finite values are allowed, higher are rejected.
LIMIT_MAXIMA = {"modelCalls": 8, "toolDispatches": 16, "perToolBytes": 4_096, "totalToolBytes": 32_768, "timeoutMs": 120_000}


@dataclass(frozen=True)
class FixtureManifest:
    """Pinned public teaching inputs for one fixture version (``fixture-manifest.json``).

    ``directories`` is derived: every proper prefix, at a ``/`` boundary, of a pinned
    fixture file path (see :mod:`.paths`).
    """

    id: str
    synthetic: bool
    instructions: Mapping[str, str]
    tasks: Mapping[str, str]
    files: Mapping[str, Sequence[str]]
    directories: FrozenSet[str] = field(init=False, repr=False, compare=False)

    def __post_init__(self) -> None:
        found = set()
        for name in self.files:
            at = name.find("/")
            while at > 0:
                found.add(name[:at])
                at = name.find("/", at + 1)
        object.__setattr__(self, "directories", frozenset(found))


@dataclass(frozen=True)
class ContentRegistry:
    """Content that varies with a curriculum release.

    The validator never hard-codes released or demonstration IDs; the caller supplies
    the registry. ``forbidden_markers`` are exact substrings that must not occur in any
    string value: a tripwire for registered test markers, NOT general secret detection.
    """

    curriculum: Sequence[str]
    exercise: Sequence[str]
    runner: Sequence[str]
    provider_profiles: Sequence[str]
    #: Keyed by the report's ``versions.fixture``.
    fixtures: Mapping[str, FixtureManifest]
    forbidden_markers: Sequence[str] = field(default_factory=tuple)

    @classmethod
    def from_dict(cls, data: Mapping[str, Any]) -> "ContentRegistry":
        """Build from the ``registry.json`` shape used by the conformance suite.

        The input is type-checked, not coerced: a wrong shape raises ``TypeError`` or
        ``ValueError`` instead of quietly becoming a different registry.
        """
        root = _mapping("registry", data)
        fixtures = {}
        for key, f in _mapping("registry.fixtures", root.get("fixtures")).items():
            where = "registry.fixtures[%r]" % (key,)
            if not isinstance(key, str):
                raise TypeError(where + ": fixture keys must be strings")
            f = _mapping(where, f)
            files = _mapping(where + ".files", f.get("files"))
            fixtures[key] = FixtureManifest(
                id=_str(where + ".id", f.get("id")),
                synthetic=_bool(where + ".synthetic", f.get("synthetic")),
                instructions=_str_map(where + ".instructions", f.get("instructions")),
                tasks=_str_map(where + ".tasks", f.get("tasks")),
                files={_str(where + ".files key", p): tuple(_str_list(where + ".files[%r]" % (p,), lines)) for p, lines in files.items()},
            )
        return cls(
            curriculum=tuple(_str_list("registry.curriculum", root.get("curriculum"))),
            exercise=tuple(_str_list("registry.exercise", root.get("exercise"))),
            runner=tuple(_str_list("registry.runner", root.get("runner"))),
            provider_profiles=tuple(_str_list("registry.providerProfiles", root.get("providerProfiles"))),
            fixtures=fixtures,
            forbidden_markers=tuple(_str_list("registry.forbiddenMarkers", root.get("forbiddenMarkers"))),
        )


def _mapping(where: str, v: Any) -> Mapping[str, Any]:
    if not isinstance(v, dict):
        raise TypeError(where + " must be an object")
    return v


def _str(where: str, v: Any) -> str:
    if not isinstance(v, str):
        raise TypeError(where + " must be a string")
    return v


def _bool(where: str, v: Any) -> bool:
    if not isinstance(v, bool):
        raise TypeError(where + " must be a boolean")
    return v


def _str_list(where: str, v: Any) -> list:
    if not isinstance(v, list) or not all(isinstance(x, str) for x in v):
        raise TypeError(where + " must be an array of strings")
    return v


def _str_map(where: str, v: Any) -> dict:
    v = _mapping(where, v)
    if not all(isinstance(k, str) and isinstance(x, str) for k, x in v.items()):
        raise TypeError(where + " must map strings to strings")
    return dict(v)


def load_registry(path: Union[str, "FsPath"]) -> ContentRegistry:
    """Read a ``registry.json`` file (UTF-8) into a :class:`ContentRegistry`."""
    with open(path, encoding="utf-8") as handle:
        return ContentRegistry.from_dict(json.load(handle))
