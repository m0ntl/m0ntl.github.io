#!/usr/bin/env python3
"""Validate data/ against its JSON Schemas and referential integrity rules,
and check that stored scores and criticality are current.

Usage: python tools/validate_data.py        (exit code 0 = all checks pass)
Requires: pip install jsonschema
"""
import collections
import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

import compute_criticality
import compute_scores

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

errors, warnings = [], []


def err(msg):
    errors.append(msg)


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def validate_schema(instance, schema_path, label):
    schema = load(schema_path)
    v = Draft202012Validator(schema, format_checker=FormatChecker())
    for e in sorted(v.iter_errors(instance), key=lambda e: list(e.absolute_path)):
        err(f"[schema] {label}: /{'/'.join(map(str, e.absolute_path))}: {e.message[:200]}")


def main():
    meta = load(DATA / "meta.json")
    cats = load(DATA / "categories.json")
    svc_files = sorted((DATA / "services").glob("*.json"))
    services = {}
    for f in svc_files:
        d = load(f)
        validate_schema(d, DATA / "schema" / "service.schema.json", f.name)
        if d.get("id") != f.stem:
            err(f"[integrity] {f.name}: id '{d.get('id')}' does not match file name")
        if d.get("id") in services:
            err(f"[integrity] duplicate service id {d.get('id')}")
        services[d.get("id")] = d
    validate_schema(meta, DATA / "schema" / "meta.schema.json", "meta.json")
    validate_schema(cats, DATA / "schema" / "categories.schema.json", "categories.json")

    # ---- schema versions
    majors = {x["schemaVersion"].split(".")[0] for x in [meta, cats, *services.values()]}
    if len(majors) != 1:
        err(f"[integrity] mixed schema major versions: {majors}")

    # ---- referential integrity
    cat_ids = [c["id"] for c in cats["categories"]]
    if len(set(cat_ids)) != len(cat_ids):
        err("[integrity] duplicate category ids")
    members = collections.defaultdict(set)
    for s in services.values():
        for c in s["categories"]:
            if c not in cat_ids:
                err(f"[integrity] {s['id']}: unknown category {c}")
            members[c].add(s["id"])
        eids = [e["id"] for e in s["endpoints"]]
        if len(set(eids)) != len(eids):
            err(f"[integrity] {s['id']}: duplicate endpoint ids")
        for e in s["endpoints"]:
            p = e["readiness"].get("provider", {})
            if "serviceId" in p and p["serviceId"] not in services:
                err(f"[integrity] {s['id']}/{e['id']}: provider.serviceId {p['serviceId']} not found")
    for c in cats["categories"]:
        listed = c["serviceIds"]
        for sid in listed:
            if sid not in services:
                err(f"[integrity] category {c['id']}: unknown service {sid}")
        if set(listed) != members[c["id"]]:
            err(f"[integrity] category {c['id']}: serviceIds != services declaring it "
                f"({sorted(set(listed) ^ members[c['id']])})")
    if meta["dataset"]["serviceCount"] != len(services):
        err("[integrity] meta.dataset.serviceCount != number of service files")

    # ---- vocabulary parity with schema enums
    sch = load(DATA / "schema" / "service.schema.json")
    d = sch["$defs"]
    voc = meta["vocabularies"]

    def ids(v):
        return {x["id"] for x in v}
    parity = {
        "pqcStatuses": set(d["pqcStatus"]["enum"]),
        "sourceRoles": set(d["endpointSource"]["properties"]["role"]["enum"]),
        "algorithmFunctions": set(d["algorithm"]["properties"]["function"]["enum"]),
        "algorithmForms": set(d["algorithm"]["properties"]["form"]["enum"]),
        "algorithmAvailability": set(d["algorithm"]["properties"]["availability"]["enum"]),
        "algorithmEnablement": set(d["algorithm"]["properties"]["enablement"]["enum"]),
        "providerKinds": set(d["readiness"]["properties"]["provider"]["properties"]["kind"]["enum"]),
        "scoreStates": set(d["score"]["properties"]["state"]["enum"]),
        "scoreBases": set(d["score"]["properties"]["basis"]["enum"]),
        "scoreValues": {str(n) for n in range(d["score"]["properties"]["value"]["minimum"],
                                              d["score"]["properties"]["value"]["maximum"] + 1)},
        "criticalityStates": set(d["criticality"]["properties"]["state"]["enum"]),
        "criticalityExposure": set(d["criticality"]["properties"]["exposure"]["enum"]),
        "criticalityImpact": set(d["criticality"]["properties"]["impact"]["enum"]),
        "criticalityValues": {str(n) for n in range(d["criticality"]["properties"]["value"]["minimum"],
                                                    d["criticality"]["properties"]["value"]["maximum"] + 1)},
    }
    for k, expected in parity.items():
        if ids(voc[k]) != expected:
            err(f"[vocab] {k}: meta ids {sorted(ids(voc[k]))} != schema enum {sorted(expected)}")

    # ---- stored scores must equal what tools/compute_scores.py derives (rules + overrides)
    svc_over, ep_over = compute_scores.load_overrides()
    for problem in compute_scores.validate_overrides(services, svc_over, ep_over):
        err(f"[scores] {problem}")
    for s in services.values():
        expected = compute_scores.apply_scores(s, svc_over, ep_over)
        if expected["pqc"]["score"] != s["pqc"].get("score"):
            err(f"[scores] {s['id']}: stored service score is out of date; run tools/compute_scores.py")
        for e, exp in zip(s["endpoints"], expected["endpoints"]):
            if e.get("score") != exp["score"]:
                err(f"[scores] {s['id']}/{e['id']}: stored endpoint score is out of date; run tools/compute_scores.py")

    # ---- criticality must equal what tools/compute_criticality.py derives from the curated factors
    factors = compute_criticality.load_factors()
    for problem in compute_criticality.validate_factors(services, factors):
        err(f"[criticality] {problem}")
    for s in services.values():
        if compute_criticality.apply_criticality(s, factors)["pqc"]["criticality"] != s["pqc"].get("criticality"):
            err(f"[criticality] {s['id']}: stored criticality is out of date; run tools/compute_criticality.py")
    if set(compute_criticality.EXPOSURE) != set(d["criticality"]["properties"]["exposure"]["enum"]) \
            or set(compute_criticality.IMPACT) != set(d["criticality"]["properties"]["impact"]["enum"]):
        err("[criticality] tools/compute_criticality.py factors differ from the schema enums")

    # ---- service-level rollup vs endpoint statuses (informational)
    for s in services.values():
        sts = collections.Counter(e["readiness"]["status"] for e in s["endpoints"])
        top = s["pqc"]["status"]
        pos = sts["pq-hybrid-documented"] > 0
        cls = sts["classical-only-documented"] > 0
        ok = ((top == "pq-hybrid-documented") == pos) and \
             (top != "classical-only-documented" or (cls and not pos)) and \
             (top != "not-applicable" or set(sts) <= {"not-applicable"}) and \
             (top != "not-documented" or not (pos or cls))
        if not ok:
            warnings.append(f"rollup mismatch: {s['id']} service={top} endpoints={dict(sts)}")

    print(f"services: {len(services)}  endpoints: {sum(len(s['endpoints']) for s in services.values())}  categories: {len(cat_ids)}")
    for w in warnings:
        print("WARN ", w)
    for e in errors:
        print("ERROR", e)
    print("RESULT:", "FAIL" if errors else "PASS", f"({len(errors)} errors, {len(warnings)} warnings)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
