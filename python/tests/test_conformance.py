"""Run the language-neutral conformance vectors against the Python implementation.

Loads the SAME ``vectors.json`` and ``registry.json`` the TypeScript suite uses (found
relative to the repository root) and asserts every vector: ok/code/path, canonical
text, SHA-256 and canonical byte length. Nothing is skipped: the number executed must
equal the number in the file.
"""

from __future__ import annotations

import base64
import hashlib
import json
import re
import unittest
from pathlib import Path

from agentverse_learning.report import (
    ERROR_CODES,
    ERROR_MESSAGES,
    MAX_ERRORS,
    MAX_MESSAGE_LENGTH,
    canonical_json,
    load_registry,
    parse_json_bytes,
    validate_report,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
CONFORMANCE = REPO_ROOT / "shared" / "learning" / "report" / "conformance"
VECTORS_PATH = CONFORMANCE / "vectors.json"
REGISTRY_PATH = CONFORMANCE / "registry.json"
ERRORS_TS = REPO_ROOT / "shared" / "learning" / "report" / "errors.ts"

SUITE = json.loads(VECTORS_PATH.read_text(encoding="utf-8"))
REGISTRY = load_registry(REGISTRY_PATH)


def _utf8(text: str) -> bytes:
    # Mirror Node's Buffer.from(text, "utf8"): a lone surrogate becomes U+FFFD.
    return text.encode("utf-16", "surrogatepass").decode("utf-16", "replace").encode("utf-8")


_LONE_SURROGATE = re.compile("[" + chr(0xD800) + "-" + chr(0xDFFF) + "]")


def js_json_stringify(value: object) -> str:
    """``JSON.stringify(value)`` as the TypeScript suite writes ``{json}`` inputs.

    Compact separators, non-ASCII written raw, the same minimal escapes (``\\"``, ``\\\\``,
    ``\\b \\f \\n \\r \\t``, lowercase ``\\u00xx``), insertion-order members, and lone
    surrogates as ``\\udXXX`` escapes (as well-formed ``JSON.stringify`` does). Residual
    difference: number spelling. Python prints floats differently (``1e-07`` against
    ``1e-7``), so a float anywhere in an input is refused; the vector file has none and
    integers print identically.
    """
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))

    def check(v: object) -> None:
        if isinstance(v, float):
            raise ValueError("float in {json} input: number spelling would differ from JSON.stringify")
        elif isinstance(v, dict):
            for item in v.values():
                check(item)
        elif isinstance(v, list):
            for item in v:
                check(item)

    check(value)
    return _LONE_SURROGATE.sub(lambda m: "\\u%04x" % ord(m.group()), text)


def decode_input(spec: dict) -> bytes:
    if "utf8" in spec:
        return _utf8(spec["utf8"])
    if "json" in spec:
        return _utf8(js_json_stringify(spec["json"]))
    if "base64" in spec:
        return base64.b64decode(spec["base64"], validate=True)
    out = []
    for seg in spec["segments"]:
        if "utf8" in seg:
            out.append(_utf8(seg["utf8"]))
        else:
            rep = seg["repeat"]
            out.append(_utf8(rep["separator"].join([rep["item"]] * rep["count"])))
    return b"".join(out)


def utf16_sorted(value: object) -> object:
    """Rebuild objects with keys in UTF-16 code-unit order (what the reference sorts by).

    Plain ``sort_keys=True`` orders by code point, which differs only for non-BMP keys
    against U+E000-U+FFFF; the json-stage vectors ``canon-key-order-utf16`` and
    ``canon-key-order-mixed`` pin the UTF-16 order, so the independent recipe uses it too.
    """
    if isinstance(value, dict):
        return {k: utf16_sorted(value[k]) for k in sorted(value, key=lambda k: k.encode("utf-16-be"))}
    if isinstance(value, list):
        return [utf16_sorted(x) for x in value]
    return value


class ConformanceVectors(unittest.TestCase):
    def test_vector_file_is_well_formed(self) -> None:
        self.assertEqual(SUITE["format"], "agentverse.learning-report-conformance/1")
        self.assertEqual(SUITE["schema"], "agentverse.learning-report/1")
        self.assertEqual(SUITE["canonicalization"], "agentverse.canonical-json/1")
        self.assertEqual(SUITE["registry"], "registry.json")
        ids = [v["id"] for v in SUITE["vectors"]]
        self.assertEqual(len(ids), len(set(ids)), "vector ids are unique")
        self.assertGreater(len(ids), 300)
        for v in SUITE["vectors"]:
            self.assertIn(v["stage"], ("json", "report"), v["id"])
            self.assertEqual(len(v["input"]), 1, v["id"])
            self.assertIn(next(iter(v["input"])), ("utf8", "base64", "json", "segments"), v["id"])

    def test_error_code_registry_matches_vectors(self) -> None:
        self.assertEqual(list(ERROR_CODES), SUITE["errorCodes"])
        self.assertEqual(list(ERROR_MESSAGES), SUITE["errorCodes"])
        for code, message in ERROR_MESSAGES.items():
            self.assertLessEqual(len(message), MAX_MESSAGE_LENGTH, code)

    def test_static_messages_match_typescript_source(self) -> None:
        source = ERRORS_TS.read_text(encoding="utf-8")
        body = source.split("export const errorMessages = {", 1)[1].split("} as const", 1)[0]
        ts = dict(re.findall(r"^\s*'([a-z0-9.\-]+)': '(.*)',\s*$", body, flags=re.MULTILINE))
        self.assertEqual(ts, ERROR_MESSAGES)
        self.assertEqual(MAX_ERRORS, int(re.search(r"MAX_ERRORS = (\d+)", source).group(1)))
        self.assertEqual(MAX_MESSAGE_LENGTH, int(re.search(r"MAX_MESSAGE_LENGTH = (\d+)", source).group(1)))

    def test_every_vector_gives_its_expected_outcome(self) -> None:
        executed = 0
        failures: list[str] = []
        for v in SUITE["vectors"]:
            data = decode_input(v["input"])
            expect = v["expect"]
            if v["stage"] == "json":
                result = parse_json_bytes(data)
                if expect["ok"]:
                    if not result.ok or canonical_json(result.value) != expect["canonical"]:
                        failures.append(f"{v['id']}: expected canonical {expect['canonical']!r}, got {result}")
                elif result.ok or result.fault.code != expect["code"]:
                    got = "ok" if result.ok else result.fault.code
                    failures.append(f"{v['id']}: expected {expect['code']}, got {got}")
            else:
                result = validate_report(data, REGISTRY)
                if expect["ok"]:
                    if not result.ok:
                        failures.append(f"{v['id']}: expected ok, got {result.errors[0].code} at {result.errors[0].path!r}")
                    else:
                        digest = hashlib.sha256(result.canonical).hexdigest()
                        fp = result.fingerprint()
                        if digest != expect["sha256"] or len(result.canonical) != expect["canonicalBytes"]:
                            failures.append(f"{v['id']}: fingerprint {digest} / {len(result.canonical)}")
                        if (fp.sha256, fp.canonical_bytes, fp.canonicalization) != (digest, len(result.canonical), SUITE["canonicalization"]):
                            failures.append(f"{v['id']}: fingerprint() disagrees with hashlib")
                        if result.errors or result.truncated:
                            failures.append(f"{v['id']}: ok result carries errors")
                elif result.ok:
                    failures.append(f"{v['id']}: expected {expect['code']} at {expect['path']!r}, got ok")
                else:
                    first = result.errors[0]
                    if (first.code, first.path) != (expect["code"], expect["path"]):
                        failures.append(f"{v['id']}: expected {expect['code']} at {expect['path']!r}, got {first.code} at {first.path!r}")
                    if first.message != ERROR_MESSAGES[first.code]:
                        failures.append(f"{v['id']}: message is not the static message for {first.code}")
                    if len(result.errors) > MAX_ERRORS:
                        failures.append(f"{v['id']}: more than {MAX_ERRORS} errors returned")
            executed += 1
        self.assertEqual(failures, [])
        self.assertEqual(executed, len(SUITE["vectors"]), "no vector may be skipped")

    def test_vectors_exercise_every_error_code(self) -> None:
        used = {v["expect"]["code"] for v in SUITE["vectors"] if not v["expect"]["ok"]}
        self.assertEqual([c for c in ERROR_CODES if c not in used], [])

    def test_positive_vectors_match_plain_json_dumps(self) -> None:
        """The independent recipe: json.dumps of json.loads(bytes), keys in UTF-16 code-unit order."""
        checked = 0
        for v in SUITE["vectors"]:
            if not v["expect"]["ok"]:
                continue
            obj = json.loads(decode_input(v["input"]).decode("utf-8"))
            canon = json.dumps(utf16_sorted(obj), ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            if v["stage"] == "json":
                self.assertEqual(canon.decode("utf-8"), v["expect"]["canonical"], v["id"])
            else:
                self.assertEqual(hashlib.sha256(canon).hexdigest(), v["expect"]["sha256"], v["id"])
                self.assertEqual(len(canon), v["expect"]["canonicalBytes"], v["id"])
            checked += 1
        self.assertGreater(checked, 100)


if __name__ == "__main__":
    unittest.main()
