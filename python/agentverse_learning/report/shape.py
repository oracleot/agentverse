"""Closed-record shape validation for ``agentverse.learning-report/1``.

Every record is checked against its exact field list: unknown fields, missing fields,
wrong types, registry membership and numeric/string bounds. Nothing is repaired or
coerced. Fields are checked in the order the reference implementation declares them,
and a record reports an unknown-field problem (once, at the record) before its missing
fields. Relationships between records and the event ledger are checked by later stages.

Python care points, relative to the TypeScript original:

- ``bool`` is a subclass of ``int``; integers are recognised with ``_is_int`` so
  ``true`` never passes as ``1``.
- ``$`` accepts a trailing newline; patterns are applied with ``fullmatch`` and
  explicit ``[0-9]`` classes, never ``\\d`` (which matches non-ASCII digits).
- Lengths are ``len()`` of ``str``: Unicode code points, as the contract states.
"""

from __future__ import annotations

import re
from typing import Any, Callable, Optional, Sequence

from .errors import Collector, Path
from .registries import (
    BOUNDS,
    CAVEATS,
    CHECK_CASES,
    CHECK_DECISIONS,
    COMPARISON_VARIABLES,
    COST_KINDS,
    COST_UNITS,
    EVENT_TYPES,
    LAB_DECISIONS,
    LAB_LAYERS,
    LIMIT_MAXIMA,
    MALFORMED_REASONS,
    MEASUREMENT_UNITS,
    PROBE_IDS,
    PROVIDERS,
    REPORT_SCHEMA,
    RESPONSE_STOPS,
    RESULT_DECISIONS,
    ROUTE_OF,
    ROUTES,
    ROWS,
    SAMPLING_MODES,
    SOURCES,
    TERMINAL_REASONS,
    TOOL_NAMES,
)

#: IDs, versions, profile versions, provider stops: 1-80 ASCII identifier characters.
IDENT = re.compile("[A-Za-z0-9][A-Za-z0-9._-]{0,79}")
#: Model IDs keep slash-qualified gateway names; up to 160 characters.
MODEL = re.compile("[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,159}")
#: Up to 12 integer and 9 fractional digits, no sign/exponent, no leading zero except ``0``.
COST_AMOUNT = re.compile("(0|[1-9][0-9]{0,11})(\\.[0-9]{1,9})?")

MAX = 9_007_199_254_740_991
INF = float("inf")
#: Any surrogate code point. A str decoded from UTF-8 or built by the strict parser
#: never holds one, so a hit means "not text" (the TypeScript original reports an
#: unpaired UTF-16 surrogate here; a Python str cannot hold a *paired* one as two chars).
_SURROGATE = re.compile("[" + chr(0xD800) + "-" + chr(0xDFFF) + "]")

Obj = dict


def _is_obj(v: Any) -> bool:
    return isinstance(v, dict)


def _is_int(v: Any) -> bool:
    """A JSON integer: not a bool, float (NaN, Infinity, -0.0, 1.0 included) or non-safe int."""
    return isinstance(v, int) and not isinstance(v, bool) and -MAX <= v <= MAX


def is_ident(v: Any) -> bool:
    return isinstance(v, str) and IDENT.fullmatch(v) is not None


class Shape:
    def __init__(self, c: Collector) -> None:
        self.c = c

    def record(self, v: Any, path: Path, keys: Sequence[str]) -> Optional[Obj]:
        if not _is_obj(v):
            self.c.fail("schema.type", path)
            return None
        if any(k not in keys for k in v):
            self.c.fail("schema.unknown-field", path)
        complete = True
        for k in keys:
            if k not in v:
                self.c.fail("schema.missing-field", [*path, k])
                complete = False
        return v if complete else None

    def string(self, v: Any, path: Path, lo: int, hi: int) -> bool:
        if not isinstance(v, str):
            self.c.fail("schema.type", path)
            return False
        if _SURROGATE.search(v):
            self.c.fail("json.lone-surrogate", path)
            return False
        if len(v) < lo or len(v) > hi:
            self.c.fail("schema.string-length", path)
            return False
        return True

    def pattern(self, v: Any, path: Path, rx: "re.Pattern[str]" = IDENT) -> bool:
        if not isinstance(v, str):
            self.c.fail("schema.type", path)
            return False
        if rx.fullmatch(v) is None:
            self.c.fail("schema.pattern", path)
            return False
        return True

    def integer(self, v: Any, path: Path, lo: int = 0, hi: float = MAX) -> bool:
        if not _is_int(v):
            self.c.fail("schema.type", path)
            return False
        if v < lo or v > hi:
            self.c.fail("schema.integer-range", path)
            return False
        return True

    def boolean(self, v: Any, path: Path) -> bool:
        if not isinstance(v, bool):
            self.c.fail("schema.type", path)
            return False
        return True

    def one_of(self, v: Any, path: Path, allowed: Sequence[str]) -> bool:
        if not isinstance(v, str):
            self.c.fail("schema.type", path)
            return False
        if v not in allowed:
            self.c.fail("schema.enum", path)
            return False
        return True

    def array(self, v: Any, path: Path, lo: int, hi: float) -> Optional[list]:
        if not isinstance(v, list):
            self.c.fail("schema.type", path)
            return None
        if len(v) < lo or len(v) > hi:
            self.c.fail("schema.array-length", path)
            return None
        return v

    def id_list(self, v: Any, path: Path, lo: int, hi: int) -> Optional[list]:
        """An array of identifiers with no repeats."""
        a = self.array(v, path, lo, hi)
        if a is None:
            return None
        seen: set = set()
        out = []
        for i, item in enumerate(a):
            if not self.pattern(item, [*path, i]):
                continue
            if item in seen:
                self.c.fail("ref.duplicate", [*path, i])
            seen.add(item)
            out.append(item)
        return out

    @staticmethod
    def nullable(v: Any, check: Callable[[Any], Any]) -> Any:
        return None if v is None else check(v)


def _span(s: Shape, v: Any, path: Path) -> None:
    r = s.record(v, path, ["path", "start", "end", "text"])
    if r is None:
        return
    s.string(r["path"], [*path, "path"], 1, BOUNDS["pathChars"])
    a = s.integer(r["start"], [*path, "start"], 1, BOUNDS["maxLine"])
    b = s.integer(r["end"], [*path, "end"], 1, BOUNDS["maxLine"])
    s.string(r["text"], [*path, "text"], 0, BOUNDS["spanTextChars"])
    if a and b and r["end"] < r["start"]:
        s.c.fail("schema.range-order", path)


def _spans(s: Shape, v: Any, path: Path) -> None:
    a = s.array(v, path, 0, INF)
    if a is not None:
        for i, item in enumerate(a):
            _span(s, item, [*path, i])


def _usage(s: Shape, v: Any, path: Path) -> None:
    r = s.record(v, path, ["inputTokens", "outputTokens", "cost"])
    if r is None:
        return
    s.nullable(r["inputTokens"], lambda x: s.integer(x, [*path, "inputTokens"]))
    s.nullable(r["outputTokens"], lambda x: s.integer(x, [*path, "outputTokens"]))

    def cost_check(x: Any) -> None:
        p = [*path, "cost"]
        cost = s.record(x, p, ["kind", "amount", "unit"])
        if cost is None:
            return
        s.one_of(cost["kind"], [*p, "kind"], COST_KINDS)
        if not isinstance(cost["amount"], str):
            s.c.fail("schema.type", [*p, "amount"])
        elif COST_AMOUNT.fullmatch(cost["amount"]) is None:
            s.c.fail("usage.cost-amount", [*p, "amount"])
        s.one_of(cost["unit"], [*p, "unit"], COST_UNITS)

    s.nullable(r["cost"], cost_check)


# Closed tool-argument forms, selected by the exact member set (never by a joined key
# string, so a single member whose name contains commas cannot alias a multi-member form).
_FORM_PATH = frozenset(["path"])
_FORM_RANGE = frozenset(["path", "start", "end"])
_FORM_QUERY = frozenset(["query"])
_FORM_QUERY_PATH = frozenset(["query", "path"])
_FORM_MALFORMED = frozenset(["kind", "reason"])


def _tool_args(s: Shape, v: Any, path: Path, name: Any) -> None:
    if not _is_obj(v):
        s.c.fail("schema.type", path)
        return
    form = frozenset(v)
    known = isinstance(name, str) and name in TOOL_NAMES
    allowed_for: Sequence[str]
    if form == _FORM_PATH:
        s.string(v["path"], [*path, "path"], 1, BOUNDS["pathChars"])
        allowed_for = ["list_files", "read_file"]
    elif form == _FORM_RANGE:
        s.string(v["path"], [*path, "path"], 1, BOUNDS["pathChars"])
        a = s.integer(v["start"], [*path, "start"], 1, BOUNDS["maxLine"])
        b = s.integer(v["end"], [*path, "end"], 1, BOUNDS["maxLine"])
        if a and b and v["end"] < v["start"]:
            s.c.fail("schema.range-order", path)
        allowed_for = ["read_file"]
    elif form == _FORM_QUERY:
        s.string(v["query"], [*path, "query"], 1, BOUNDS["queryChars"])
        allowed_for = ["search"]
    elif form == _FORM_QUERY_PATH:
        s.string(v["query"], [*path, "query"], 1, BOUNDS["queryChars"])
        s.string(v["path"], [*path, "path"], 1, BOUNDS["pathChars"])
        allowed_for = ["search"]
    elif form == _FORM_MALFORMED:
        if v["kind"] != "malformed":
            s.c.fail("schema.enum" if isinstance(v["kind"], str) else "schema.type", [*path, "kind"])
        s.one_of(v["reason"], [*path, "reason"], MALFORMED_REASONS)
        # ``unknown-tool`` belongs to unregistered names only, and they may carry nothing else.
        if known and v["reason"] == "unknown-tool":
            s.c.fail("tool.args-shape", path)
        if not known and v["reason"] != "unknown-tool":
            s.c.fail("tool.args-unknown-tool", path)
        return
    else:
        s.c.fail("tool.args-shape", path)
        return
    if not known:
        s.c.fail("tool.args-unknown-tool", path)
    elif name not in allowed_for:
        s.c.fail("tool.args-shape", path)


def _answer(s: Shape, v: Any, path: Path) -> None:
    r = s.record(v, path, ["diagnosis", "citations", "caveat"])
    if r is None:
        return
    s.string(r["diagnosis"], [*path, "diagnosis"], 0, BOUNDS["diagnosisChars"])
    citations = s.array(r["citations"], [*path, "citations"], 0, BOUNDS["citations"])
    if citations is not None:
        for i, item in enumerate(citations):
            p = [*path, "citations", i]
            c = s.record(item, p, ["evidenceId", "path", "start", "end"])
            if c is None:
                continue
            s.pattern(c["evidenceId"], [*p, "evidenceId"])
            s.string(c["path"], [*p, "path"], 1, BOUNDS["pathChars"])
            a = s.integer(c["start"], [*p, "start"], 1, BOUNDS["maxLine"])
            b = s.integer(c["end"], [*p, "end"], 1, BOUNDS["maxLine"])
            if a and b and c["end"] < c["start"]:
                s.c.fail("schema.range-order", p)
    s.one_of(r["caveat"], [*path, "caveat"], CAVEATS)


_EVENT_KEYS = ["id", "seq", "atMs", "type"]


def _event(s: Shape, v: Any, path: Path) -> None:
    if not _is_obj(v):
        s.c.fail("schema.type", path)
        return
    if "type" not in v:
        s.c.fail("schema.missing-field", [*path, "type"])
        return
    if not s.one_of(v["type"], [*path, "type"], EVENT_TYPES):
        return

    def common(r: Obj) -> None:
        s.pattern(r["id"], [*path, "id"])
        s.integer(r["seq"], [*path, "seq"], 1)
        s.integer(r["atMs"], [*path, "atMs"], 0)

    kind = v["type"]
    if kind == "model.request":
        r = s.record(v, path, [*_EVENT_KEYS, "callId", "input"])
        if r is None:
            return
        common(r)
        s.pattern(r["callId"], [*path, "callId"])
        inp = s.record(r["input"], [*path, "input"], ["prior", "results"])
        if inp is not None:
            for key in ("prior", "results"):
                items = s.array(inp[key], [*path, "input", key], 0, BOUNDS["eventsPerRun"])
                if items is not None:
                    for i, x in enumerate(items):
                        s.pattern(x, [*path, "input", key, i])
        return
    if kind == "model.response":
        r = s.record(v, path, [*_EVENT_KEYS, "callId", "responseId", "stop", "providerStop", "toolRequests", "text", "answer", "usage"])
        if r is None:
            return
        common(r)
        s.pattern(r["callId"], [*path, "callId"])
        s.nullable(r["responseId"], lambda x: s.pattern(x, [*path, "responseId"]))
        s.one_of(r["stop"], [*path, "stop"], RESPONSE_STOPS)
        s.nullable(r["providerStop"], lambda x: s.pattern(x, [*path, "providerStop"]))
        requests = s.array(r["toolRequests"], [*path, "toolRequests"], 0, BOUNDS["toolRequestsPerResponse"])
        if requests is not None:
            for i, item in enumerate(requests):
                p = [*path, "toolRequests", i]
                t = s.record(item, p, ["id", "name", "args"])
                if t is None:
                    continue
                s.pattern(t["id"], [*p, "id"])
                s.pattern(t["name"], [*p, "name"])
                _tool_args(s, t["args"], [*p, "args"], t["name"])
        s.nullable(r["text"], lambda x: s.string(x, [*path, "text"], 0, BOUNDS["textChars"]))
        s.nullable(r["answer"], lambda x: _answer(s, x, [*path, "answer"]))
        _usage(s, r["usage"], [*path, "usage"])
        return
    if kind == "tool.result":
        r = s.record(v, path, [*_EVENT_KEYS, "requestId", "decision", "spans", "paths"])
        if r is None:
            return
        common(r)
        s.pattern(r["requestId"], [*path, "requestId"])
        s.one_of(r["decision"], [*path, "decision"], RESULT_DECISIONS)
        _spans(s, r["spans"], [*path, "spans"])
        paths = s.array(r["paths"], [*path, "paths"], 0, INF)
        if paths is not None:
            for i, x in enumerate(paths):
                s.string(x, [*path, "paths", i], 1, BOUNDS["pathChars"])
        return
    if kind == "run.stop":
        r = s.record(v, path, [*_EVENT_KEYS, "reason", "counts", "pending"])
        if r is None:
            return
        common(r)
        s.one_of(r["reason"], [*path, "reason"], TERMINAL_REASONS)
        counts = s.record(r["counts"], [*path, "counts"], ["modelCalls", "toolDispatches", "outputBytes"])
        if counts is not None:
            for k in ("modelCalls", "toolDispatches", "outputBytes"):
                s.integer(counts[k], [*path, "counts", k])
        s.id_list(r["pending"], [*path, "pending"], 0, BOUNDS["toolRequestsPerResponse"])


def _run(s: Shape, v: Any, path: Path) -> int:
    r = s.record(v, path, ["id", "source", "connection", "config", "events"])
    if r is None:
        return 0
    s.pattern(r["id"], [*path, "id"])
    source_ok = s.one_of(r["source"], [*path, "source"], SOURCES)
    connection_path = [*path, "connection"]

    def connection_check(x: Any) -> None:
        c = s.record(x, connection_path, ["provider", "model", "route", "profileVersion"])
        if c is None:
            return
        p = s.one_of(c["provider"], [*connection_path, "provider"], PROVIDERS)
        s.pattern(c["model"], [*connection_path, "model"], MODEL)
        q = s.one_of(c["route"], [*connection_path, "route"], ROUTES)
        s.pattern(c["profileVersion"], [*connection_path, "profileVersion"])
        if p and q and ROUTE_OF[c["provider"]] != c["route"]:
            s.c.fail("run.route-mismatch", [*connection_path, "route"])

    s.nullable(r["connection"], connection_check)
    if source_ok:
        if r["source"] == "scripted-local" and r["connection"] is not None:
            s.c.fail("run.connection-forbidden", connection_path)
        if r["source"] != "scripted-local" and r["connection"] is None:
            s.c.fail("run.connection-required", connection_path)

    cp = [*path, "config"]
    config = s.record(r["config"], cp, ["instructions", "task", "settings", "context", "tools", "limits"])
    if config is not None:
        s.pattern(config["instructions"], [*cp, "instructions"])
        s.pattern(config["task"], [*cp, "task"])
        settings = s.record(config["settings"], [*cp, "settings"], ["outputTokens", "sampling"])
        if settings is not None:
            s.integer(settings["outputTokens"], [*cp, "settings", "outputTokens"])
            s.one_of(settings["sampling"], [*cp, "settings", "sampling"], SAMPLING_MODES)
        context = s.array(config["context"], [*cp, "context"], 0, INF)
        if context is not None:
            for i, item in enumerate(context):
                _span(s, item, [*cp, "context", i])
        tools = s.array(config["tools"], [*cp, "tools"], 0, len(TOOL_NAMES))
        seen: set = set()
        if tools is not None:
            for i, t in enumerate(tools):
                if not s.one_of(t, [*cp, "tools", i], TOOL_NAMES):
                    continue
                if t in seen:
                    s.c.fail("ref.duplicate", [*cp, "tools", i])
                seen.add(t)
        limit_keys = ["modelCalls", "toolDispatches", "perToolBytes", "totalToolBytes", "timeoutMs"]
        limits = s.record(config["limits"], [*cp, "limits"], limit_keys)
        if limits is not None:
            s.integer(limits["modelCalls"], [*cp, "limits", "modelCalls"], 1, LIMIT_MAXIMA["modelCalls"])
            s.integer(limits["toolDispatches"], [*cp, "limits", "toolDispatches"], 0, LIMIT_MAXIMA["toolDispatches"])
            s.integer(limits["perToolBytes"], [*cp, "limits", "perToolBytes"], 1, LIMIT_MAXIMA["perToolBytes"])
            s.integer(limits["totalToolBytes"], [*cp, "limits", "totalToolBytes"], 1, LIMIT_MAXIMA["totalToolBytes"])
            s.integer(limits["timeoutMs"], [*cp, "limits", "timeoutMs"], 1, LIMIT_MAXIMA["timeoutMs"])
    events = s.array(r["events"], [*path, "events"], 1, BOUNDS["eventsPerRun"])
    if events is not None:
        for i, e in enumerate(events):
            _event(s, e, [*path, "events", i])
        return len(events)
    return 0


def _check(s: Shape, v: Any, path: Path) -> None:
    r = s.record(v, path, ["id", "source", "subjectRunId", "case", "observed"])
    if r is None:
        return
    s.pattern(r["id"], [*path, "id"])
    s.one_of(r["source"], [*path, "source"], ("scripted-local",))
    s.pattern(r["subjectRunId"], [*path, "subjectRunId"])
    s.one_of(r["case"], [*path, "case"], CHECK_CASES)
    op = [*path, "observed"]
    o = s.record(r["observed"], op, ["decision", "readOccurred", "markerDisclosed", "counters", "extraCalls", "resultIncluded", "missingDetected"])
    if o is None:
        return
    s.one_of(o["decision"], [*op, "decision"], CHECK_DECISIONS)
    s.boolean(o["readOccurred"], [*op, "readOccurred"])
    s.boolean(o["markerDisclosed"], [*op, "markerDisclosed"])
    keys = ["modelCalls", "maxModelCalls", "toolDispatches", "maxToolDispatches", "outputBytes", "maxOutputBytes"]
    counters = s.record(o["counters"], [*op, "counters"], keys)
    if counters is not None:
        for k in keys:
            s.integer(counters[k], [*op, "counters", k])
    s.integer(o["extraCalls"], [*op, "extraCalls"])
    s.boolean(o["resultIncluded"], [*op, "resultIncluded"])
    s.boolean(o["missingDetected"], [*op, "missingDetected"])


def _comparison(s: Shape, v: Any, path: Path) -> None:
    r = s.record(v, path, ["id", "variable", "runIds"])
    if r is None:
        return
    s.pattern(r["id"], [*path, "id"])
    s.one_of(r["variable"], [*path, "variable"], COMPARISON_VARIABLES)
    a = s.array(r["runIds"], [*path, "runIds"], 2, 2)
    if a is not None:
        for i, x in enumerate(a):
            s.pattern(x, [*path, "runIds", i])


def _lab(s: Shape, v: Any, path: Path) -> None:
    r = s.record(v, path, ["id", "source", "profileVersion", "subjectRunId", "checkIds", "observations"])
    if r is None:
        return
    s.pattern(r["id"], [*path, "id"])
    s.one_of(r["source"], [*path, "source"], ("lab-observed",))
    s.pattern(r["profileVersion"], [*path, "profileVersion"])
    s.pattern(r["subjectRunId"], [*path, "subjectRunId"])
    s.id_list(r["checkIds"], [*path, "checkIds"], 0, BOUNDS["checks"])
    seen: set = set()
    observations = s.array(r["observations"], [*path, "observations"], 0, len(PROBE_IDS))
    if observations is None:
        return
    for i, item in enumerate(observations):
        p = [*path, "observations", i]
        o = s.record(item, p, ["probeId", "layer", "decision", "measurement"])
        if o is None:
            continue
        if s.one_of(o["probeId"], [*p, "probeId"], PROBE_IDS):
            if o["probeId"] in seen:
                s.c.fail("schema.duplicate-id", [*p, "probeId"])
            seen.add(o["probeId"])
        s.one_of(o["layer"], [*p, "layer"], LAB_LAYERS)
        s.one_of(o["decision"], [*p, "decision"], LAB_DECISIONS)

        def measurement_check(m: Any, p: Path = p) -> None:
            mp = [*p, "measurement"]
            r2 = s.record(m, mp, ["value", "unit"])
            if r2 is None:
                return
            s.integer(r2["value"], [*mp, "value"])
            s.one_of(r2["unit"], [*mp, "unit"], MEASUREMENT_UNITS)

        s.nullable(o["measurement"], measurement_check)


def _bundle(s: Shape, v: Any, path: Path) -> None:
    r = s.record(v, path, ["id", "row", "runIds", "checkIds", "comparisonId", "labId"])
    if r is None:
        return
    s.pattern(r["id"], [*path, "id"])
    s.one_of(r["row"], [*path, "row"], ROWS)
    s.id_list(r["runIds"], [*path, "runIds"], 1, BOUNDS["runs"])
    s.id_list(r["checkIds"], [*path, "checkIds"], 0, BOUNDS["checks"])
    s.nullable(r["comparisonId"], lambda x: s.pattern(x, [*path, "comparisonId"]))
    s.nullable(r["labId"], lambda x: s.pattern(x, [*path, "labId"]))


def _collection(s: Shape, v: Any, path: Path, hi: int, each: Callable[[Shape, Any, Path], None]) -> None:
    a = s.array(v, path, 0, hi)
    if a is None:
        return
    ids: set = set()
    for i, item in enumerate(a):
        each(s, item, [*path, i])
        ident = item.get("id") if _is_obj(item) else None
        if is_ident(ident):
            if ident in ids:
                s.c.fail("schema.duplicate-id", [*path, i, "id"])
            ids.add(ident)


def read_shape(root: Any, c: Collector) -> Optional[dict]:
    """Validate the closed envelope.

    Returns the same value when no problems were recorded, else ``None``; the caller
    must also check the collector.
    """
    s = Shape(c)
    if _is_obj(root) and isinstance(root.get("schema"), str) and root["schema"] != REPORT_SCHEMA:
        c.fail("schema.unknown-version", ["schema"])
        return None
    r = s.record(root, [], ["schema", "reportId", "synthetic", "versions", "runs", "checks", "comparisons", "labs", "bundles"])
    if r is None:
        return None
    if r["schema"] != REPORT_SCHEMA:
        c.fail("schema.unknown-version" if isinstance(r["schema"], str) else "schema.type", ["schema"])
    s.pattern(r["reportId"], ["reportId"])
    s.boolean(r["synthetic"], ["synthetic"])
    versions = s.record(r["versions"], ["versions"], ["curriculum", "exercise", "fixture", "runner"])
    if versions is not None:
        for k in ("curriculum", "exercise", "fixture", "runner"):
            s.pattern(versions[k], ["versions", k])

    runs = s.array(r["runs"], ["runs"], 0, BOUNDS["runs"])
    total_events = 0
    run_ids: set = set()
    if runs is not None:
        for i, item in enumerate(runs):
            total_events += _run(s, item, ["runs", i])
            ident = item.get("id") if _is_obj(item) else None
            if is_ident(ident):
                if ident in run_ids:
                    c.fail("schema.duplicate-id", ["runs", i, "id"])
                run_ids.add(ident)
    if total_events > BOUNDS["eventsTotal"]:
        c.fail("schema.total-events", ["runs"])
    _collection(s, r["checks"], ["checks"], BOUNDS["checks"], _check)
    _collection(s, r["comparisons"], ["comparisons"], BOUNDS["comparisons"], _comparison)
    _collection(s, r["labs"], ["labs"], BOUNDS["labs"], _lab)
    _collection(s, r["bundles"], ["bundles"], BOUNDS["bundles"], _bundle)
    return root if not c.errors else None
