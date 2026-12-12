import pytest
from nightshift.engine.models import Inventory, OptimiseRequest
from nightshift.engine.risk import build_risks
from nightshift.engine.simulation.inventory import make_inventory


def test_interpretable_risk_formula(tiny, request_config, simple_vulnerability):
    risks = build_risks(tiny, [simple_vulnerability], request_config)
    # Each of two gateways gets half of clinical weight 10. Severity .8; urgency .15+.5*.2.
    assert risks[0].scenario_risks["nominal"] == pytest.approx(1.0)
    simple_vulnerability.kev = True
    with_kev = build_risks(tiny, [simple_vulnerability], request_config)
    assert with_kev[0].scenario_risks["nominal"] == pytest.approx(2.4)


def test_missing_epss_creates_positive_uncertain_risk(tiny, request_config, simple_vulnerability):
    simple_vulnerability.epss_probability = None
    risks = build_risks(tiny, [simple_vulnerability], request_config)
    assert risks[0].scenario_risks["nominal"] > 0
    assert risks[0].scenario_risks["missing-data-stress"] > risks[0].scenario_risks["nominal"]
    assert any("epss_probability" in value for value in risks[0].missing_fields)


def test_shared_service_impact_not_duplicated(tiny, request_config, simple_vulnerability):
    both = build_risks(tiny, [simple_vulnerability], request_config)
    one = tiny.model_copy(deep=True)
    one.gateways = one.gateways[:1]
    one.services[0].gateway_ids = ["a"]
    assert sum(r.scenario_risks["nominal"] for r in both) == pytest.approx(build_risks(one, [simple_vulnerability], request_config)[0].scenario_risks["nominal"])


def test_overlapping_cves_do_not_sum(tiny, request_config, simple_vulnerability):
    other = simple_vulnerability.model_copy(update={"cve_id": "CVE-2020-3452"})
    before = build_risks(tiny, [simple_vulnerability], request_config)
    tiny.gateways[0].vulnerability_ids.append(other.cve_id)
    after = build_risks(tiny, [simple_vulnerability, other], request_config)
    assert before[0].scenario_risks == after[0].scenario_risks


def test_conflicting_scores_stress_only_same_cvss_version(tiny, request_config, simple_vulnerability):
    simple_vulnerability.cvss_alternatives = [{"version": "3.1", "score": 10}, {"version": "2.0", "score": 9}]
    risks = build_risks(tiny, [simple_vulnerability], request_config)
    assert risks[0].scenario_risks["missing-data-stress"] > risks[0].scenario_risks["nominal"]


def test_unknown_cve_and_duplicate_data_rejected(tiny, request_config, simple_vulnerability):
    with pytest.raises(ValueError, match="unknown CVEs"):
        build_risks(tiny, [], request_config)
    with pytest.raises(ValueError, match="Duplicate CVE"):
        build_risks(tiny, [simple_vulnerability, simple_vulnerability], request_config)


def test_inventory_references_and_duplicates_rejected(tiny):
    payload = tiny.model_dump()
    payload["services"][0]["gateway_ids"].append("absent")
    with pytest.raises(ValueError, match="Unknown gateway"):
        Inventory.model_validate(payload)
    payload = tiny.model_dump()
    payload["gateways"][0]["vulnerability_ids"] *= 2
    with pytest.raises(ValueError, match="Duplicate vulnerability"):
        Inventory.model_validate(payload)


def test_reproducible_simulations_and_size_range(intelligence):
    assert make_inventory(intelligence, seed=7) == make_inventory(intelligence, seed=7)
    assert make_inventory(intelligence, seed=7) != make_inventory(intelligence, seed=99)
    assert [len(make_inventory(intelligence, replicas=n).gateways) for n in (2, 3, 5)] == [8, 12, 20]
