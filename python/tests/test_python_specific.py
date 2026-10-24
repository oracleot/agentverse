"""Python-specific checks: parser strictness, Python pitfalls and the synthetic examples."""

from __future__ import annotations

import copy
import hashlib
import json
import unittest
from pathlib import Path

from agentverse_learning.report import (
    CANONICALIZATION_VERSION,
    ERROR_MESSAGES,
    MAX_ERRORS,
    canonical_bytes,
    canonical_json,
    fingerprint,
    load_registry,
    parse_json_bytes,
    parse_json_text,
    result_bytes,
    validate_report,
)
from agentverse_learning.report.validate import _validate_report_value as validate_report_value  # internal: tests only

REPO_ROOT = Path(__file__).resolve().parents[2]
EXAMPLES = REPO_ROOT / "docs" / "learning" / "report-examples"
REGISTRY = load_registry(REPO_ROOT / "shared" / "learning" / "report" / "conformance" / "registry.json")

# Current fingerprints (labId: null), from docs/learning/report-replay-contract.md.
EXAMPLE_SHA256 = {
    "challenge": "a46cf0616f589421a526e31574dbec20956ce0a9ae67d3c86096056a8c3d3798",
    "p1": "1351bbb05e9a7cac47988bdce9624ae273e6322c2eb2127b76aa8a5e3d994f5a",
    "limited": "c41e8160ad2062e45e7747ab0264b5ffdafa574b31aac30bb6cac4f35b93c6d0",
    "app": "dc20288cdf8d74e897ef11ce9215a5a83de2cd135ed1b223756bc28235d95bcb",
    "s1": "e2ca9ebc52d3ffbe0f7a22d7eff0a689432cae9175dc532858f5fb7a195548dc",
}


def example(name: str) -> dict:
    return json.loads((EXAMPLES / f"{name}.json").read_text(encoding="utf-8"))


def code_of(data: bytes) -> str:
    r = parse_json_bytes(data)
    assert not r.ok, data[:60]
    return r.fault.code


def first_error(value):
    r = validate_report_value(value, REGISTRY)
    assert not r.ok
    return r.errors[0]


class ParserStrictness(unittest.TestCase):
    def test_python_json_would_accept_these_but_we_do_not(self) -> None:
        # json.loads accepts every one of these; the contract rejects them.
        cases = {
            b"NaN": "json.syntax",
            b"[NaN]": "json.syntax",
            b"[Infinity]": "json.syntax",
            b"[-Infinity]": "json.syntax",
            b'{"a":1,"a":2}': "json.duplicate-member",
            b'{"a":1,"\\u0061":2}': "json.duplicate-member",
            b"[1.0]": "json.number-not-integer",
            b"[1e2]": "json.number-not-integer",
            b"[-0]": "json.negative-zero",
            b"[-0.0]": "json.number-not-integer",
            b"[-1]": "json.number-negative",
            b'["\\ud800"]': "json.lone-surrogate",
            b'["\\udc00"]': "json.lone-surrogate",
            b'["\\ud800\\u0041"]': "json.lone-surrogate",
            b"[1] x": "json.trailing-data",
            b"[1][2]": "json.trailing-data",
        }
        for data, code in cases.items():
            with self.subTest(data=data):
                self.assertEqual(code_of(data), code)

    def test_the_standard_library_parser_is_indeed_laxer(self) -> None:
        # Documents why json.loads is not used for validation.
        for lax in (b"[NaN]", b"[Infinity]", b'{"a":1,"a":2}', b"[1e2]", b"[-0]", b"[1.0]", b"[9007199254740993]", b'["\\ud800"]'):
            with self.subTest(lax=lax):
                json.loads(lax)

    def test_big_integers(self) -> None:
        self.assertEqual(parse_json_bytes(b"[9007199254740991]").value, [9007199254740991])
        for text in ("9007199254740992", "18446744073709551616", "1" + "0" * 400, "9" * 100_000):
            with self.subTest(digits=len(text)):
                self.assertEqual(code_of(b"[" + text.encode() + b"]"), "json.number-too-large")
        self.assertEqual(code_of(b"[-9007199254740992]"), "json.number-negative")
        self.assertEqual(code_of(b"[1e999999999]"), "json.number-not-integer")
        self.assertEqual(code_of(b"[01]"), "json.syntax")
        self.assertEqual(code_of(b"[-01]"), "json.syntax")
        self.assertEqual(code_of(b"[+1]"), "json.syntax")
        self.assertEqual(code_of(b"[1.]"), "json.syntax")
        self.assertEqual(code_of(b"[.5]"), "json.syntax")

    def test_numbers_are_ints_never_floats_or_bools(self) -> None:
        value = parse_json_bytes(b"[0,1,true,false,null]").value
        self.assertEqual([type(x) for x in value], [int, int, bool, bool, type(None)])

    def test_only_ascii_digits_and_json_whitespace(self) -> None:
        self.assertEqual(code_of("[\U00000661]".encode()), "json.syntax")  # ARABIC-INDIC DIGIT ONE
        self.assertEqual(code_of("[\U0000ff11]".encode()), "json.syntax")  # FULLWIDTH DIGIT ONE
        for ws in ("\U000000a0", "\U00002003", "\x0b", "\x0c"):
            with self.subTest(ws=ws.encode()):
                self.assertEqual(code_of(f"{ws}[]".encode()), "json.syntax")
        self.assertTrue(parse_json_bytes(b" \t\r\n[]\n").ok)

    def test_raw_control_characters_and_bad_escapes(self) -> None:
        self.assertEqual(code_of(b'["a\nb"]'), "json.syntax")
        self.assertEqual(code_of(b'["a\x00b"]'), "json.syntax")
        self.assertEqual(code_of(b'["\\x41"]'), "json.syntax")
        self.assertEqual(code_of(b'["\\u00zz"]'), "json.syntax")
        self.assertEqual(code_of(b'["\\u00"]'), "json.syntax")
        self.assertEqual(parse_json_bytes(b'["\\u0000\\/\\ud83d\\ude00"]').value, ["\x00/\U0001f600"])
        self.assertEqual(parse_json_bytes('["\x7f\U0000feff"]'.encode()).value, ["\x7f\U0000feff"])

    def test_input_stage(self) -> None:
        self.assertEqual(code_of(b"\xef\xbb\xbf[]"), "input.bom")
        self.assertEqual(code_of(b"[" + b" " * 262_144 + b"]"), "input.too-large")
        for bad in (b"\xff", b"\xc0\x80", b"\xed\xa0\x80", b"\xf4\x90\x80\x80", b'["\xe2\x82"]'):
            with self.subTest(bad=bad):
                self.assertEqual(code_of(bad), "input.invalid-utf8")
        # Size is checked before decoding: oversized invalid UTF-8 is a size problem.
        self.assertEqual(code_of(b"\xff" * 262_145), "input.too-large")
        # BOM wins over later invalid UTF-8 and over bad JSON.
        self.assertEqual(code_of(b"\xef\xbb\xbf\xff"), "input.bom")
        with self.assertRaises(TypeError):
            parse_json_bytes("[]")  # type: ignore[arg-type]

    def test_deep_nesting_is_a_stable_error_not_recursion_error(self) -> None:
        for opener in (b"[", b'{"a":'):
            with self.subTest(opener=opener):
                self.assertEqual(code_of(opener * 21), "json.depth")
                self.assertEqual(code_of(opener * (262_144 // len(opener))), "json.depth")  # largest allowed input
        self.assertTrue(parse_json_bytes(b"[" * 20 + b"]" * 20).ok)
        self.assertEqual(code_of(b"[" * 21 + b"]" * 21), "json.depth")
        # Deep value inside an answer text is still bounded.
        self.assertFalse(parse_json_text("[" * 50_000).ok)

    def test_proto_and_odd_keys_are_ordinary_members(self) -> None:
        self.assertEqual(parse_json_bytes(b'{"__proto__":1,"constructor":2}').value, {"__proto__": 1, "constructor": 2})

    def test_parse_text_rejects_raw_surrogates(self) -> None:
        self.assertEqual(parse_json_text('["\ud800"]').fault.code, "json.lone-surrogate")


class CanonicalBytes(unittest.TestCase):
    def test_equals_json_dumps_on_every_example(self) -> None:
        for name in EXAMPLE_SHA256:
            with self.subTest(name=name):
                value = example(name)
                expected = json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                self.assertEqual(canonical_bytes(value), expected)

    def test_escapes_and_raw_characters(self) -> None:
        self.assertEqual(canonical_json("\x00\x1f\x7f/\U000000e9\U0000feff\U00002028\"\\\b\f\n\r\t"), '"\\u0000\\u001f\x7f/\U000000e9\U0000feff\U00002028\\"\\\\\\b\\f\\n\\r\\t"')

    def test_key_order_is_utf16_code_unit_order_like_typescript(self) -> None:
        # ASCII keys (all report keys): identical to sort_keys=True.
        self.assertEqual(canonical_json({"b": 1, "a": 2, "B": 3, "_": 4}), '{"B":3,"_":4,"a":2,"b":1}')
        # Astral vs U+E000-U+FFFF is the only place the two orders differ. The TypeScript
        # reference sorts by UTF-16 code unit (surrogate D83D < FFFF); so do we.
        text = canonical_json({"\U0000ffff": 1, "\U0001f600": 2})
        self.assertEqual(text, '{"\U0001f600":2,"\U0000ffff":1}')
        self.assertNotEqual(text, json.dumps({"\U0000ffff": 1, "\U0001f600": 2}, sort_keys=True, ensure_ascii=False, separators=(",", ":")))

    def test_refuses_what_the_parser_never_produces(self) -> None:
        for bad in (-1, 2**53, 1.5, float("nan"), "\ud800", {1: 2}, object(), b"x"):
            with self.subTest(bad=repr(bad)):
                with self.assertRaises(ValueError):
                    canonical_json(bad)
        self.assertEqual(canonical_json([True, False, None, 0, 2**53 - 1]), "[true,false,null,0,9007199254740991]")

    def test_result_bytes_counts_utf8_of_canonical_paths_and_spans(self) -> None:
        span = {"path": "a.py", "start": 1, "end": 1, "text": "\U000000e9\U0001f600"}
        self.assertEqual(result_bytes([span], ["a.py"]), len('{"paths":["a.py"],"spans":[{"end":1,"path":"a.py","start":1,"text":"\U000000e9\U0001f600"}]}'.encode()))


class Examples(unittest.TestCase):
    def test_four_prototype_examples_plus_s1_keep_their_recorded_hashes(self) -> None:
        for name, sha in EXAMPLE_SHA256.items():
            with self.subTest(name=name):
                data = (EXAMPLES / f"{name}.json").read_bytes()
                result = validate_report(data, REGISTRY)
                self.assertTrue(result.ok, result.errors)
                self.assertEqual(hashlib.sha256(result.canonical).hexdigest(), sha)
                fp = result.fingerprint()
                self.assertEqual((fp.canonicalization, fp.sha256), (CANONICALIZATION_VERSION, sha))
                self.assertEqual(fp, fingerprint(example(name)))
                self.assertTrue(result.report["synthetic"])

    def test_formatting_and_key_order_do_not_change_the_fingerprint(self) -> None:
        value = example("limited")
        compact = json.dumps(value, separators=(",", ":")).encode()
        shuffled = json.dumps(dict(reversed(list(value.items()))), indent=3).encode()
        want = EXAMPLE_SHA256["limited"]
        for data in (compact, shuffled):
            self.assertEqual(validate_report(data, REGISTRY).fingerprint().sha256, want)


class Shape(unittest.TestCase):
    def test_bool_is_not_an_integer(self) -> None:
        r = example("challenge")
        r["runs"][0]["events"][0]["seq"] = True
        e = first_error(r)
        self.assertEqual((e.code, e.path), ("schema.type", "/runs/0/events/0/seq"))
        r = example("challenge")
        r["runs"][0]["config"]["limits"]["modelCalls"] = True
        self.assertEqual(first_error(r).code, "schema.type")

    def test_integer_where_boolean_or_string_expected(self) -> None:
        r = example("challenge")
        r["synthetic"] = 1
        self.assertEqual(first_error(r).code, "schema.type")
        r = example("challenge")
        r["reportId"] = 1
        self.assertEqual(first_error(r).code, "schema.type")

    def test_patterns_use_fullmatch_not_dollar(self) -> None:
        for bad in ("abc\n", "\U00000661bc", "a b", "", "a" * 81, "-a"):
            with self.subTest(bad=bad):
                r = example("challenge")
                r["reportId"] = bad
                self.assertEqual((first_error(r).code, first_error(r).path), ("schema.pattern", "/reportId"))
        r = example("challenge")
        r["reportId"] = "a" * 80
        self.assertTrue(validate_report_value(r, REGISTRY).ok)
        r = example("challenge")
        r["runs"][0]["connection"]["model"] = "gpt\n"
        self.assertEqual(first_error(r).code, "schema.pattern")

    def test_lengths_count_code_points_not_utf16_units_or_bytes(self) -> None:
        r = example("challenge")
        r["runs"][0]["config"]["context"] = [{"path": "src/x.py", "start": 1, "end": 1, "text": "\U0001f600" * 8192}]
        self.assertEqual(first_error(r).code, "span.unknown-path")  # shape accepted 8,192 code points
        r["runs"][0]["config"]["context"][0]["text"] = "\U0001f600" * 8193
        e = first_error(r)
        self.assertEqual((e.code, e.path), ("schema.string-length", "/runs/0/config/context/0/text"))
        r["runs"][0]["config"]["context"][0]["text"] = "\U000000e9" * 8192  # 16,384 bytes, 8,192 code points
        self.assertEqual(first_error(r).code, "span.unknown-path")

    def test_unknown_field_is_reported_at_parent_without_echoing_the_key(self) -> None:
        r = example("challenge")
        r["SECRET-sk-live-123"] = "SECRET-VALUE-456"
        e = first_error(r)
        self.assertEqual((e.code, e.path), ("schema.unknown-field", ""))
        self.assertNotIn("SECRET", repr(validate_report_value(r, REGISTRY)))

    def test_errors_never_echo_submitted_values(self) -> None:
        r = example("challenge")
        r["runs"][0]["id"] = "SECRET-bad id!"
        r["runs"][0]["events"][0]["id"] = "SECRET-also bad"
        r["schema"] = "SECRET-version"
        result = validate_report_value(r, REGISTRY)
        self.assertFalse(result.ok)
        self.assertNotIn("SECRET", repr(result))

    def test_error_cap_and_truncated_flag(self) -> None:
        r = example("challenge")
        r["checks"] = [{} for _ in range(30)]
        result = validate_report_value(r, REGISTRY)
        self.assertFalse(result.ok)
        self.assertEqual(len(result.errors), MAX_ERRORS)
        self.assertTrue(result.truncated)
        r["checks"] = [{} for _ in range(3)]
        result = validate_report_value(r, REGISTRY)
        self.assertEqual(len(result.errors), 15)
        self.assertFalse(result.truncated)
        for e in result.errors:
            self.assertEqual(e.message, ERROR_MESSAGES[e.code])

    def test_tool_args_form_is_chosen_by_member_set(self) -> None:
        # TypeScript joins sorted member names with "," and switches on the string, so a
        # single member literally named "path,query" aliases the {path, query} form there.
        # The member-set rule has no such alias: this is an unknown shape.
        r = example("challenge")
        r["runs"][0]["events"][1]["toolRequests"][0]["args"] = {"path,query": "x"}
        e = first_error(r)
        self.assertEqual((e.code, e.path), ("tool.args-shape", "/runs/0/events/1/toolRequests/0/args"))

    def test_unsafe_names_stay_data_and_nothing_is_invoked(self) -> None:
        r = example("challenge")
        r["runs"][0]["events"][1]["toolRequests"][0]["name"] = "__import__('os').system"
        self.assertEqual(first_error(r).code, "schema.pattern")  # only identifier-shaped names are data


class Validation(unittest.TestCase):
    def test_result_object_for_invalid_bytes(self) -> None:
        result = validate_report(b"[1,]", REGISTRY)
        self.assertFalse(result.ok)
        self.assertIsNone(result.report)
        self.assertEqual([(e.code, e.path) for e in result.errors], [("json.syntax", "")])
        self.assertIsInstance(result.errors[0].offset, int)
        with self.assertRaises(ValueError):
            result.fingerprint()

    def test_stage_order_stops_at_first_failing_stage(self) -> None:
        r = example("challenge")
        r["runs"][0]["events"][0]["seq"] = 99  # ledger fault
        r["versions"]["curriculum"] = "nope.1"  # content fault
        self.assertEqual(first_error(r).code, "content.unknown-version")
        r["reportId"] = "bad id"  # shape fault outranks both
        self.assertEqual(first_error(r).code, "schema.pattern")

    def test_valid_report_is_not_mutated(self) -> None:
        r = example("challenge")
        before = copy.deepcopy(r)
        self.assertTrue(validate_report_value(r, REGISTRY).ok)
        self.assertEqual(r, before)

    def test_accepts_bytearray_and_memoryview(self) -> None:
        data = (EXAMPLES / "p1.json").read_bytes()
        for wrapped in (bytearray(data), memoryview(data)):
            self.assertEqual(validate_report(wrapped, REGISTRY).fingerprint().sha256, EXAMPLE_SHA256["p1"])


class PrivateValueLevel(unittest.TestCase):
    """The value-level function is internal and must answer with errors, never exceptions."""

    def test_not_part_of_the_public_api(self) -> None:
        import agentverse_learning.report as pkg

        self.assertFalse(hasattr(pkg, "validate_report_value"))
        self.assertNotIn("validate_report_value", pkg.__all__)
        self.assertNotIn("_validate_report_value", pkg.__all__)

    def test_non_integers_are_schema_type(self) -> None:
        for bad in (1.5, 3.0, float("nan"), float("inf"), float("-inf"), -0.0, 2**53, -(2**53), 10**400, True):
            with self.subTest(bad=repr(bad)[:30]):
                r = example("challenge")
                r["runs"][0]["events"][0]["seq"] = bad
                e = first_error(r)
                self.assertEqual((e.code, e.path), ("schema.type", "/runs/0/events/0/seq"))
        r = example("challenge")
        r["runs"][0]["events"][0]["atMs"] = -5
        self.assertEqual(first_error(r).code, "schema.integer-range")

    def test_lone_surrogate_in_a_string_field(self) -> None:
        bad = "a" + chr(0xD800) + "b"
        r = example("challenge")
        r["runs"][0]["config"]["context"] = [{"path": bad, "start": 1, "end": 1, "text": "x"}]
        e = first_error(r)
        self.assertEqual((e.code, e.path), ("json.lone-surrogate", "/runs/0/config/context/0/path"))
        self.assertNotIn(bad, repr(validate_report_value(r, REGISTRY)))
        r = example("challenge")
        r["reportId"] = bad  # identifiers use the pattern, not the string check
        self.assertEqual(first_error(r).code, "schema.pattern")

    def test_never_raises_on_hostile_json_shaped_values(self) -> None:
        deep: object = []
        for _ in range(5000):
            deep = [deep]
        hostile = [None, True, 0, 1.5, float("nan"), "", "x", [], {}, [[]], {"a": 1}, deep, {"schema": deep}, {"schema": "agentverse.learning-report/1", "runs": deep},
                   {1: 2}, (1, 2), {"schema": "agentverse.learning-report/1", "runs": [deep], "checks": {}, "labs": 5}, b"bytes", object()]
        for value in hostile:
            with self.subTest(value=type(value).__name__):
                result = validate_report_value(value, REGISTRY)
                self.assertFalse(result.ok)
                self.assertLessEqual(len(result.errors), MAX_ERRORS)
                for e in result.errors:
                    self.assertEqual(e.message, ERROR_MESSAGES[e.code])


class LedgerFailFast(unittest.TestCase):
    def test_one_error_per_run_in_documented_order(self) -> None:
        r = example("p1")
        a, b = r["runs"][0]["events"], r["runs"][1]["events"]
        a[0]["seq"] = 7  # first failing check of run 0 (and later events also wrong)
        a[1]["atMs"] = 999_999
        b[1]["seq"] = 9
        result = validate_report_value(r, REGISTRY)
        self.assertEqual([(e.code, e.path) for e in result.errors], [("ledger.seq", "/runs/0/events/0/seq"), ("ledger.seq", "/runs/1/events/1/seq")])

    def test_reserved_id_then_duplicate_id_order(self) -> None:
        r = example("challenge")
        events = r["runs"][0]["events"]
        events[1]["id"] = "context"
        events[2]["id"] = events[0]["id"]
        self.assertEqual([e.code for e in validate_report_value(r, REGISTRY).errors], ["ledger.reserved-id"])

    def test_missing_stop_is_reported_at_the_events_array(self) -> None:
        r = example("challenge")
        r["runs"][0]["events"].pop()
        e = first_error(r)
        self.assertEqual((e.code, e.path), ("ledger.missing-stop", "/runs/0/events"))


class PathsAndScopes(unittest.TestCase):
    def tool_events(self, name: str):
        r = example("challenge")
        run = r["runs"][0]
        for e in run["events"]:
            if e["type"] == "model.response":
                for t in e["toolRequests"]:
                    if t["name"] == name:
                        return r, run, e, t
        raise AssertionError(name)

    def result_for(self, run: dict, request_id: str) -> dict:
        return next(e for e in run["events"] if e["type"] == "tool.result" and e["requestId"] == request_id)

    @staticmethod
    def path_of(report: dict, run: dict, event: dict) -> str:
        return "/runs/%d/events/%d" % (report["runs"].index(run), run["events"].index(event))

    def test_non_canonical_list_scope_is_invalid_and_never_normalized(self) -> None:
        for scope in ("./", "src/", "/etc/passwd", "../x", "tests//x", "TESTS", "nope", "tasks.py"):
            with self.subTest(scope=scope):
                r, run, _, t = self.tool_events("list_files")
                res = self.result_for(run, t["id"])
                self.assertEqual(res["decision"], "allowed")
                t["args"] = {"path": scope}
                e = first_error(r)
                self.assertEqual((e.code, e.path), ("result.scope-invalid", self.path_of(r, run, res) + "/decision"))

    def test_scope_is_checked_before_data_rules_and_root_is_dot(self) -> None:
        r, run, _, t = self.tool_events("list_files")
        res = self.result_for(run, t["id"])
        t["args"] = {"path": "."}
        self.assertTrue(validate_report_value(r, REGISTRY).ok)
        # Same request, an empty-looking but non-canonical scope AND a data-shape fault:
        # the scope fault is the one reported.
        t["args"] = {"path": "./"}
        res["spans"] = []
        self.assertEqual(first_error(r).code, "result.scope-invalid")

    def test_denied_result_with_invalid_scope_only_needs_no_data(self) -> None:
        r, run, _, t = self.tool_events("list_files")
        res = self.result_for(run, t["id"])
        t["args"] = {"path": "../x"}
        res["decision"], res["paths"] = "denied", []
        e = first_error(r)
        self.assertNotEqual(e.code, "result.scope-invalid")  # denial needs no valid scope

    def test_unknown_tool_reason_on_a_registered_name_is_args_shape(self) -> None:
        r, _, _, t = self.tool_events("read_file")
        t["args"] = {"kind": "malformed", "reason": "unknown-tool"}
        e = first_error(r)
        self.assertEqual(e.code, "tool.args-shape")


class Registry(unittest.TestCase):
    def good(self) -> dict:
        return json.loads((REPO_ROOT / "shared" / "learning" / "report" / "conformance" / "registry.json").read_text(encoding="utf-8"))

    def test_wrong_shapes_raise_instead_of_being_coerced(self) -> None:
        from agentverse_learning.report import ContentRegistry

        ContentRegistry.from_dict(self.good())
        mutations = [
            lambda d: d.__setitem__("curriculum", "unit1.prototype.1"),  # tuple() would split it
            lambda d: d.__setitem__("exercise", [1]),
            lambda d: d.__setitem__("forbiddenMarkers", None),
            lambda d: d.pop("providerProfiles"),
            lambda d: d["fixtures"]["task-list.prototype.1"].__setitem__("synthetic", "false"),  # bool() would be True
            lambda d: d["fixtures"]["task-list.prototype.1"].__setitem__("files", {"a.py": "abc"}),  # tuple() would split it
            lambda d: d["fixtures"]["task-list.prototype.1"].__setitem__("tasks", {"a": 1}),
            lambda d: d.__setitem__("fixtures", []),
        ]
        for i, mutate in enumerate(mutations):
            with self.subTest(i=i):
                d = self.good()
                mutate(d)
                with self.assertRaises(TypeError):
                    ContentRegistry.from_dict(d)

    def test_directories_are_proper_slash_boundary_prefixes(self) -> None:
        from agentverse_learning.report import FixtureManifest

        f = FixtureManifest("x", False, {}, {}, {"a.py": (), "src/b.py": (), "src/deep/c.py": (), "/lead/d.py": ()})
        self.assertEqual(f.directories, frozenset({"src", "src/deep"}))


class BufferInput(unittest.TestCase):
    def test_size_counts_bytes_not_items(self) -> None:
        import array

        wide = array.array("I", [0x20202020] * (65_536 + 1))  # 262,148 bytes in 65,537 items
        self.assertEqual(parse_json_bytes(memoryview(wide)).fault.code, "input.too-large")
        ok = array.array("I", [0x20202020] * 65_535)
        self.assertEqual(parse_json_bytes(memoryview(ok)).fault.code, "json.syntax")  # accepted by size, blank document

    def test_other_types_are_rejected(self) -> None:
        for bad in ("[]", [1], 5, None):
            with self.assertRaises(TypeError):
                parse_json_bytes(bad)  # type: ignore[arg-type]


if __name__ == "__main__":
    unittest.main()
