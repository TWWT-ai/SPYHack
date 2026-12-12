from __future__ import annotations

import random
import networkx as nx

from nightshift.engine.models import Gateway, Inventory, Service, Vulnerability, Window

ASSUMPTIONS = [
    "All hospital topology, capacity, staffing, exposure and criticality are fictional; no real NHS inventory is used.",
    "A gateway update bundles its listed CVEs; its specific firmware compatibility and patch paths are synthetic assumptions, not deployment advice.",
    "Capacity is measured in synthetic units and is reserved per service; simultaneous cross-service contention is not modelled.",
    "Maintenance removes the gateway's full service capacity for its entire half-open interval; failover is instantaneous in this prototype.",
    "Risk remains until update completion, including during maintenance; deferred jobs retain risk to the horizon.",
    "Slot durations and maintenance windows are configurable modelling inputs, not observed clinical operating windows.",
]


def make_inventory(vulnerabilities: list[Vulnerability], scenario="demo", seed=42, replicas=3) -> Inventory:
    if replicas not in (2, 3, 4, 5):
        raise ValueError("Use 2–5 synthetic replicas per group (8–20 gateways)")
    rng = random.Random(seed)
    groups = [
        ("clinical", "FortiOS SSL VPN", ["CVE-2023-27997", "CVE-2022-42475", "CVE-2024-21762"], "Remote electronic patient records", 10),
        ("staff", "PAN-OS GlobalProtect", ["CVE-2024-3400"], "Clinical staff connectivity", 8),
        ("diagnostics", "Ivanti Connect Secure", ["CVE-2023-46805", "CVE-2024-21887"], "Diagnostic support", 9),
        ("operations", "Cisco ASA remote-access VPN", ["CVE-2020-3452", "CVE-2023-20269"], "Hospital IT administration", 5),
    ]
    available = {v.cve_id for v in vulnerabilities}
    gateways, services = [], []
    for group, product, cves, service_name, criticality in groups:
        ids = []
        for j in range(replicas):
            identifier = f"gw-{group}-{j + 1:02}"
            ids.append(identifier)
            selected = [cves[j % len(cves)]]
            if j == 0 and len(cves) > 1:
                selected = cves[:2]
            if not set(selected) <= available:
                raise ValueError(f"Missing cached intelligence: {set(selected) - available}")
            gateways.append(Gateway(
                id=identifier, name=f"{group.title()} {chr(65 + j)}", product=product,
                vulnerability_ids=selected, redundancy_group=group, capacity=100,
                patch_duration_slots=rng.choice([2, 2, 3]), engineers_required=1 if j != 2 else rng.choice([1, 2]),
                maintenance_windows=[Window(start=0 if j != 1 else 2, end=16 if j != 2 else 12)],
                patch_available_slot=0 if j != 2 else 3,
                exposure=round(rng.uniform(0.65, 1.2), 2),
            ))
        services.append(Service(id=f"svc-{group}", name=service_name, criticality=criticality, minimum_capacity=(replicas - 1) * 100, gateway_ids=ids))
    services.append(Service(id="svc-third-party", name="Approved third-party maintenance", criticality=4, minimum_capacity=100, gateway_ids=["gw-operations-01", f"gw-diagnostics-{replicas:02}", "gw-operations-02"]))
    if scenario == "reduced-windows":
        for g in gateways:
            g.maintenance_windows = [Window(start=2, end=7)]
    elif scenario == "redundancy-loss":
        gateways[0].initially_available = False
    elif scenario == "high-demand":
        for s in services[:4]:
            s.minimum_capacity = replicas * 100
    elif scenario not in ("demo", "missing-intelligence", "limited-engineers", "uncertain-inputs"):
        raise ValueError(f"Unknown synthetic scenario {scenario}")
    return Inventory(id=scenario, name="Alder Vale Hospital Trust", gateways=gateways, services=services, assumptions=ASSUMPTIONS)


def scenario_intelligence(vulnerabilities, scenario):
    records = [v.model_copy(deep=True) for v in vulnerabilities]
    if scenario in ("missing-intelligence", "uncertain-inputs"):
        for i, v in enumerate(records):
            if i % 2 == 0:
                v.epss_probability = None
                v.epss_percentile = None
                v.epss_date = None
                v.missing_fields = sorted(set(v.missing_fields + ["epss_probability", "epss_percentile", "epss_date"]))
            if scenario == "uncertain-inputs" and i % 3 == 0:
                v.cvss_score = None
                v.kev = None
                v.missing_fields = sorted(set(v.missing_fields + ["cvss_score", "kev"]))
    return records


def dependency_graph(inventory: Inventory) -> dict:
    graph = nx.DiGraph()
    for gateway in inventory.gateways:
        graph.add_node(gateway.id, kind="gateway", label=gateway.name, capacity=gateway.capacity, redundancy_group=gateway.redundancy_group)
    for service in inventory.services:
        graph.add_node(service.id, kind="service", label=service.name, criticality=service.criticality, minimum_capacity=service.minimum_capacity)
        for identifier in service.gateway_ids:
            graph.add_edge(identifier, service.id, relationship="supports")
    return {"synthetic": True, "nodes": [{"id": k, **v} for k, v in graph.nodes(data=True)], "edges": [{"source": a, "target": b, **v} for a, b, v in graph.edges(data=True)]}
