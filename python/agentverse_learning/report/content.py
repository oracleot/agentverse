"""Checks against the caller-supplied :class:`ContentRegistry`.

Registered versions, prompt/task IDs, provider profile versions, exact pinned fixture
spans and the registered forbidden-marker tripwire. Nothing here hard-codes released or
demonstration IDs. The forbidden-marker scan is NOT general secret detection.
"""

from __future__ import annotations

from typing import Any, Sequence

from .errors import Collector, Path
from .paths import scope_kind
from .registries import ContentRegistry, FixtureManifest


def check_span(c: Collector, fixture: FixtureManifest, span: dict, path: Path) -> None:
    if span["path"] not in fixture.files:
        c.fail("span.unknown-path", [*path, "path"])
        return
    lines = fixture.files[span["path"]]
    if span["end"] > len(lines):
        c.fail("span.out-of-range", [*path, "end"])
        return
    # Exact text: no trimming, path normalization or newline repair.
    if "\n".join(lines[span["start"] - 1 : span["end"]]) != span["text"]:
        c.fail("span.mismatch", [*path, "text"])


def _scan_markers(c: Collector, markers: Sequence[str], v: Any, path: Path) -> None:
    # Depth is bounded by the 20-level parser limit; keys are fixed schema names here.
    if isinstance(v, str):
        if any(m != "" and m in v for m in markers):
            c.fail("content.forbidden-marker", path)
    elif isinstance(v, list):
        for i, item in enumerate(v):
            _scan_markers(c, markers, item, [*path, i])
    elif isinstance(v, dict):
        for k, item in v.items():
            _scan_markers(c, markers, item, [*path, k])


def check_content(c: Collector, report: dict, registry: ContentRegistry) -> None:
    v = report["versions"]
    for k in ("curriculum", "exercise", "runner"):
        if v[k] not in getattr(registry, k):
            c.fail("content.unknown-version", ["versions", k])
    fixture = registry.fixtures.get(v["fixture"])
    if fixture is None:
        c.fail("content.unknown-version", ["versions", "fixture"])
    elif fixture.synthetic and not report["synthetic"]:
        c.fail("content.synthetic-mismatch", ["synthetic"])

    for ri, run in enumerate(report["runs"]):
        rp: list = ["runs", ri]
        connection = run["connection"]
        if connection is not None and connection["profileVersion"] not in registry.provider_profiles:
            c.fail("content.unknown-profile", [*rp, "connection", "profileVersion"])
        if fixture is None:
            continue
        config = run["config"]
        if config["instructions"] not in fixture.instructions:
            c.fail("content.unknown-instructions", [*rp, "config", "instructions"])
        if config["task"] not in fixture.tasks:
            c.fail("content.unknown-task", [*rp, "config", "task"])
        for i, s in enumerate(config["context"]):
            check_span(c, fixture, s, [*rp, "config", "context", i])
        for ei, e in enumerate(run["events"]):
            if e["type"] != "tool.result":
                continue
            ep = [*rp, "events", ei]
            for i, s in enumerate(e["spans"]):
                check_span(c, fixture, s, [*ep, "spans", i])
            for i, p in enumerate(e["paths"]):
                # Listing entries are fixture files or fixture directories, spelled canonically.
                if scope_kind(fixture, p) not in ("file", "directory"):
                    c.fail("span.unknown-path", [*ep, "paths", i])

    if len(registry.forbidden_markers) > 0:
        _scan_markers(c, registry.forbidden_markers, report, [])
