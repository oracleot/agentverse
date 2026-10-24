"""Strict, bounded JSON reading for learning reports.

Hand-written because ``json.loads`` silently accepts what this contract rejects
(duplicate members, ``NaN``/``Infinity``, lone surrogate escapes, negative zero,
fraction and exponent spellings, integers beyond 2**53-1, any nesting depth up to the
recursion limit) and raises exceptions rather than stable error codes. This port
mirrors the TypeScript ``json.ts`` rule for rule.

Accepted: RFC 8259 JSON whose numbers are plain decimal nonnegative safe integers.
Values come back as ``None``/``bool``/``int``/``str``/``list``/``dict``; only
``int`` is ever produced for a number. Nesting is limited to 20 containers and the
depth check happens before descending, so hostile input can never reach Python's
recursion limit.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, Union

MAX_INPUT_BYTES = 262_144
MAX_DEPTH = 20
MAX_SAFE_INTEGER = 9_007_199_254_740_991

JsonValue = Any  # None | bool | int | str | list | dict


@dataclass(frozen=True)
class JsonFault:
    code: str
    #: Code-point offset into the decoded text where the fault was detected. Diagnostic only.
    offset: int


@dataclass(frozen=True)
class JsonResult:
    ok: bool
    value: JsonValue = None
    fault: Union[JsonFault, None] = None


class _Fault(Exception):
    def __init__(self, code: str, offset: int) -> None:
        super().__init__(code)
        self.code = code
        self.offset = offset


_WS = " \t\n\r"
# Explicit ASCII classes: never \d (matches non-ASCII digits) or str.isdigit().
_DIGITS = "0123456789"
_HEX = {c: int(c, 16) for c in "0123456789abcdefABCDEF"}
# A run of ordinary string characters: not a quote, backslash, control character or
# surrogate (a str decoded from UTF-8 cannot hold one, but parse_json_text accepts any str).
_PLAIN = re.compile('[^"\\\\\x00-\x1f\ud800-\udfff]*')
_ESCAPES = {'"': '"', "\\": "\\", "/": "/", "b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t"}


def parse_json_text(text: str) -> JsonResult:
    """Parse one complete JSON document from decoded text.

    Whitespace around the single top-level value (space, tab, LF, CR) is allowed;
    anything else is trailing data.
    """
    n = len(text)
    pos = 0

    def fail(code: str, at: int = -1) -> "_Fault":
        return _Fault(code, pos if at < 0 else at)

    def skip() -> None:
        nonlocal pos
        while pos < n and text[pos] in _WS:
            pos += 1

    def hex4() -> int:
        nonlocal pos
        if pos + 4 > n:
            raise fail("json.syntax")
        v = 0
        for k in range(4):
            d = _HEX.get(text[pos + k])
            if d is None:
                raise fail("json.syntax", pos + k)
            v = v * 16 + d
        pos += 4
        return v

    def string() -> str:
        nonlocal pos
        pos += 1  # opening quote
        out: list[str] = []
        while True:
            chunk = _PLAIN.match(text, pos)
            assert chunk is not None
            out.append(chunk.group())
            pos = chunk.end()
            if pos >= n:
                raise fail("json.syntax")
            c = text[pos]
            if c == '"':
                pos += 1
                return "".join(out)
            if c == "\\":
                pos += 1
                if pos >= n:
                    raise fail("json.syntax")
                e = text[pos]
                pos += 1
                if e in _ESCAPES:
                    out.append(_ESCAPES[e])
                elif e == "u":
                    at = pos - 2
                    u = hex4()
                    if 0xD800 <= u <= 0xDBFF:
                        # A high surrogate must be completed by an escaped low surrogate.
                        if text.startswith("\\u", pos):
                            pos += 2
                            low = hex4()
                            if not 0xDC00 <= low <= 0xDFFF:
                                raise fail("json.lone-surrogate", at)
                            out.append(chr(0x10000 + ((u - 0xD800) << 10) + (low - 0xDC00)))
                        else:
                            raise fail("json.lone-surrogate", at)
                    elif 0xDC00 <= u <= 0xDFFF:
                        raise fail("json.lone-surrogate", at)
                    else:
                        out.append(chr(u))
                else:
                    raise fail("json.syntax", pos - 1)
                continue
            if c < " ":
                raise fail("json.syntax")
            # Only a surrogate code point is left: never valid text in a Python str.
            raise fail("json.lone-surrogate")

    def number() -> int:
        nonlocal pos
        start = pos
        negative = text[pos] == "-"
        if negative:
            pos += 1
        if pos >= n or text[pos] not in _DIGITS:
            raise fail("json.syntax", start)
        digits_from = pos
        if text[pos] == "0":
            pos += 1
            if pos < n and text[pos] in _DIGITS:
                raise fail("json.syntax", pos)  # leading zero
        else:
            while pos < n and text[pos] in _DIGITS:
                pos += 1
        digits_to = pos
        fraction_or_exponent = False
        if pos < n and text[pos] == ".":
            pos += 1
            if pos >= n or text[pos] not in _DIGITS:
                raise fail("json.syntax", pos)
            while pos < n and text[pos] in _DIGITS:
                pos += 1
            fraction_or_exponent = True
        if pos < n and text[pos] in "eE":
            pos += 1
            if pos < n and text[pos] in "+-":
                pos += 1
            if pos >= n or text[pos] not in _DIGITS:
                raise fail("json.syntax", pos)
            while pos < n and text[pos] in _DIGITS:
                pos += 1
            fraction_or_exponent = True
        # Precedence: not-integer, negative zero, negative, too large.
        if fraction_or_exponent:
            raise fail("json.number-not-integer", start)
        digits = text[digits_from:digits_to]
        if negative:
            raise fail("json.negative-zero" if digits == "0" else "json.number-negative", start)
        # No leading zeros survive the grammar, so digit count bounds the magnitude and
        # int() never sees an unbounded digit string.
        if len(digits) > 16 or int(digits) > MAX_SAFE_INTEGER:
            raise fail("json.number-too-large", start)
        return int(digits)

    def literal(word: str, value: JsonValue) -> JsonValue:
        nonlocal pos
        if text.startswith(word, pos):
            pos += len(word)
            return value
        raise fail("json.syntax")

    def value(depth: int) -> JsonValue:
        nonlocal pos
        if pos >= n:
            raise fail("json.syntax")
        c = text[pos]
        if c == "{":
            if depth + 1 > MAX_DEPTH:
                raise fail("json.depth")
            pos += 1
            obj: dict[str, JsonValue] = {}
            skip()
            if pos < n and text[pos] == "}":
                pos += 1
                return obj
            while True:
                skip()
                if pos >= n or text[pos] != '"':
                    raise fail("json.syntax")
                at = pos
                key = string()
                if key in obj:
                    raise fail("json.duplicate-member", at)
                skip()
                if pos >= n or text[pos] != ":":
                    raise fail("json.syntax")
                pos += 1
                skip()
                obj[key] = value(depth + 1)
                skip()
                d = text[pos] if pos < n else ""
                if d == ",":
                    pos += 1
                    continue
                if d == "}":
                    pos += 1
                    return obj
                raise fail("json.syntax")
        if c == "[":
            if depth + 1 > MAX_DEPTH:
                raise fail("json.depth")
            pos += 1
            arr: list[JsonValue] = []
            skip()
            if pos < n and text[pos] == "]":
                pos += 1
                return arr
            while True:
                skip()
                arr.append(value(depth + 1))
                skip()
                d = text[pos] if pos < n else ""
                if d == ",":
                    pos += 1
                    continue
                if d == "]":
                    pos += 1
                    return arr
                raise fail("json.syntax")
        if c == '"':
            return string()
        if c == "t":
            return literal("true", True)
        if c == "f":
            return literal("false", False)
        if c == "n":
            return literal("null", None)
        if c == "-" or c in _DIGITS:
            return number()
        raise fail("json.syntax")

    try:
        skip()
        v = value(0)
        skip()
        if pos < n:
            return JsonResult(False, fault=JsonFault("json.trailing-data", pos))
        return JsonResult(True, value=v)
    except _Fault as f:
        return JsonResult(False, fault=JsonFault(f.code, f.offset))


def parse_json_bytes(data: Union[bytes, bytearray, memoryview]) -> JsonResult:
    """Parse a document from bytes.

    Order of rejection: size (before anything is decoded), byte order mark, UTF-8
    validity, then the strict JSON grammar. A UTF-8 BOM is rejected rather than
    stripped: stripping would make two different byte strings the same document.
    """
    if not isinstance(data, (bytes, bytearray, memoryview)):
        raise TypeError("parse_json_bytes takes bytes; encode text explicitly")
    view = memoryview(data)
    # nbytes, not len(): a memoryview over wider items counts items, not bytes.
    if view.nbytes > MAX_INPUT_BYTES:
        return JsonResult(False, fault=JsonFault("input.too-large", 0))
    raw = view.tobytes()
    if raw[:3] == b"\xef\xbb\xbf":
        return JsonResult(False, fault=JsonFault("input.bom", 0))
    try:
        # Strict: rejects overlong forms, encoded surrogates, > U+10FFFF and truncation.
        text = raw.decode("utf-8", errors="strict")
    except UnicodeDecodeError:
        return JsonResult(False, fault=JsonFault("input.invalid-utf8", 0))
    return parse_json_text(text)
