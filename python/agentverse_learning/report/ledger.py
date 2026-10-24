"""Event-ledger invariants for one run.

Import only reads the ledger: it never invokes a tool, executes code or contacts a
provider, and it infers nothing from tool *names* (they are data). Everything counted
here is recomputed from the events and compared with what the run claims.

The run is sequential: at most one model invocation is outstanding, and a model request
may only be issued once every tool request from the previous response has a result.
Limits are checked before the action they would permit.

Each run reports at most ONE error: the first violated check, in the exact order
documented in the contract ("Ledger check order"), after which the run is not examined
further. This is a statement-for-statement port of the TypeScript ``ledger.ts``; do not
reorder checks without changing the contract and the vectors.
"""

from __future__ import annotations

from typing import Any, NoReturn, Optional, Sequence

from .canonical import canonical_bytes, canonical_json
from .errors import Collector, Path
from .paths import scope_kind, strictly_inside
from .registries import FixtureManifest
from .strict_json import parse_json_text

_INTERRUPTIONS = ("timeout", "cancellation", "provider-error")
_RESPONSE_BACKED = ("answer", "invalid-response", "truncation", "refusal")


class _Halt(Exception):
    """Raised after the first error so the rest of the run is not examined."""


def result_bytes(spans: Sequence[dict], paths: Sequence[str]) -> int:
    """UTF-8 bytes of the canonical ``{paths,spans}`` result data (the contract's tool-byte definition)."""
    return len(canonical_bytes({"paths": list(paths), "spans": [dict(s) for s in spans]}))


def check_ledger(c: Collector, run: dict, ri: int, fixture: FixtureManifest) -> None:
    base: list = ["runs", ri, "events"]

    def at(i: int, *rest: Any) -> Path:
        return [*base, i, *rest]

    def fail(code: str, path: Path) -> NoReturn:
        c.fail(code, path)
        raise _Halt()

    limits = run["config"]["limits"]
    events = run["events"]
    by_id: dict[str, tuple[dict, int]] = {}
    call_ids: set = set()
    requests: dict[str, dict] = {}
    answered: set = set()
    pending: list[str] = []
    awaiting: Optional[str] = None
    calls = 0
    dispatches = 0
    nbytes = 0
    prev: Optional[dict] = None
    stopped = False

    def refs(i: int, ids: Sequence[str], key: str, etype: str) -> None:
        last = -1
        for j, ident in enumerate(ids):
            where = at(i, "input", key, j)
            ref = by_id.get(ident)
            if ref is None:
                fail("ledger.reference-unknown", where)
            if ref[0]["type"] != etype:
                fail("ledger.reference-type", where)
            if ref[1] <= last:
                fail("ledger.reference-order", where)
            last = ref[1]

    def answer_checks(i: int, e: dict) -> None:
        if e["stop"] != "answer":
            if e["answer"] is not None:
                fail("answer.unexpected", at(i, "answer"))
            return
        if e["text"] is None:
            fail("answer.missing", at(i, "text"))
        if e["answer"] is None:
            fail("answer.missing", at(i, "answer"))
        # The ENTIRE text must be strict JSON equal to the recorded answer: no substring
        # extraction, fence/wrapper stripping or repair.
        parsed = parse_json_text(e["text"])
        if not parsed.ok:
            fail("answer.text-not-json", at(i, "text"))
        if canonical_json(parsed.value) != canonical_json(e["answer"]):
            fail("answer.mismatch", at(i, "answer"))
        for j, cit in enumerate(e["answer"]["citations"]):
            where = at(i, "answer", "citations", j)
            if cit["evidenceId"] == "context":
                evidence = run["config"]["context"]
            else:
                ref = by_id.get(cit["evidenceId"])
                if ref is None or ref[0]["type"] != "tool.result":
                    fail("answer.citation-unresolved", [*where, "evidenceId"])
                evidence = ref[0]["spans"]
            same_path = [s for s in evidence if s["path"] == cit["path"]]
            if not same_path:
                fail("answer.citation-unresolved", [*where, "path"])
            if not any(s["start"] <= cit["start"] and cit["end"] <= s["end"] for s in same_path):
                fail("answer.citation-range", where)

    def result_checks(i: int, e: dict, req: dict) -> None:
        advertised = req["name"] in run["config"]["tools"]
        args = req["args"]
        malformed = "kind" in args
        if (not advertised or malformed) and e["decision"] != "denied":
            fail("result.decision-not-denied", at(i, "decision"))
        if e["decision"] in ("denied", "missing"):
            if len(e["spans"]) > 0:
                fail("result.data-forbidden", at(i, "spans"))
            if len(e["paths"]) > 0:
                fail("result.data-forbidden", at(i, "paths"))
            return
        if malformed:
            return  # unreachable: malformed requests were required to be denied above
        # allowed or truncated: the request names a canonical in-fixture target for its tool.
        name = req["name"]
        if name == "list_files":
            scope = args["path"] if "path" in args else ""
            if scope_kind(fixture, scope) not in ("root", "directory"):
                fail("result.scope-invalid", at(i, "decision"))
            if len(e["spans"]) > 0:
                fail("result.data-shape", at(i, "spans"))
            for k, p in enumerate(e["paths"]):
                if not strictly_inside(scope, p):
                    fail("result.path-mismatch", at(i, "paths", k))
        elif name == "read_file":
            path = args["path"] if "path" in args else ""
            if scope_kind(fixture, path) != "file":
                fail("result.scope-invalid", at(i, "decision"))
            if len(e["paths"]) > 0:
                fail("result.data-shape", at(i, "paths"))
            if e["decision"] == "allowed" and len(e["spans"]) == 0:
                fail("result.data-shape", at(i, "spans"))
            for k, s in enumerate(e["spans"]):
                if s["path"] != path:
                    fail("result.path-mismatch", at(i, "spans", k, "path"))
                if "start" in args and (s["start"] < args["start"] or s["end"] > args["end"]):
                    fail("result.range-mismatch", at(i, "spans", k))
        elif name == "search":
            scope = args["path"] if "path" in args else "."
            kind = scope_kind(fixture, scope)
            if kind is None:
                fail("result.scope-invalid", at(i, "decision"))
            if len(e["paths"]) > 0:
                fail("result.data-shape", at(i, "paths"))
            for k, s in enumerate(e["spans"]):
                inside = s["path"] == scope if kind == "file" else strictly_inside(scope, s["path"])
                if not inside:
                    fail("result.path-mismatch", at(i, "spans", k, "path"))

    try:
        for i, e in enumerate(events):
            etype = e["type"]
            if stopped:
                fail("ledger.post-stop", at(i))
            if e["seq"] != i + 1:
                fail("ledger.seq", at(i, "seq"))
            if e["id"] == "context":
                fail("ledger.reserved-id", at(i, "id"))
            if e["id"] in by_id:
                fail("ledger.duplicate-id", at(i, "id"))
            if prev is not None and e["atMs"] < prev["atMs"]:
                fail("ledger.time-order", at(i, "atMs"))
            if e["atMs"] > limits["timeoutMs"] and not (etype == "run.stop" and e["reason"] == "timeout"):
                fail("ledger.timeout-exceeded", at(i, "atMs"))
            if prev is not None and prev["type"] == "model.response" and prev["stop"] != "tools" and etype != "run.stop":
                fail("ledger.response-not-terminal", at(i))

            if etype == "model.request":
                if calls >= limits["modelCalls"]:
                    fail("ledger.model-limit-exceeded", at(i))
                if awaiting is not None:
                    fail("ledger.overlapping-request", at(i))
                if len(pending) > 0:
                    fail("ledger.request-with-pending", at(i))
                if e["callId"] in call_ids:
                    fail("ledger.duplicate-call-id", at(i, "callId"))
                call_ids.add(e["callId"])
                refs(i, e["input"]["prior"], "prior", "model.response")
                refs(i, e["input"]["results"], "results", "tool.result")
                calls += 1
                awaiting = e["callId"]

            elif etype == "model.response":
                if awaiting is None:
                    fail("ledger.response-unmatched", at(i))
                if awaiting != e["callId"]:
                    fail("ledger.call-id-mismatch", at(i, "callId"))
                awaiting = None
                if e["stop"] == "tools" and len(e["toolRequests"]) == 0:
                    fail("ledger.tools-stop-empty", at(i, "toolRequests"))
                if e["stop"] != "tools" and len(e["toolRequests"]) > 0:
                    fail("ledger.tool-requests-unexpected", at(i, "toolRequests"))
                for j, t in enumerate(e["toolRequests"]):
                    if t["id"] in requests:
                        fail("ledger.duplicate-request-id", at(i, "toolRequests", j, "id"))
                    requests[t["id"]] = t
                    pending.append(t["id"])
                answer_checks(i, e)

            elif etype == "tool.result":
                req = requests.get(e["requestId"])
                if req is None:
                    fail("ledger.result-unmatched", at(i, "requestId"))
                if e["requestId"] in answered:
                    fail("ledger.result-duplicate", at(i, "requestId"))
                if calls >= limits["modelCalls"]:
                    fail("ledger.dispatch-after-model-limit", at(i))
                if dispatches >= limits["toolDispatches"]:
                    fail("ledger.dispatch-limit-exceeded", at(i))
                size = result_bytes(e["spans"], e["paths"])
                if size > limits["perToolBytes"]:
                    fail("ledger.tool-bytes-exceeded", at(i))
                if nbytes + size > limits["totalToolBytes"]:
                    fail("ledger.total-bytes-exceeded", at(i))
                result_checks(i, e, req)
                answered.add(e["requestId"])
                pending = [pid for pid in pending if pid != e["requestId"]]
                dispatches += 1
                nbytes += size

            else:  # run.stop
                reason = e["reason"]
                if e["counts"]["modelCalls"] != calls:
                    fail("ledger.counts-mismatch", at(i, "counts", "modelCalls"))
                if e["counts"]["toolDispatches"] != dispatches:
                    fail("ledger.counts-mismatch", at(i, "counts", "toolDispatches"))
                if e["counts"]["outputBytes"] != nbytes:
                    fail("ledger.counts-mismatch", at(i, "counts", "outputBytes"))
                if len(e["pending"]) != len(pending) or any(pid not in pending for pid in e["pending"]):
                    fail("ledger.pending-mismatch", at(i, "pending"))
                if reason == "answer":
                    if len(pending) > 0 or awaiting is not None:
                        fail("ledger.success-with-pending", at(i))
                elif awaiting is not None and reason not in _INTERRUPTIONS:
                    fail("ledger.unanswered-invocation", at(i))
                last = prev if prev is not None and prev["type"] == "model.response" else None
                if last is not None and last["stop"] != "tools" and last["stop"] != reason:
                    fail("ledger.stop-mismatch", at(i, "reason"))
                if reason in _RESPONSE_BACKED and (last is None or last["stop"] != reason):
                    fail("ledger.stop-mismatch", at(i, "reason"))
                if reason == "model-limit" and calls != limits["modelCalls"]:
                    fail("ledger.limit-not-reached", at(i, "reason"))
                if reason == "tool-limit" and len(pending) == 0:
                    fail("ledger.limit-not-reached", at(i, "reason"))
                stopped = True

            by_id[e["id"]] = (e, i)
            prev = e
        if not stopped:
            fail("ledger.missing-stop", base)
    except _Halt:
        pass
