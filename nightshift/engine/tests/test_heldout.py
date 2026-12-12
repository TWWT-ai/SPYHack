import copy
from itertools import product

import pytest
from nightshift.engine.models import OptimiseRequest, Scenario
from nightshift.engine.evaluation import heldout
from nightshift.engine.optimisation.scheduler import schedule
from nightshift.engine.optimisation.validation import evaluate_schedule, validate_schedule


def small_decision_spec():
    spec = heldout.protocol([7], [8], 1)["decision"]
    return {**spec, "topologies": ["standard"], "observation_modes": ["random_missing"],
            "methods": ["nightshift", "expected"], "risk_sensitivity": {}, "lambda_sensitivity": []}


def test_freezing_does_not_generate_or_receive_test_worlds(intelligence, monkeypatch):
    def forbidden(*args, **kwargs):
        pytest.fail("Held-out generator must not be called before decisions are frozen")
    monkeypatch.setattr(heldout, "heldout_world", forbidden)
    frozen = heldout.freeze_decisions(intelligence, small_decision_spec())
    assert len(frozen) == 1 and set(frozen[0]["policies"]) == {"nightshift", "expected"}


def test_world_generation_is_seeded_and_does_not_mutate_frozen_decisions(intelligence):
    frozen = heldout.freeze_decisions(intelligence, small_decision_spec())
    before = heldout.digest(heldout.serialise_frozen(frozen))
    a = heldout.heldout_world(frozen[0], intelligence, "family_correlated", 0)
    b = heldout.heldout_world(frozen[0], intelligence, "family_correlated", 0)
    c = heldout.heldout_world(frozen[0], intelligence, "family_correlated", 0, namespace="different-test-stream")
    assert a[1:] == b[1:] and a[1:] != c[1:]
    assert heldout.digest(heldout.serialise_frozen(frozen)) == before


def test_masked_observations_do_not_erase_latent_risk_or_leave_score_alternatives(intelligence):
    frozen = heldout.freeze_decisions(intelligence, small_decision_spec())
    observed = frozen[0]["observations"]
    assert any(v.epss_probability is None for v in observed)
    for v in observed:
        if v.cvss_score is None:
            assert v.cvss_alternatives == [] and v.cvss_vector is None
        if v.kev is None:
            assert v.kev_added_date is None
    _, risks, audit = heldout.heldout_world(frozen[0], intelligence, "independent_signals", 0)
    assert all(r.expected_risk > 0 for r in risks)
    assert all(v["epss"] is not None for v in audit["latent_observations"])


def test_oracle_regret_bounds_cover_exhaustive_true_optimum(tiny, simple_vulnerability):
    req = OptimiseRequest(horizon_slots=3, slot_minutes=60, engineers=1, risk_aversion=0,
                          scenarios=[Scenario(id="realised", probability=1, missing_epss=.5, missing_cvss=7)])
    risks = heldout.build_risks(tiny, [simple_vulnerability], req)
    risks[0].scenario_risks["realised"] = 1.000049
    risks[1].scenario_risks["realised"] = .999951
    from nightshift.engine.tests.test_scheduler import job
    values = []
    for starts in product((None, 0, 1, 2), repeat=2):
        jobs = [job(g.id, s, s + 1) for g, s in zip(tiny.gateways, starts) if s is not None]
        if validate_schedule(tiny, req, jobs).valid:
            values.append(evaluate_schedule(tiny, req, jobs, risks)[0]["cumulative_risk"])
    oracle = schedule(tiny, [simple_vulnerability], req, "expected", risk_override=risks)
    lower, upper, tolerance = heldout.oracle_regret_bounds(oracle, values, 3, 60, 2)
    assert lower <= min(values) <= upper + 1e-10
    assert tolerance == pytest.approx(.0003)


def test_topology_variants_are_valid_known_inputs(intelligence):
    standard = heldout.topology_inventory(intelligence, 7, 12, "standard")
    mixed = heldout.topology_inventory(intelligence, 7, 12, "heterogeneous")
    assert standard != mixed
    assert validate_schedule(mixed, OptimiseRequest(), []).valid
