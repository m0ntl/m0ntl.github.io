#!/usr/bin/env python3
"""Validate data/ against its JSON Schemas, referential integrity rules, and
completeness against the original services.md.

Usage: python tools/validate_data.py        (exit code 0 = all checks pass)
Requires: pip install jsonschema
"""
import collections
import json
import re
import sys
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

import compute_criticality
import compute_scores

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SRC = ROOT / "services.md"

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
        for c in s.get("descriptionByCategory", {}):
            if c not in s["categories"]:
                err(f"[integrity] {s['id']}: descriptionByCategory key {c} not in categories")
        for src in s["sources"]:
            if "ref" in src and src["ref"] not in meta["sharedReferences"]:
                err(f"[integrity] {s['id']}: unknown shared reference {src['ref']}")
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
        "connectivityKinds": set(d["connectivity"]["properties"]),
        "facetAvailability": set(d["facet"]["properties"]["availability"]["enum"]),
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

    if SRC.exists():
        completeness(services, cats, meta)
    else:
        print("completeness: skipped (services.md was removed after its content was verified in data/)")

    print(f"services: {len(services)}  endpoints: {sum(len(s['endpoints']) for s in services.values())}  categories: {len(cat_ids)}")
    for w in warnings:
        print("WARN ", w)
    for e in errors:
        print("ERROR", e)
    print("RESULT:", "FAIL" if errors else "PASS", f"({len(errors)} errors, {len(warnings)} warnings)")
    return 1 if errors else 0


# --------------------------------------------------------------------------
# Completeness: independent re-read of services.md compared with the JSON.
# --------------------------------------------------------------------------
URL_RE = re.compile(r"https?://[^\s;,)\]>]+")


def walk_strings(o):
    if isinstance(o, str):
        yield o
    elif isinstance(o, dict):
        for k, v in o.items():
            if k == "$schema":
                continue
            yield from walk_strings(v)
    elif isinstance(o, list):
        for v in o:
            yield from walk_strings(v)


def completeness(services, cats, meta):
    lines = SRC.read_text(encoding="utf-8").split("\n")
    head = {l: i for i, l in enumerate(lines) if l.startswith("## ")}
    conn = head["## Connectivity details"]
    summ = head["## Quantum readiness summary"]

    # catalog listings
    cur = None
    listing = collections.defaultdict(list)
    n_listings = 0
    for l in lines[head["## AI + machine learning"]:summ]:
        if l.startswith("## "):
            cur = l[3:].strip()
        elif l.startswith("- ["):
            m = re.match(r"^- \[(.+?)\]\((\S+?)\)(?: \*\(Preview\)\*)? - (.*)$", l)
            if not m:
                err(f"[complete] unparsed catalog line {l[:80]}")
                continue
            n_listings += 1
            listing[m.group(1)].append((cur, m.group(2), m.group(3).replace("\u00a0", " "), "(Preview)" in l))
    by_name = {s["name"]: s for s in services.values()}
    if set(listing) != set(by_name):
        err(f"[complete] catalog names vs service names differ: {set(listing) ^ set(by_name)}")
    cat_name = {c["id"]: c["name"] for c in cats["categories"]}
    json_listings = 0
    for name, ls in listing.items():
        s = by_name.get(name)
        if not s:
            continue
        if [cat_name[c] for c in s["categories"]] != [x[0] for x in ls]:
            err(f"[complete] {name}: categories differ")
        json_listings += len(s["categories"])
        for cat, url, desc, prev in ls:
            cid = next(c["id"] for c in cats["categories"] if c["name"] == cat)
            got = s.get("descriptionByCategory", {}).get(cid, s["description"])
            if got != desc:
                err(f"[complete] {name}/{cat}: description differs")
            if prev != (s.get("lifecycle") == "preview"):
                err(f"[complete] {name}: preview marker differs")
    # per-category order
    cur = None
    order = collections.defaultdict(list)
    for l in lines[head["## AI + machine learning"]:summ]:
        if l.startswith("## "):
            cur = l[3:].strip()
        elif l.startswith("- ["):
            order[cur].append(re.match(r"^- \[(.+?)\]", l).group(1))
    for c in cats["categories"]:
        if [services[i]["name"] for i in c["serviceIds"]] != order[c["name"]]:
            err(f"[complete] category {c['name']}: listing order/membership differs")
    if n_listings != json_listings:
        err(f"[complete] listing count {n_listings} != {json_listings}")

    # summary table
    tbl = {}
    for l in lines[summ:conn]:
        m = re.match(r"^\| (.+?) \| (.+?) \|$", l)
        if m and m.group(1) != "Service" and not m.group(1).startswith("---"):
            tbl[m.group(1)] = m.group(2)
    table_map = {"Not documented": "not-documented", "N/A": "not-applicable",
                 "Classical only documented on some endpoints; no PQ": "classical-only-documented",
                 "PQ hybrid documented (see entry for scope)": "pq-hybrid-documented"}
    for name, lab in tbl.items():
        if by_name[name]["pqc"]["status"] != table_map[lab]:
            err(f"[complete] {name}: service status != summary table")

    # connectivity blocks
    blocks = collections.OrderedDict()
    cur = None
    for l in lines[conn:]:
        if l.startswith("### "):
            cur = l[4:].strip()
            blocks[cur] = []
        elif cur and not re.match(r"^\[[A-Z0-9]+\]: ", l):
            blocks[cur].append(l)
    if set(blocks) != set(by_name):
        err(f"[complete] connectivity headings vs services differ: {set(blocks) ^ set(by_name)}")

    facet_labels = {"Public endpoint": "publicEndpoint", "Private endpoint (Private Link)": "privateEndpoint",
                    "VNet integration / injection": "vnetIntegration", "Service endpoints": "serviceEndpoints",
                    "Other exposure": "otherExposure"}
    status_map = {"Not documented": "not-documented", "N/A": "not-applicable",
                  "Classical only (documented)": "classical-only-documented", "PQ hybrid documented": "pq-hybrid-documented"}
    total_eps = total_urls_raw = 0
    for name, body in blocks.items():
        s = by_name.get(name)
        if not s:
            continue
        raw_eps, cur_ep, in_eps = [], None, False
        for l in body:
            m = re.match(r"^- \*\*(.+?)\*\*:\s?(.*)$", l)
            if m:
                lab, val = m.groups()
                in_eps = lab == "Endpoints assessed"
                if lab in facet_labels:
                    if s["connectivity"][facet_labels[lab]]["text"] != val.strip():
                        err(f"[complete] {name}: facet {lab} text differs")
                elif lab == "Caveats":
                    if s["caveats"] != val.strip():
                        err(f"[complete] {name}: caveats differ")
                elif lab == "Quantum readiness summary":
                    if s["pqc"]["summary"] != val.strip():
                        err(f"[complete] {name}: PQC summary differs")
                continue
            m = re.match(r"^  - \*\*(.*)\*\*$", l)
            if m and in_eps:
                cur_ep = {"title": m.group(1).strip()}
                raw_eps.append(cur_ep)
                continue
            m = re.match(r"^    - \*\*(.+?)\*\*:\s?(.*)$", l)
            if m and cur_ep is not None:
                cur_ep[m.group(1)] = m.group(2).strip()
        if len(raw_eps) != len(s["endpoints"]):
            err(f"[complete] {name}: endpoint count {len(raw_eps)} != {len(s['endpoints'])}")
            continue
        total_eps += len(raw_eps)
        for raw, e in zip(raw_eps, s["endpoints"]):
            if raw["title"] != e["title"]:
                err(f"[complete] {name}: endpoint title differs: {raw['title'][:60]}")
            if raw["Protocols / TLS"] != e["protocols"]:
                err(f"[complete] {name}/{e['id']}: protocols differ")
            if raw["PQC / hybrid algorithms"] != e["algorithms"]["text"]:
                err(f"[complete] {name}/{e['id']}: algorithms text differs")
            if (raw["Notes"] if raw["Notes"] not in ("—", "-", "") else None) != e.get("notes"):
                err(f"[complete] {name}/{e['id']}: notes differ")
            ps = raw["PQ status"]
            exp = status_map.get(ps)
            if exp is None:
                exp = "mixed" if ps.startswith(("N/A (", "Not documented (")) else status_map.get(ps.split(" (")[0])
            if exp != e["readiness"]["status"]:
                err(f"[complete] {name}/{e['id']}: status '{ps}' -> {e['readiness']['status']}")
            if "(" in ps and ps not in status_map and exp != "mixed":
                q = re.match(r"^[^(]+\((.*)\)$", ps).group(1)
                if e["readiness"].get("qualifier") != q:
                    err(f"[complete] {name}/{e['id']}: qualifier lost")
            if "mixed" == exp:
                scopes = re.findall(r"\(([^()]+)\)", ps)
                if [p["scope"] for p in e["readiness"]["parts"]] != scopes:
                    err(f"[complete] {name}/{e['id']}: mixed parts lost")
            raw_urls = set(URL_RE.findall(raw["Source"]))
            got = {x["url"] for x in e["sources"]}
            if raw_urls != got:
                err(f"[complete] {name}/{e['id']}: source URLs differ {raw_urls ^ got}")
        # every URL anywhere in the block is present somewhere in the JSON record
        raw_urls = set(URL_RE.findall("\n".join(body)))
        json_text = "\n".join(walk_strings(s))
        missing = {u for u in raw_urls if u.rstrip(".") not in json_text}
        if missing:
            err(f"[complete] {name}: URLs missing from JSON: {sorted(missing)[:3]}")
        total_urls_raw += len(raw_urls)
    print(f"completeness: {len(blocks)} service blocks, {total_eps} endpoints, {total_urls_raw} distinct per-service URLs checked")
    declared = re.search(r"\*\*Unique services listed: (\d+)\*\*", "\n".join(lines[:20]))
    if declared and int(declared.group(1)) != len(services):
        err(f"[complete] declared unique services {declared.group(1)} != {len(services)}")
    head_counts = {m.group(1): int(m.group(2)) for m in re.finditer(r"^- \[(.+?)\]\(#[^)]*\) \((\d+)\)$", "\n".join(lines[:45]), re.M)}
    for c in cats["categories"]:
        if c["name"] in head_counts and head_counts[c["name"]] != len(c["serviceIds"]):
            err(f"[complete] category {c['name']}: count {len(c['serviceIds'])} != Contents count {head_counts[c['name']]}")


if __name__ == "__main__":
    sys.exit(main())
