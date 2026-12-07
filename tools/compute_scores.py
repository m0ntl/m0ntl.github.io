#!/usr/bin/env python3
"""Compute the 0-5 quantum-readiness score of every endpoint and service in data/services/.

The scores are written into each service JSON (endpoint `score`, service `pqc.score`) because the
website is static and reads only those files. Re-run this script after any change to readiness data
or to tools/score_overrides.json.

Usage:
    python tools/compute_scores.py            # rewrite data/services/*.json
    python tools/compute_scores.py --check    # exit 1 if any stored score is out of date

Scale (see data/meta.json vocabularies.scoreValues):
    5 ready by default, 4 minimal config, 3 significant config, 2 partial / preview,
    1 classical only (no PQ option documented), 0 documented as not possible.
    State 'unknown' = no usable evidence (never a guess); 'not-applicable' = score is irrelevant.

Endpoint rules (derived):
    not-applicable            -> not-applicable
    not-documented            -> unknown
    classical-only-documented -> 1
    pq-hybrid-documented      -> 5 if a GA item is on by default;
                                 4 if only opt-in GA items (3 when the provider is the operating system:
                                 OS builds and settings are significant configuration);
                                 2 if only preview items; otherwise unknown (availability or enablement
                                 not stated)
    mixed                     -> aggregate of the parts
Service rule: aggregate of the scored endpoints (unknown and not-applicable endpoints are ignored;
the coverage field records how many endpoints were scored). Aggregate = lowest score, except that a
mix of quantum-safe (>= 3) and classical-only (<= 1) paths is 2. No scored endpoint -> unknown, or
not-applicable when every endpoint is not-applicable.
"""
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVICES = ROOT / "data" / "services"
OVERRIDES = Path(__file__).resolve().parent / "score_overrides.json"

UNKNOWN = {"state": "unknown"}
NOT_APPLICABLE = {"state": "not-applicable"}


def scored(value):
    return {"state": "scored", "value": value}


def aggregate(values):
    """Lowest score, but quantum-safe plus classical-only paths average out to 'partial' (2)."""
    low, high = min(values), max(values)
    if low <= 1 and high >= 3:
        return 2
    return low


def status_score(status, endpoint=None):
    if status == "not-applicable":
        return NOT_APPLICABLE
    if status == "classical-only-documented":
        return scored(1)
    if status == "pq-hybrid-documented":
        return pq_score(endpoint)
    return UNKNOWN


def pq_score(endpoint):
    items = endpoint["algorithms"].get("items", [])
    ga = [i for i in items if i["availability"] == "available"]
    if any(i["enablement"] == "default-on" for i in ga):
        return scored(5)
    if any(i["enablement"] == "opt-in" for i in ga):
        os_provided = endpoint["readiness"].get("provider", {}).get("kind") == "operating-system"
        return scored(3 if os_provided else 4)
    if ga:
        return UNKNOWN
    if any(i["availability"] == "preview" for i in items):
        return scored(2)
    return UNKNOWN


def derived_endpoint_score(endpoint):
    readiness = endpoint["readiness"]
    if readiness["status"] != "mixed":
        return status_score(readiness["status"], endpoint)
    return combine([status_score(p["status"]) for p in readiness["parts"]])


def combine(scores):
    values = [s["value"] for s in scores if s["state"] == "scored"]
    if values:
        return scored(aggregate(values))
    if scores and all(s["state"] == "not-applicable" for s in scores):
        return NOT_APPLICABLE
    return UNKNOWN


def with_basis(score, basis, rationale=None):
    result = dict(score, basis=basis)
    if rationale:
        result["rationale"] = rationale
    return result


def service_rationale(score, endpoint_scores, endpoints):
    relevant = [s for s in endpoint_scores if s["state"] != "not-applicable"]
    values = sorted((s["value"] for s in relevant if s["state"] == "scored"), reverse=True)
    if score["state"] == "not-applicable":
        return "Every assessed endpoint is not applicable, so a quantum-readiness score is irrelevant."
    if score["state"] == "unknown":
        if any(e["readiness"]["status"] == "pq-hybrid-documented" for e in endpoints):
            return ("Some post-quantum evidence is documented but it does not state availability or "
                    "enablement, so it cannot be scored.")
        return "No endpoint has documented quantum-readiness evidence, so the score is unknown rather than a guess."
    text = (f"Derived from {len(values)} of {len(relevant)} relevant endpoints with documented evidence "
            f"(endpoint scores {', '.join(map(str, values))}).")
    if len(values) < len(relevant):
        rest = len(relevant) - len(values)
        text += f" {rest} other endpoint{'s are' if rest != 1 else ' is'} not documented or not scorable and not counted."
    if score["value"] == 2 and values and min(values) <= 1 and max(values) >= 3:
        text += " A mix of quantum-safe and classical-only paths is capped at 2 (partial)."
    return text


def load_overrides():
    data = json.loads(OVERRIDES.read_text(encoding="utf-8"))
    return data.get("services", {}), data.get("endpoints", {})


def split_override(entry):
    score = {"state": entry["state"]}
    if "value" in entry:
        score["value"] = entry["value"]
    return score, entry["rationale"]


def compute(service, service_overrides, endpoint_overrides):
    """Return (service score, {endpoint id: endpoint score})."""
    endpoint_scores = {}
    for e in service["endpoints"]:
        key = f"{service['id']}/{e['id']}"
        if key in endpoint_overrides:
            score, why = split_override(endpoint_overrides[key])
            endpoint_scores[e["id"]] = with_basis(score, "curated", why)
        else:
            endpoint_scores[e["id"]] = with_basis(derived_endpoint_score(e), "derived")
    plain = list(endpoint_scores.values())
    relevant = [s for s in plain if s["state"] != "not-applicable"]
    coverage = {"scored": sum(s["state"] == "scored" for s in relevant), "relevant": len(relevant)}
    if service["id"] in service_overrides:
        score, why = split_override(service_overrides[service["id"]])
        result = with_basis(score, "curated", why)
    else:
        score = combine(plain)
        result = with_basis(score, "derived", service_rationale(score, plain, service["endpoints"]))
    result["coverage"] = coverage
    return result, endpoint_scores


def apply_scores(service, service_overrides, endpoint_overrides):
    """Return a copy of `service` with scores (re)computed; key order is stable."""
    svc_score, ep_scores = compute(service, service_overrides, endpoint_overrides)
    out = {}
    for k, v in service.items():
        if k == "pqc":
            v = {pk: pv for pk, pv in v.items() if pk != "score"}
            pqc = {}
            for pk, pv in v.items():
                pqc[pk] = pv
                if pk == "summary":
                    pqc["score"] = order_score(svc_score)
            v = pqc
        elif k == "endpoints":
            v = [with_endpoint_score(e, ep_scores[e["id"]]) for e in v]
        out[k] = v
    return out


def with_endpoint_score(endpoint, score):
    out = {}
    for k, v in endpoint.items():
        if k == "score":
            continue
        out[k] = v
        if k == "readiness":
            out["score"] = order_score(score)
    return out


def order_score(score):
    keys = ("state", "value", "basis", "rationale", "coverage")
    return {k: score[k] for k in keys if k in score}


def validate_overrides(services, service_overrides, endpoint_overrides):
    problems = []
    for sid in service_overrides:
        if sid not in services:
            problems.append(f"override for unknown service {sid}")
    for key in endpoint_overrides:
        sid, _, eid = key.partition("/")
        if sid not in services or eid not in {e["id"] for e in services[sid]["endpoints"]}:
            problems.append(f"override for unknown endpoint {key}")
    for key, entry in {**service_overrides, **endpoint_overrides}.items():
        if entry.get("state") not in ("scored", "unknown", "not-applicable") \
                or (entry["state"] == "scored") != ("value" in entry) or not entry.get("rationale"):
            problems.append(f"override {key} needs state, value (only when scored) and rationale")
    return problems


def dump(doc):
    return json.dumps(doc, indent=2, ensure_ascii=False) + "\n"


def main(argv):
    check = "--check" in argv
    service_overrides, endpoint_overrides = load_overrides()
    paths = sorted(SERVICES.glob("*.json"))
    docs = {p: json.loads(p.read_text(encoding="utf-8")) for p in paths}
    problems = validate_overrides({d["id"]: d for d in docs.values()}, service_overrides, endpoint_overrides)
    if problems:
        print("\n".join(problems))
        return 1
    stale = 0
    tally = Counter()
    for path, doc in docs.items():
        updated = apply_scores(doc, service_overrides, endpoint_overrides)
        score = updated["pqc"]["score"]
        tally[score.get("value", score["state"])] += 1
        text = dump(updated)
        if text != path.read_text(encoding="utf-8", newline=""):
            stale += 1
            if not check:
                path.write_text(text, encoding="utf-8", newline="")
    summary = ", ".join(f"{k}: {tally[k]}" for k in sorted(tally, key=str, reverse=True))
    print(f"services: {len(docs)}  {'out of date' if check else 'updated'}: {stale}  scores -> {summary}")
    return 1 if check and stale else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
