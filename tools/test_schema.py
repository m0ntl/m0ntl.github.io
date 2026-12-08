"""Negative tests: the schema must reject ambiguous or inconsistent data, and the scoring rules must behave.

Usage: python -m unittest tools.test_schema   (from the repo root)
"""
import copy
import json
import sys
import unittest
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

sys.path.insert(0, str(Path(__file__).resolve().parent))
import compute_criticality  # noqa: E402
import compute_scores  # noqa: E402

DATA = Path(__file__).resolve().parent.parent / "data"
SCHEMA = json.loads((DATA / "schema" / "service.schema.json").read_text(encoding="utf-8"))
VALIDATOR = Draft202012Validator(SCHEMA, format_checker=FormatChecker())


def load(name):
    return json.loads((DATA / "services" / f"{name}.json").read_text(encoding="utf-8"))


def errors(doc):
    return [e.message for e in VALIDATOR.iter_errors(doc)]


class SchemaRejects(unittest.TestCase):
    def setUp(self):
        self.pq = load("azure-front-door")        # pq-hybrid endpoint with items
        self.plain = load("azure-key-vault")      # also valid baseline

    def test_baselines_are_valid(self):
        for d in (self.pq, self.plain):
            self.assertEqual(errors(d), [])

    def test_unknown_status(self):
        d = copy.deepcopy(self.pq)
        d["endpoints"][0]["readiness"]["status"] = "unknown"
        self.assertTrue(errors(d))

    def test_pq_status_requires_algorithm_items_and_provider(self):
        d = copy.deepcopy(self.pq)
        del d["endpoints"][0]["algorithms"]["items"]
        self.assertTrue(errors(d))
        d = copy.deepcopy(self.pq)
        del d["endpoints"][0]["readiness"]["provider"]
        self.assertTrue(errors(d))

    def test_non_pq_status_cannot_carry_pq_algorithms(self):
        d = copy.deepcopy(self.pq)
        d["endpoints"][0]["readiness"]["status"] = "not-documented"
        self.assertTrue(errors(d))

    def test_mixed_requires_parts_and_only_mixed_may_have_them(self):
        d = copy.deepcopy(self.plain)
        e = next(x for x in d["endpoints"] if x["readiness"]["status"] == "not-documented")
        e["readiness"] = {"status": "mixed", "parts": [{"scope": "a", "status": "not-applicable"},
                                                       {"scope": "b", "status": "not-documented"}]}
        self.assertEqual(errors(d), [])
        del e["readiness"]["parts"]
        self.assertTrue(errors(d))
        d = copy.deepcopy(self.pq)
        d["endpoints"][0]["readiness"]["status"] = "mixed"
        self.assertTrue(errors(d))

    def test_rejects_removed_1x_fields(self):
        for key, value in (("connectivity", {}), ("sources", [{"url": "https://learn.microsoft.com/"}]),
                           ("descriptionByCategory", {"compute": "x"}), ("schemaVersion", "1.2.0")):
            d = copy.deepcopy(self.pq)
            d[key] = value
            self.assertTrue(errors(d), key)

    def test_other_service_provider_needs_service_id(self):
        d = load("azure-web-application-firewall")
        e = next(x for x in d["endpoints"] if x["readiness"]["status"] == "pq-hybrid-documented")
        del e["readiness"]["provider"]["serviceId"]
        self.assertTrue(errors(d))

    def test_bad_id_empty_text_extra_property(self):
        for mutate in (lambda d: d.update(id="Azure Front Door"),
                       lambda d: d.update(description=""),
                       lambda d: d.update(surprise=1),
                       lambda d: d["endpoints"][0].update(lastVerified="07/12/2026")):
            d = copy.deepcopy(self.pq)
            mutate(d)
            self.assertTrue(errors(d))

    def test_score_value_only_when_scored_and_within_0_to_5(self):
        for mutate in (lambda s: s.update(value=6),
                       lambda s: s.update(state="unknown"),
                       lambda s: s.pop("value"),
                       lambda s: (s.update(basis="curated"), s.pop("rationale"))):
            d = copy.deepcopy(self.pq)
            mutate(d["pqc"]["score"])
            self.assertTrue(errors(d))

    def test_score_is_required_and_endpoints_have_no_coverage(self):
        d = copy.deepcopy(self.pq)
        del d["pqc"]["score"]
        self.assertTrue(errors(d))
        d = copy.deepcopy(self.pq)
        del d["endpoints"][0]["score"]
        self.assertTrue(errors(d))
        d = copy.deepcopy(self.pq)
        d["endpoints"][0]["score"]["coverage"] = {"scored": 1, "relevant": 1}
        self.assertTrue(errors(d))


class ScoreRules(unittest.TestCase):
    def endpoint(self, status, provider=None, items=()):
        readiness = {"status": status}
        if provider:
            readiness["provider"] = {"kind": provider}
        return {"readiness": readiness, "algorithms": {"items": list(items)}}

    def item(self, availability="available", enablement="default-on"):
        return {"availability": availability, "enablement": enablement}

    def test_endpoint_scores(self):
        cases = [
            (self.endpoint("not-applicable"), {"state": "not-applicable"}),
            (self.endpoint("not-documented"), {"state": "unknown"}),
            (self.endpoint("classical-only-documented"), {"state": "scored", "value": 1}),
            (self.endpoint("pq-hybrid-documented", "service", [self.item()]), {"state": "scored", "value": 5}),
            (self.endpoint("pq-hybrid-documented", "service", [self.item(enablement="opt-in")]), {"state": "scored", "value": 4}),
            (self.endpoint("pq-hybrid-documented", "operating-system", [self.item(enablement="opt-in")]), {"state": "scored", "value": 3}),
            (self.endpoint("pq-hybrid-documented", "service", [self.item("preview", "opt-in")]), {"state": "scored", "value": 2}),
            (self.endpoint("pq-hybrid-documented", "service", [self.item(enablement="unspecified")]), {"state": "unknown"}),
        ]
        for endpoint, expected in cases:
            self.assertEqual(compute_scores.derived_endpoint_score(endpoint), expected)

    def test_aggregate_caps_mixed_quantum_safe_and_classical_at_partial(self):
        self.assertEqual(compute_scores.aggregate([5, 1]), 2)
        self.assertEqual(compute_scores.aggregate([4, 0]), 2)
        self.assertEqual(compute_scores.aggregate([5, 3]), 3)
        self.assertEqual(compute_scores.aggregate([1, 1]), 1)

    def test_unknown_endpoints_are_not_guessed(self):
        service = {"id": "x", "endpoints": [dict(self.endpoint("not-documented"), id="a")]}
        score, _ = compute_scores.compute(service, {}, {})
        self.assertEqual(score["state"], "unknown")
        self.assertEqual(score["coverage"], {"scored": 0, "relevant": 1})

    def test_stored_scores_are_current(self):
        svc, ep = compute_scores.load_overrides()
        for path in sorted((DATA / "services").glob("*.json")):
            doc = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(compute_scores.apply_scores(doc, svc, ep), doc, path.name)


class CriticalityRules(unittest.TestCase):
    def test_schema_rejects_inconsistent_criticality(self):
        base = load("azure-front-door")
        self.assertEqual(base["pqc"]["criticality"]["value"], 5)
        for mutate in (lambda c: c.update(value=6),
                       lambda c: c.pop("exposure"),
                       lambda c: c.update(exposure="public"),
                       lambda c: c.update(state="not-applicable"),
                       lambda c: c.update(state="unknown")):
            d = copy.deepcopy(base)
            mutate(d["pqc"]["criticality"])
            self.assertTrue(errors(d))
        d = copy.deepcopy(base)
        del d["pqc"]["criticality"]
        self.assertTrue(errors(d))

    def test_value_is_exposure_plus_impact_minus_one(self):
        corners = [("internet-facing", "critical", 5), ("internet-facing", "low", 2),
                   ("customer-network", "high", 3), ("internal", "moderate", 1), ("internal", "low", 0)]
        for exposure, impact, expected in corners:
            self.assertEqual(compute_criticality.criticality_value(exposure, impact), expected)

    def test_not_applicable_readiness_is_not_applicable_criticality(self):
        result = compute_criticality.compute({}, None)
        self.assertEqual((result["state"], result["basis"]), ("not-applicable", "derived"))
        self.assertNotIn("value", result)

    def test_factors_must_cover_every_service_except_not_applicable_readiness(self):
        na = {"id": "a", "pqc": {"score": {"state": "not-applicable"}}}
        scored = {"id": "b", "pqc": {"score": {"state": "unknown"}}}
        services = {"a": na, "b": scored}
        self.assertEqual(compute_criticality.validate_factors(services, {"b": {"exposure": "internal", "impact": "low"}}), [])
        self.assertEqual(len(compute_criticality.validate_factors(services, {})), 1)
        self.assertEqual(len(compute_criticality.validate_factors(
            services, {"a": {"exposure": "internal", "impact": "low"}, "b": {"exposure": "internal", "impact": "low"}})), 1)

    def test_stored_criticality_is_current(self):
        factors = compute_criticality.load_factors()
        for path in sorted((DATA / "services").glob("*.json")):
            doc = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(compute_criticality.apply_criticality(doc, factors), doc, path.name)


if __name__ == "__main__":
    unittest.main()
