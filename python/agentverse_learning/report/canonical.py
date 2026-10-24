"""Canonical bytes and content fingerprint for validated learning reports.

Version ``agentverse.canonical-json/1``:

- objects: members sorted by key in UTF-16 code-unit order, exactly as the TypeScript
  reference does. Every report key is fixed ASCII, where this equals code-point order
  and Python's ``sort_keys=True``; the two orders only differ for non-BMP versus
  U+E000-U+FFFF keys, which can appear only in arbitrary JSON at the json stage;
- arrays: original order; no whitespace anywhere;
- strings: original code points, never normalized; only ``"`` ``\\`` and
  U+0000-U+001F are escaped (``\\" \\\\ \\b \\f \\n \\r \\t``, others as lowercase
  ``\\u00xx``); ``/``, U+007F and all non-ASCII are written as themselves; output is UTF-8;
- numbers: nonnegative safe integers in plain decimal; booleans and null as JSON.

Equal to ``json.dumps(v, sort_keys=True, ensure_ascii=False, separators=(',', ':'))``
encoded as UTF-8 on every validated report. A fingerprint is a content identity,
never authentication. Always report the hash together with
:data:`CANONICALIZATION_VERSION`.
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from typing import Any

CANONICALIZATION_VERSION = "agentverse.canonical-json/1"
_MAX_SAFE_INTEGER = 9_007_199_254_740_991

_ESCAPES = {'"': '\\"', "\\": "\\\\", "\b": "\\b", "\f": "\\f", "\n": "\\n", "\r": "\\r", "\t": "\\t"}
_NEEDS_ESCAPE = re.compile('[\\x00-\\x1f"\\\\]')
_SURROGATE = re.compile("[\ud800-\udfff]")


def _quote(s: str) -> str:
    if _SURROGATE.search(s):
        raise ValueError("cannot canonicalize an unpaired surrogate")
    return '"' + _NEEDS_ESCAPE.sub(lambda m: _ESCAPES.get(m.group()) or "\\u%04x" % ord(m.group()), s) + '"'


def _utf16_key(key: str) -> bytes:
    # Big-endian UTF-16 compares bytewise exactly as UTF-16 code units compare.
    return key.encode("utf-16-be")


def canonical_json(value: Any) -> str:
    """Canonical JSON text of a value that came from the strict parser (or is shaped like one).

    Recursion depth equals the value's nesting depth: validated and parsed values are
    at most 20 deep; callers passing their own deeper structures own that.
    """
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, int):
        if value < 0 or value > _MAX_SAFE_INTEGER:
            raise ValueError("canonical JSON carries only nonnegative safe integers")
        return str(value)
    if isinstance(value, str):
        return _quote(value)
    if isinstance(value, (list, tuple)):
        return "[" + ",".join(canonical_json(item) for item in value) + "]"
    if isinstance(value, dict):
        for k in value:
            if not isinstance(k, str):
                raise ValueError("canonical JSON object keys must be strings")
        return "{" + ",".join(_quote(k) + ":" + canonical_json(value[k]) for k in sorted(value, key=_utf16_key)) + "}"
    raise ValueError("canonical JSON carries only null, booleans, integers, strings, arrays and objects")


def canonical_bytes(value: Any) -> bytes:
    return canonical_json(value).encode("utf-8")


@dataclass(frozen=True)
class Fingerprint:
    #: Always reported together with the hash; a different version is a different identity space.
    canonicalization: str
    sha256: str
    canonical_bytes: int


def fingerprint_bytes(data: bytes) -> Fingerprint:
    return Fingerprint(CANONICALIZATION_VERSION, hashlib.sha256(data).hexdigest(), len(data))


def fingerprint(value: Any) -> Fingerprint:
    return fingerprint_bytes(canonical_bytes(value))
