import pytest
from nightshift.engine.models import Gateway, Inventory, Service, Vulnerability, Window, OptimiseRequest
from nightshift.engine.ingestion.feeds import load_vulnerabilities


@pytest.fixture
def intelligence():
    return load_vulnerabilities()


@pytest.fixture
def tiny():
    gateways = [Gateway(id=i, name=i, product="Test VPN", vulnerability_ids=["CVE-2024-3400"], redundancy_group="pair", capacity=1, patch_duration_slots=1, maintenance_windows=[Window(start=0, end=3)]) for i in ("a", "b")]
    return Inventory(id="tiny", name="Fictional test", gateways=gateways, services=[Service(id="care", name="Care", criticality=10, minimum_capacity=1, gateway_ids=["a", "b"])])


@pytest.fixture
def request_config():
    return OptimiseRequest(horizon_slots=3, engineers=1, slot_minutes=60, solver_seconds=2, include_baselines=False)


@pytest.fixture
def simple_vulnerability():
    return Vulnerability(cve_id="CVE-2024-3400", vendor="Test", product="Test VPN", description="Test evidence", cvss_score=8, cvss_version="3.1", epss_probability=.2, kev=False, inclusion_reason="Unit test only")
