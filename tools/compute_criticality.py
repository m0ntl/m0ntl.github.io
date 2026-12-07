#!/usr/bin/env python3
"""Compute the 0-5 quantum-readiness criticality of every service in data/services/.

Criticality answers "how important is it that this service is quantum ready?". It is independent of
the readiness score computed by tools/compute_scores.py (how ready the service is). The result is
written into each service JSON as `pqc.criticality` because the website is static and reads only those
files. Re-run this script after any change to tools/criticality_factors.json or to the readiness data.

Usage:
    python tools/compute_criticality.py            # rewrite data/services/*.json
    python tools/compute_criticality.py --check    # exit 1 if any stored criticality is out of date

Rule (see data/meta.json vocabularies.criticalityValues):
    value = exposure points + impact points - 1          (0 to 5)

    exposure  internet-facing 3   designed to be reached from the public internet by end users, devices,
                                  partners or other untrusted clients, or tunnels across the internet
              customer-network 2  used by the customer's own workloads, administrators or on-premises
                                  systems, over public or private endpoints
              internal 1          private by design: platform-internal, in-VNet or hardware-bound
    impact    critical 3          protects credentials, keys, identity or the traffic of many workloads
              high 2              customer data of a workload at rest or in transit, often long-lived
                                  (harvest-now-decrypt-later)
              moderate 1          operational data, telemetry, configuration, code or metadata
              low 0               public, ephemeral or non-sensitive data

    not-applicable: the service does not need to be quantum ready. Derived automatically when the
    service's quantum-readiness score is not-applicable (no cryptographic channel of its own, retired,
    pass-through); other cases are curated entries with a rationale.

The factors per service are curated judgements in tools/criticality_factors.json. Every service needs
an entry, except services whose readiness score is not-applicable (they must have none).
"""
import json
import sys
from collections import Counter
from pathlib import Path

import compute_scores

ROOT = Path(__file__).resolve().parent.parent
SERVICES = ROOT / "data" / "services"
FACTORS = Path(__file__).resolve().parent / "criticality_factors.json"

EXPOSURE = {
    "internet-facing": (3, "Internet-facing"),
    "customer-network": (2, "Customer-network"),
    "internal": (1, "Internal"),
}
IMPACT = {
    "critical": (3, "critical"),
    "high": (2, "high"),
    "moderate": (1, "moderate"),
    "low": (0, "low"),
}


def load_factors():
    return json.loads(FACTORS.read_text(encoding="utf-8"))["services"]


def readiness_not_applicable(service):
    return service["pqc"].get("score", {}).get("state") == "not-applicable"


def criticality_value(exposure, impact):
    return EXPOSURE[exposure][0] + IMPACT[impact][0] - 1


def compute(service, entry):
    """Return the criticality object for `service` given its factors entry (None when it has none)."""
    if entry is None:
        return {
            "state": "not-applicable",
            "basis": "derived",
            "rationale": "The quantum-readiness score is not applicable (no cryptographic channel of its own, "
                         "retired or pass-through service), so the service does not need to be quantum ready.",
        }
    if entry.get("state") == "not-applicable":
        return {"state": "not-applicable", "basis": "curated", "rationale": entry["rationale"]}
    exposure, impact = entry["exposure"], entry["impact"]
    value = criticality_value(exposure, impact)
    rationale = (f"{EXPOSURE[exposure][1]} ({EXPOSURE[exposure][0]}) with {IMPACT[impact][1]} impact "
                 f"({IMPACT[impact][0]}): {EXPOSURE[exposure][0]} + {IMPACT[impact][0]} - 1 = {value}.")
    if entry.get("note"):
        rationale += " " + entry["note"]
    return {"state": "scored", "value": value, "exposure": exposure, "impact": impact,
            "basis": "derived", "rationale": rationale}


def apply_criticality(service, factors):
    """Return a copy of `service` with `pqc.criticality` (re)computed, placed right after `pqc.score`."""
    criticality = compute(service, factors.get(service["id"]))
    out = {}
    for k, v in service.items():
        if k == "pqc":
            pqc = {}
            for pk, pv in v.items():
                if pk == "criticality":
                    continue
                pqc[pk] = pv
                if pk == "score":
                    pqc["criticality"] = criticality
            v = pqc
        out[k] = v
    return out


def validate_factors(services, factors):
    """Return a list of problems with the factors file relative to the services."""
    problems = []
    for sid in factors:
        if sid not in services:
            problems.append(f"factors entry for unknown service {sid}")
    for sid, service in services.items():
        entry = factors.get(sid)
        if readiness_not_applicable(service):
            if entry is not None:
                problems.append(f"{sid}: readiness score is not-applicable, so criticality is derived; remove the entry")
        elif entry is None:
            problems.append(f"{sid}: missing criticality factors entry")
        elif entry.get("state") == "not-applicable":
            if not entry.get("rationale") or set(entry) - {"state", "rationale"}:
                problems.append(f"{sid}: a not-applicable entry needs exactly state and rationale")
        elif entry.get("exposure") not in EXPOSURE or entry.get("impact") not in IMPACT \
                or set(entry) - {"exposure", "impact", "note"}:
            problems.append(f"{sid}: entry needs a valid exposure and impact (and optionally a note)")
    return problems


def main(argv):
    check = "--check" in argv
    factors = load_factors()
    paths = sorted(SERVICES.glob("*.json"))
    docs = {p: json.loads(p.read_text(encoding="utf-8")) for p in paths}
    problems = validate_factors({d["id"]: d for d in docs.values()}, factors)
    if problems:
        print("\n".join(problems))
        return 1
    stale = 0
    tally = Counter()
    for path, doc in docs.items():
        updated = apply_criticality(doc, factors)
        crit = updated["pqc"]["criticality"]
        tally[crit.get("value", crit["state"])] += 1
        text = compute_scores.dump(updated)
        if text != path.read_text(encoding="utf-8", newline=""):
            stale += 1
            if not check:
                path.write_text(text, encoding="utf-8", newline="")
    summary = ", ".join(f"{k}: {tally[k]}" for k in sorted(tally, key=str, reverse=True))
    print(f"services: {len(docs)}  {'out of date' if check else 'updated'}: {stale}  criticality -> {summary}")
    return 1 if check and stale else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
