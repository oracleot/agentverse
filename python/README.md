# agentverse_learning (Python)

Standard-library-only Python (3.10+) implementation of the structural half of the
`agentverse.learning-report/1` contract from
[`docs/learning/report-replay-contract.md`](../docs/learning/report-replay-contract.md):
a strict bounded JSON parser, closed-record validation, canonical bytes
(`agentverse.canonical-json/1`) and SHA-256 content fingerprints. It mirrors the
TypeScript reference in `shared/learning/report/` rule for rule and is held to it by the
shared language-neutral conformance vectors.

## What it is and is not

- It decides whether a submission is a **structurally valid, learner-supplied
  declaration** and produces its canonical bytes and fingerprint.
- It does **not** judge learning adequacy (LU-05), publish or deduplicate imports
  (LU-06/LU-03), export reports (LU-08) or render replays (LU-13).
- Structural validity never means a tool, provider or lab ran. The code never executes
  anything named in a report, opens files it names, or touches the network. Tool names
  are data.

## Use

```python
from agentverse_learning.report import load_registry, validate_report

registry = load_registry("shared/learning/report/conformance/registry.json")  # demonstration IDs
result = validate_report(raw_bytes, registry)       # bytes in; never str
if result.ok:
    result.report                                   # parsed, validated dict
    fp = result.fingerprint()                       # canonicalization, sha256, canonical_bytes
else:
    for e in result.errors:                         # at most 20; result.truncated says more were dropped
        print(e.code, e.path, e.message)            # static message; path from schema names and indexes only
```

`validate_report(bytes, registry)` is the only public validation entry, exactly as in
the TypeScript package. The value-level function is private (`validate._validate_report_value`,
not in `__all__`, used by tests): a value that did not come through the byte parser has
skipped the size, BOM, UTF-8, duplicate-member, number-spelling and surrogate guarantees.
It still never raises; it returns bounded errors. `parse_json_bytes` /
`parse_json_text` expose the strict parser; `canonical_json`,
`canonical_bytes` and `fingerprint` expose the canonicalizer. The caller supplies the
`ContentRegistry`; nothing about releases is hard-coded.

Stages run in the contract's order (input, json, shape, content, ledger, relations) and
stop at the first stage that finds a problem. Errors are never echoed from the
submission: not values, not even unknown field names. The ledger stage is fail-fast:
at most one error per run, the first failing check in the contract's "Ledger check
order" (`report/ledger.py` follows it statement for statement). Paths in requests,
spans and listings are fixture-relative canonical paths with the root spelled `.`
(`report/paths.py`); an invalid request scope with an `allowed` or `truncated` result is
`result.scope-invalid`, checked before the data rules.

## Notes for maintainers

- The parser is hand-written. `json.loads` accepts `NaN`, `Infinity`, duplicate members,
  lone surrogate escapes, `-0`, `1.0`, `1e2` and arbitrary-size integers, none of which
  the contract allows, and it reports exceptions rather than stable codes. Nesting is
  checked before descending, so hostile input cannot reach `RecursionError`. Digit
  strings are length-checked before `int()` is called.
- `bool` is an `int` in Python; integer checks exclude it, and also floats (NaN,
  Infinity, `-0.0`, `3.0`) and integers outside the safe range, all as `schema.type`.
  Strings holding a surrogate code point are `json.lone-surrogate` at their path. A
  Python `str` cannot hold a *paired* surrogate as two characters, so the "paired"
  case the TypeScript check accepts cannot arise; both are unreachable from bytes. Patterns use `fullmatch` (not
  `$`, which accepts a trailing newline) and `[0-9]` classes (not `\d`).
- Lengths are `len()` of `str`, i.e. Unicode code points, as the contract says.
- Object keys are sorted by UTF-16 code unit, like the TypeScript reference. Report keys
  are fixed ASCII, so this equals code-point order and `json.dumps(sort_keys=True)`; the
  orders differ only for arbitrary json-stage keys mixing non-BMP characters with
  U+E000-U+FFFF.
- Tool-argument forms are selected by the exact member set, as in the TypeScript
  version (a lone member named `"path,query"` is `tool.args-shape` in both).
  `reason: "unknown-tool"` on a registered tool name is `tool.args-shape`.
- `ContentRegistry.from_dict` type-checks its input and raises `TypeError` instead of
  coercing (`bool("false")`, `tuple("abc")`).
- `parse_json_bytes` accepts `bytes`, `bytearray` and `memoryview` only, and measures
  size with `memoryview.nbytes`.

## Run the tests

From the repository root:

```sh
python3 -I -B -m unittest discover -s python/tests -t python
```

`npm test` runs the same command through `scripts/learning-report-python.test.mjs`
(skipped with a message when `python3` is missing or older than 3.10; it also fails if
fewer than 40 Python tests ran, so "Ran 0 tests" cannot pass). The suite loads
`shared/learning/report/conformance/vectors.json` and `registry.json`, asserts every
vector (ok, code, path, canonical text, SHA-256, canonical byte count), checks that the
error-code registry equals the vectors' `errorCodes` and the static messages in
`shared/learning/report/errors.ts`, and adds Python-specific tests (big integers,
`NaN`/`Infinity`, deep nesting, `bool`/`int`/float, trailing-newline identifiers,
code-point lengths, fail-fast ledger order, path scopes, registry typing, the five
example report hashes). Regenerate vectors with the TypeScript
generator, never by hand. The `{json}` inputs are serialized like `JSON.stringify`
(compact, raw non-ASCII, lone surrogates as escapes); the one residual difference is
number spelling for floats, so the test refuses any float in a `{json}` input (the file
has none; integers print identically). The independent `json.dumps` recipe orders keys by
UTF-16 code unit, which the json-stage vectors `canon-key-order-utf16` and
`canon-key-order-mixed` pin.
