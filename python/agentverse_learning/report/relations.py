"""Cross-record relationships: runs, checks, comparisons, labs and bundles.

Structural only. Whether a comparison is a *good* comparison (frozen settings match,
required checks exist, evidence covers a row) is learning adequacy (LU-05); a mismatched
pair is a valid report with missing evidence, not a rejected one.

S1 association: an S1 bundle names its lab explicitly with ``labId``. Nothing is ever
resolved by guessing from subject runs. A structurally valid lab never implies the lab
profile is verified.
"""

from __future__ import annotations

from .errors import Collector


def check_relations(c: Collector, report: dict) -> None:
    run_index = {r["id"]: i for i, r in enumerate(report["runs"])}
    checks = {x["id"]: x for x in report["checks"]}
    comparisons = {x["id"]: x for x in report["comparisons"]}
    labs = {x["id"]: x for x in report["labs"]}

    for i, x in enumerate(report["checks"]):
        if x["subjectRunId"] not in run_index:
            c.fail("ref.unknown-run", ["checks", i, "subjectRunId"])

    for i, x in enumerate(report["comparisons"]):
        for j, rid in enumerate(x["runIds"]):
            if rid not in run_index:
                c.fail("ref.unknown-run", ["comparisons", i, "runIds", j])
        if x["runIds"][0] == x["runIds"][1]:
            c.fail("comparison.runs", ["comparisons", i, "runIds"])

    for i, x in enumerate(report["labs"]):
        p: list = ["labs", i]
        if x["subjectRunId"] not in run_index:
            c.fail("ref.unknown-run", [*p, "subjectRunId"])
        for j, cid in enumerate(x["checkIds"]):
            check = checks.get(cid)
            if check is None:
                c.fail("ref.unknown-check", [*p, "checkIds", j])
            elif check["subjectRunId"] != x["subjectRunId"]:
                c.fail("lab.check-subject", [*p, "checkIds", j])

    for i, b in enumerate(report["bundles"]):
        p = ["bundles", i]
        for j, rid in enumerate(b["runIds"]):
            if rid not in run_index:
                c.fail("ref.unknown-run", [*p, "runIds", j])
        for j, cid in enumerate(b["checkIds"]):
            check = checks.get(cid)
            if check is None:
                c.fail("ref.unknown-check", [*p, "checkIds", j])
            elif check["subjectRunId"] not in b["runIds"]:
                c.fail("bundle.check-subject", [*p, "checkIds", j])

        if b["comparisonId"] is not None:
            cmp = comparisons.get(b["comparisonId"])
            if cmp is None:
                c.fail("ref.unknown-comparison", [*p, "comparisonId"])
            elif not all(rid in b["runIds"] for rid in cmp["runIds"]):
                c.fail("bundle.comparison-runs", [*p, "comparisonId"])

        if b["row"] == "P1":
            cmp = None if b["comparisonId"] is None else comparisons.get(b["comparisonId"])
            if b["comparisonId"] is None or (cmp is not None and cmp["variable"] != "context"):
                c.fail("bundle.p1-comparison", [*p, "comparisonId"])
            for rid in b["runIds"]:
                ri = run_index.get(rid)
                if ri is None:
                    continue
                cfg = report["runs"][ri]["config"]
                if cfg["limits"]["modelCalls"] != 1 or len(cfg["tools"]) > 0:
                    c.fail("bundle.p1-branch", ["runs", ri, "config"])

        # Explicit S1 bundle-to-lab association; never inferred.
        if b["row"] != "S1":
            if b["labId"] is not None:
                c.fail("bundle.lab-forbidden", [*p, "labId"])
        elif b["labId"] is None:
            c.fail("bundle.lab-required", [*p, "labId"])
        else:
            lab = labs.get(b["labId"])
            if lab is None:
                c.fail("ref.unknown-lab", [*p, "labId"])
            else:
                if lab["subjectRunId"] not in b["runIds"]:
                    c.fail("bundle.lab-subject", [*p, "labId"])
                if not all(cid in b["checkIds"] for cid in lab["checkIds"]):
                    c.fail("bundle.lab-checks", [*p, "labId"])
