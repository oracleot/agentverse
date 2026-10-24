"""Fixture-relative path vocabulary shared by the content and ledger stages.

A canonical path is ``segment(/segment)*`` with no empty, ``.`` or ``..`` segment, no
leading or trailing ``/``. The root scope is spelled exactly ``.``. A fixture directory
is any proper prefix, at a ``/`` boundary, of a pinned fixture file. Nothing is ever
normalized: ``./x``, ``tests/``, ``../x`` and absolute paths are simply not canonical.
Mirrors the TypeScript ``paths.ts``.
"""

from __future__ import annotations

from typing import Optional

from .registries import FixtureManifest

ROOT = "."


def is_canonical_path(p: str) -> bool:
    if p == "" or p.startswith("/"):
        return False
    return all(seg not in ("", ".", "..") for seg in p.split("/"))


def scope_kind(fixture: FixtureManifest, p: str) -> Optional[str]:
    """What ``p`` names inside the fixture: ``"root"``, ``"directory"``, ``"file"`` or ``None``."""
    if p == ROOT:
        return "root"
    if not is_canonical_path(p):
        return None
    if p in fixture.files:
        return "file"
    if p in fixture.directories:
        return "directory"
    return None


def strictly_inside(scope: str, p: str) -> bool:
    """Is ``p`` (a fixture file or directory path) strictly inside a root or directory scope?"""
    return p != ROOT if scope == ROOT else p.startswith(scope + "/")
