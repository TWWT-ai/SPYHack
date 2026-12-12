"""Transparent risk indices, not calibrated attack probabilities."""
from nightshift.engine.models import Inventory, OptimiseRequest, RiskSummary, Vulnerability

RISK_ASSUMPTIONS = [
    "Risk index = allocated clinical criticality × synthetic exposure × max over bundled CVEs of [(CVSS/10) × (0.15 + 0.50×EPSS + 0.35×KEV urgency)].",
    "Observed KEV membership has urgency 1; unlisted membership has urgency 0, not a claim of no exploitation. Unknown membership uses the scenario assumption.",
    "Each service's criticality is allocated across its unique gateway dependencies in proportion to capacity; this avoids repeating its full impact for every gateway.",
    "Bundled CVE scores use a maximum rather than a sum, conservatively avoiding duplicate overlapping attack paths; independent attack paths may be understated.",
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
                priorities.append((severity / 10) * (0.15 + 0.50 * epss + 0.35 * kev))
            scenario_risks[scenario.id] = impact * gateway.exposure * max(priorities, default=0)
        nominal = request.scenarios[0]
        missing = sorted({f"{v.cve_id}:{f}" for v in cves for f in v.missing_fields})
        # Also flag missing values even if a custom caller omitted metadata flags.
        missing = sorted(set(missing) | {f"{v.cve_id}:{field}" for v in cves for field in ("epss_probability", "cvss_score", "kev") if getattr(v, field) is None})
        explanations = [
            f"{len(cves)} CVE(s) bundled into one update; overlapping vulnerability contributions use the maximum, not a sum.",
            f"Allocated clinical criticality {impact:.3f}; synthetic exposure factor {gateway.exposure:.2f}.",
            "Service dependencies: " + ", ".join(s.name for s in inventory.services if gateway.id in s.gateway_ids),
        ]
        for v in cves:
            explanations.append(f"{v.cve_id}: CVSS {v.cvss_score if v.cvss_score is not None else 'missing'} ({v.cvss_version or 'unknown version'}); EPSS {v.epss_probability if v.epss_probability is not None else 'missing'} as of {v.epss_date or 'unknown date'}; KEV {'listed' if v.kev else 'not listed' if v.kev is False else 'unknown'}; ransomware association {v.ransomware}.")
        explanations.append("Missing values use scenario-specific assumptions: " + ", ".join(f"{s.id}: EPSS={s.missing_epss}, CVSS={s.missing_cvss}, unknown KEV={s.unknown_kev_urgency}" for s in request.scenarios))
        summaries.append(RiskSummary(
            gateway_id=gateway.id, scenario_risks=scenario_risks,
            expected_risk=sum(s.probability * scenario_risks[s.id] for s in request.scenarios),
            worst_case_risk=max(scenario_risks.values()),
            cvss_priority=max((v.cvss_score if v.cvss_score is not None else nominal.missing_cvss for v in cves), default=0),
            epss_priority=max((v.epss_probability if v.epss_probability is not None else nominal.missing_epss for v in cves), default=0),
            kev_count=sum(v.kev is True for v in cves), missing_fields=missing, explanation=explanations,
        ))
    return summaries
