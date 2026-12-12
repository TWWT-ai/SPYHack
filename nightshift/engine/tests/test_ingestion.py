import hashlib
import json
from datetime import datetime, timezone

import pytest
from nightshift.engine.ingestion import feeds
from nightshift.engine.models import Source


def test_canonical_cve_join():
    assert feeds.canonical_cve(" cve-2024-3400 ") == "CVE-2024-3400"
    with pytest.raises(ValueError, match="Invalid CVE"):
        feeds.canonical_cve("CVE-2024-34x0")


def test_duplicate_source_rejected():
    with pytest.raises(ValueError, match="Duplicate"):
        feeds.index_unique([{"cve": "CVE-2024-3400"}, {"cve": "cve-2024-3400"}], "cve")


def sources():
    return {key: Source(name=key, url="https://example.org/" + key, retrieved_at=datetime.now(timezone.utc)) for key in ("kev", "epss")}


def test_missing_scores_stay_null_and_unknown_ransomware():
    rows = feeds.normalise({"vulnerabilities": []}, {"data": []}, {}, sources())
    assert all(v.epss_probability is None and v.cvss_score is None for v in rows)
    assert all(v.ransomware == "Unknown" and v.kev is False for v in rows)
    assert "epss_probability" in rows[0].missing_fields


def test_exact_cve_join_not_row_position():
    rows = feeds.normalise({"vulnerabilities": [{"cveID": "CVE-2024-3400", "knownRansomwareCampaignUse": "Unknown", "dateAdded": "2024-04-12"}]},
                           {"data": [{"cve": "cve-2024-3400", "epss": "0.123", "percentile": "0.9", "date": "2026-12-11"}]}, {}, sources())
    matched = next(v for v in rows if v.cve_id == "CVE-2024-3400")
    assert matched.kev is True and matched.epss_probability == .123 and matched.ransomware == "Unknown"
    assert rows[0].epss_probability is None


def test_wrong_nvd_response_rejected():
    with pytest.raises(ValueError, match="Wrong NVD CVE"):
        feeds.normalise({"vulnerabilities": []}, {"data": []}, {"CVE-2024-3400": {"vulnerabilities": [{"cve": {"id": "CVE-2020-3452"}}]}}, sources())


def test_out_of_range_epss_rejected():
    with pytest.raises(ValueError):
        feeds.normalise({"vulnerabilities": []}, {"data": [{"cve": "CVE-2024-3400", "epss": "1.2", "percentile": ".9", "date": "2026-12-11"}]}, {}, sources())


@pytest.mark.parametrize("kev,epss", [({}, {"data": []}), ({"vulnerabilities": [], "count": 1}, {"data": []}), ({"vulnerabilities": []}, {"data": [], "total": 9})])
def test_incomplete_feed_never_becomes_negative_evidence(kev, epss):
    with pytest.raises(ValueError):
        feeds.normalise(kev, epss, {}, sources())


def test_cache_integrity_without_network(tmp_path, monkeypatch):
    monkeypatch.setattr(feeds, "DATA", tmp_path)
    raw = tmp_path / "raw"
    raw.mkdir()
    payload = b'{"data": []}'
    (raw / "epss.json").write_bytes(payload)
    entry = {"name": "FIRST EPSS", "url": "https://example.org", "retrieved_at": datetime.now(timezone.utc).isoformat(), "sha256": hashlib.sha256(payload).hexdigest()}
    (raw / "manifest.json").write_text(json.dumps({"epss.json": entry}))
    monkeypatch.setattr(feeds, "urlopen", lambda *args, **kwargs: pytest.fail("Fresh cache must not use network"))
    assert feeds.cached_fetch("https://example.org", "epss.json")[0] == {"data": []}
    (raw / "epss.json").write_bytes(b"tampered")
    with pytest.raises(ValueError, match="checksum"):
        feeds.cached_fetch("https://example.org", "epss.json")


def test_public_cache_provenance(intelligence):
    assert len(intelligence) == 9
    assert all(v.sources and all(s.retrieved_at.tzinfo for s in v.sources) for v in intelligence)
    assert all(v.inclusion_reason.startswith("Individually curated") for v in intelligence)
    manifest = json.loads((feeds.DATA / "raw" / "manifest.json").read_text())
    for filename, metadata in manifest.items():
        assert hashlib.sha256((feeds.DATA / "raw" / filename).read_bytes()).hexdigest() == metadata["sha256"]
