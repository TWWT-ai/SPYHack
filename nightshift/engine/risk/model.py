"""Transparent risk indices, not calibrated attack probabilities."""
from nightshift.engine.models import Inventory, OptimiseRequest, RiskSummary, Vulnerability

RISK_ASSUMPTIONS = [
    "Risk configuration is explicit in the request. Defaults: allocated clinical criticality × synthetic exposure × max over bundled CVEs of [(CVSS/10) × (0.15 + 0.50×EPSS + 0.35×KEV urgency)].",
    "Observed KEV membership has urgency 1; unlisted membership has urgency 0, not a claim of no exploitation. Unknown membership uses the scenario assumption.",
    "Each service's criticality is allocated across its unique gateway dependencies in proportion to capacity; this avoids repeating its full impact for every gateway.",
    "Default bundled CVE aggregation uses a maximum to avoid summing overlapping attack paths. Optional capped_sum is an alternative index, not a claim of independent exploitation probabilities.",
    "Scenario probabilities, missing-score imputations, exposure multipliers and coefficients are modelling choices, not fitted estimates.",
    "CVSS measures technical severity; EPSS is a dated global 30-day exploitation signal, used as an index feature without converting it to hospital attack probability.",
]


def build_risks(inventory: Inventory, vulnerabilities: list[Vulnerability], request: OptimiseRequest) -> list[RiskSummary]:
    indexed = {v.cve_id: v for v in vulnerabilities}
    if len(indexed) != len(vulnerabilities):
        raise ValueError("Duplicate CVE records in intelligence")
    gateways = {g.id: g for g in inventory.gateways}
    summaries = []
    for gateway in inventory.gateways:
        unknown = set(gateway.vulnerability_ids) - set(indexed)
        if unknown:
            raise ValueError(f"{gateway.id} references unknown CVEs: {sorted(unknown)}")
        cves = [indexed[c] for c in gateway.vulnerability_ids]
        impact = sum(s.criticality * gateway.capacity / sum(gateways[i].capacity for i in s.gateway_ids)
                     for s in inventory.services if gateway.id in s.gateway_ids)
        scenario_risks = {}
        for scenario in request.scenarios:
            priorities = []
            for v in cves:
                severity = v.cvss_score if v.cvss_score is not None else scenario.missing_cvss
                if scenario.cvss_conflict_policy == "maximum" and v.cvss_score is not None:
                    severity = max([severity] + [a["score"] for a in v.cvss_alternatives if a.get("version") == v.cvss_version])
                epss = v.epss_probability if v.epss_probability is not None else scenario.missing_epss
                epss = min(1, epss * scenario.epss_multiplier)
                kev = 1 if v.kev is True else 0 if v.kev is False else scenario.unknown_kev_urgency
                config = request.risk_model
                priorities.append((severity / 10) ** config.severity_exponent * (config.base_weight + config.epss_weight * epss + config.kev_weight * kev))
            aggregate = max(priorities, default=0) if request.risk_model.aggregation == "max" else min(1, sum(priorities))
            weighted_impact = (1 - request.risk_model.clinical_weight) + request.risk_model.clinical_weight * impact
            scenario_risks[scenario.id] = weighted_impact * gateway.exposure ** request.risk_model.exposure_exponent * aggregate
        nominal = request.scenarios[0]
        missing = sorted({f"{v.cve_id}:{f}" for v in cves for f in v.missing_fields})
        # Also flag missing values even if a custom caller omitted metadata flags.
        missing = sorted(set(missing) | {f"{v.cve_id}:{field}" for v in cves for field in ("epss_probability", "cvss_score", "kev") if getattr(v, field) is None})
        explanations = [
            f"{len(cves)} CVE(s) bundled into one update; CVE aggregation={request.risk_model.aggregation} (a model index, not a probabilistic independence claim).",
            f"Allocated clinical criticality {impact:.3f}; synthetic exposure factor {gateway.exposure:.2f}.",
            "Service dependencies: " + ", ".join(s.name for s in inventory.services if gateway.id in s.gateway_ids),
        ]
        for v in cves:
            explanations.append(f"{v.cve_id}: CVSS {v.cvss_score if v.cvss_score is not None else 'missing'} ({v.cvss_version or 'unknown version'}); EPSS {v.epss_probability if v.epss_probability is not None else 'missing'} as of {v.epss_date or 'unknown date'}; KEV {'listed' if v.kev else 'not listed' if v.kev is False else 'unknown'}; ransomware association {v.ransomware}.")
        explanations.append("Missing values use scenario-specific assumptions: " + ", ".join(f"{s.id}: EPSS={s.missing_epss}, CVSS={s.missing_cvss}, unknown KEV={s.unknown_kev_urgency}" for s in request.scenarios))
        explanations.append("Risk configuration: " + request.risk_model.model_dump_json())
        summaries.append(RiskSummary(
            gateway_id=gateway.id, scenario_risks=scenario_risks,
            expected_risk=sum(s.probability * scenario_risks[s.id] for s in request.scenarios),
            worst_case_risk=max(scenario_risks.values()),
            cvss_priority=max((v.cvss_score if v.cvss_score is not None else nominal.missing_cvss for v in cves), default=0),
            epss_priority=max((v.epss_probability if v.epss_probability is not None else nominal.missing_epss for v in cves), default=0),
            kev_count=sum(v.kev is True for v in cves), missing_fields=missing, explanation=explanations,
        ))
    return summaries
