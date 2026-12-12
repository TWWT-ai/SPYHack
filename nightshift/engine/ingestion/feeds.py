"""CVE-keyed public-feed ingestion with immutable raw payloads and provenance."""
from __future__ import annotations

import csv
import hashlib
import json
import math
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

from nightshift.engine.models import Source, Vulnerability

DATA = Path(__file__).resolve().parents[2] / "datasets"
CISA = "https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json"
EPSS = "https://api.first.org/data/v1/epss"
NVD = "https://services.nvd.nist.gov/rest/json/cves/2.0"

# Explicit reviewed CVEs, never a blanket vendor match. Evidence is retained per CVE.
PRODUCT_SCOPE = {
    "CVE-2018-13379": ("Fortinet", "FortiOS SSL VPN", "https://www.fortiguard.com/psirt/FG-IR-18-384"),
    "CVE-2022-42475": ("Fortinet", "FortiOS SSL VPN", "https://www.fortiguard.com/psirt/FG-IR-22-398"),
    "CVE-2023-27997": ("Fortinet", "FortiOS SSL VPN", "https://www.fortiguard.com/psirt/FG-IR-23-097"),
    "CVE-2024-21762": ("Fortinet", "FortiOS SSL VPN", "https://www.fortiguard.com/psirt/FG-IR-24-015"),
    "CVE-2024-3400": ("Palo Alto Networks", "PAN-OS GlobalProtect", "https://security.paloaltonetworks.com/CVE-2024-3400"),
    "CVE-2023-46805": ("Ivanti", "Ivanti Connect Secure", "https://www.cisa.gov/news-events/cybersecurity-advisories/aa24-060b"),
    "CVE-2024-21887": ("Ivanti", "Ivanti Connect Secure", "https://www.cisa.gov/news-events/cybersecurity-advisories/aa24-060b"),
    "CVE-2020-3452": ("Cisco", "Cisco ASA remote-access VPN", "https://sec.cloudapps.cisco.com/security/center/content/CiscoSecurityAdvisory/cisco-sa-asaftd-ro-path-KJuQhB86"),
    "CVE-2023-20269": ("Cisco", "Cisco ASA remote-access VPN", "https://sec.cloudapps.cisco.com/security/center/content/CiscoSecurityAdvisory/cisco-sa-asaftd-ravpn-auth-8LyfCkeC"),
}


def canonical_cve(value: str) -> str:
    value = value.strip().upper()
    if not re.fullmatch(r"CVE-\d{4}-\d{4,}", value):
        raise ValueError(f"Invalid CVE identifier: {value!r}")
    return value


def index_unique(rows: list[dict], key: str) -> dict[str, dict]:
    indexed = {}
    for row in rows:
        identifier = canonical_cve(row[key])
        if identifier in indexed:
            raise ValueError(f"Duplicate {identifier} in source")
        indexed[identifier] = row
    return indexed


def cached_fetch(url: str, filename: str, *, force=False, max_age_hours=24, data_dir=None) -> tuple[dict, Source]:
    raw = (Path(data_dir) if data_dir else DATA) / "raw"
    raw.mkdir(parents=True, exist_ok=True)
    manifest_path = raw / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    entry = manifest.get(filename)
    path = raw / filename
    now = datetime.now(timezone.utc)
    if entry and entry["url"] == url and path.exists():
        age = (now - datetime.fromisoformat(entry["retrieved_at"])).total_seconds()
        if not force and age < max_age_hours * 3600:
            payload = path.read_bytes()
            if hashlib.sha256(payload).hexdigest() != entry["sha256"]:
                raise ValueError(f"Raw cache checksum mismatch: {filename}")
            return json.loads(payload), Source(name=entry["name"], url=entry["url"], retrieved_at=entry["retrieved_at"])
    request = Request(url, headers={"User-Agent": "NIGHTSHIFT-research-prototype/0.1", "Accept": "application/json"})
    with urlopen(request, timeout=30) as response:
        payload = response.read(16 * 1024 * 1024)
    document = json.loads(payload)
    # Parse before replacing a valid cache; preserve timestamped raw snapshots on refresh.
    stamp = now.strftime("%Y%m%dT%H%M%SZ")
    snapshot = raw / f"{Path(filename).stem}-{stamp}.json"
    snapshot.write_bytes(payload)
    path.write_bytes(payload)
    source = Source(name="CISA KEV" if filename == "kev.json" else "FIRST EPSS" if filename == "epss.json" else "NIST NVD", url=url, retrieved_at=now)
    manifest[filename] = {**source.model_dump(mode="json"), "sha256": hashlib.sha256(payload).hexdigest(), "snapshot": snapshot.name}
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8", newline="\n")
    return document, source


def normalise(kev: dict, epss: dict, nvd: dict[str, dict], sources: dict[str, Source], product_scope=None) -> list[Vulnerability]:
    if not isinstance(kev.get("vulnerabilities"), list) or not isinstance(epss.get("data"), list):
        raise ValueError("Required feed collection missing; cannot infer catalog absence")
    if "count" in kev and kev["count"] != len(kev["vulnerabilities"]):
        raise ValueError("Incomplete KEV catalog")
    if "total" in epss and int(epss["total"]) != len(epss["data"]):
        raise ValueError("Incomplete EPSS response; pagination is required")
    kev_index = index_unique(kev["vulnerabilities"], "cveID")
    epss_index = index_unique(epss["data"], "cve")
    records = []
    for identifier, (vendor, product, advisory) in (product_scope if product_scope is not None else PRODUCT_SCOPE).items():
        k = kev_index.get(identifier)
        e = epss_index.get(identifier)
        nvd_rows = nvd.get(identifier, {}).get("vulnerabilities", [])
        if len(nvd_rows) > 1:
            raise ValueError(f"Multiple NVD records for {identifier}")
        n = nvd_rows[0]["cve"] if nvd_rows else {}
        if n and canonical_cve(n["id"]) != identifier:
            raise ValueError(f"Wrong NVD CVE join: {identifier}")
        cvss = None
        selected_metric = None
        alternatives = []
        for version in ("cvssMetricV40", "cvssMetricV31", "cvssMetricV30", "cvssMetricV2"):
            candidates = n.get("metrics", {}).get(version, [])
            alternatives.extend({"score": m["cvssData"]["baseScore"], "version": m["cvssData"]["version"], "source": m.get("source"), "vector": m["cvssData"].get("vectorString")} for m in candidates)
            if candidates and selected_metric is None:
                selected_metric = sorted(candidates, key=lambda m: (m.get("type") != "Primary", m.get("source", "")))[0]
                cvss = selected_metric["cvssData"]
        if any(not isinstance(a["score"], (int, float)) or not math.isfinite(a["score"]) or not 0 <= a["score"] <= 10 for a in alternatives):
            raise ValueError(f"Invalid CVSS alternative on {identifier}")
        missing = []
        if not cvss:
            missing += ["cvss_score", "cvss_version"]
        if len({a["score"] for a in alternatives if cvss and a["version"] == cvss["version"]}) > 1:
            missing.append("conflicting_cvss_scores")
        if not e:
            missing += ["epss_probability", "epss_percentile", "epss_date"]
        if not n.get("published"):
            missing.append("published_at")
        if not k or k.get("knownRansomwareCampaignUse") != "Known":
            missing.append("ransomware_association_unknown")
        description = next((d["value"] for d in n.get("descriptions", []) if d["lang"] == "en"), k.get("shortDescription", "") if k else "Description unavailable in cached feeds")
        provenance = [sources["kev"], sources["epss"]]
        if identifier in sources:
            provenance.append(sources[identifier])
        # The inclusion URL is an explicit scope reference, not a claim it was fetched by this pipeline.
        records.append(Vulnerability(
            cve_id=identifier, vendor=vendor, product=product, description=description,
            published_at=(lambda d: d if d.tzinfo else d.replace(tzinfo=timezone.utc))(datetime.fromisoformat(n["published"].replace("Z", "+00:00"))) if n.get("published") else None,
            cvss_score=cvss.get("baseScore") if cvss else None,
            cvss_version=cvss.get("version") if cvss else None,
            cvss_source=selected_metric.get("source") if selected_metric else None,
            cvss_vector=cvss.get("vectorString") if cvss else None,
            cvss_alternatives=alternatives,
            epss_probability=float(e["epss"]) if e else None,
            epss_percentile=float(e["percentile"]) if e else None,
            epss_date=e["date"] if e else None,
            kev=k is not None, kev_added_date=k.get("dateAdded") if k else None,
            ransomware="Known" if k and k.get("knownRansomwareCampaignUse") == "Known" else "Unknown",
            sources=provenance, missing_fields=missing,
            inclusion_reason=f"Individually curated remote-access gateway vulnerability; deployability depends on affected release and feature configuration. Scope evidence: {advisory}",
        ))
    return records


def save_processed(records: list[Vulnerability], data_dir=None) -> None:
    processed = (Path(data_dir) if data_dir else DATA) / "processed"
    processed.mkdir(parents=True, exist_ok=True)
    rows = [v.model_dump(mode="json") for v in records]
    (processed / "vulnerabilities.json").write_text(json.dumps(rows, indent=2), encoding="utf-8")
    with (processed / "vulnerabilities.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow({k: json.dumps(v) if isinstance(v, (list, dict)) else v for k, v in row.items()})


def refresh_data(force=False) -> list[Vulnerability]:
    kev, ks = cached_fetch(CISA, "kev.json", force=force)
    epss, es = cached_fetch(EPSS + "?cve=" + ",".join(PRODUCT_SCOPE), "epss.json", force=force)
    if epss.get("status") != "OK":
        raise ValueError("FIRST returned unsuccessful response")
    nvd, sources = {}, {"kev": ks, "epss": es}
    for i, identifier in enumerate(PRODUCT_SCOPE):
        # NVD unauthenticated policy: fewer than five requests per rolling 30 seconds.
        if i:
            time.sleep(6.2)
        try:
            nvd[identifier], sources[identifier] = cached_fetch(NVD + "?cveId=" + identifier, identifier + ".json", force=force)
        except (OSError, ValueError) as exc:
            print(f"NVD unavailable for {identifier}: {exc}; retaining explicit missing values", flush=True)
    records = normalise(kev, epss, nvd, sources)
    save_processed(records)
    return records


def load_vulnerabilities(data_dir=None) -> list[Vulnerability]:
    path = (Path(data_dir) if data_dir else DATA) / "processed" / "vulnerabilities.json"
    records = [Vulnerability.model_validate(row) for row in json.loads(path.read_text(encoding="utf-8"))]
    index_unique([{"cve_id": v.cve_id} for v in records], "cve_id")
    return records


if __name__ == "__main__":
    print(f"Saved {len(refresh_data())} verified-scope CVEs", flush=True)
