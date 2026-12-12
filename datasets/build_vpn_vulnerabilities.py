"""Build vpn_vulnerabilities.json from CISA KEV, FIRST EPSS and NIST NVD.

Run:  python datasets/build_vpn_vulnerabilities.py   (about 3 minutes, standard library only)
"""
import json
import re
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

KEV_URL = "https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json"
EPSS_URL = "https://api.first.org/data/v1/epss?cve="
NVD_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0?cveId="
OUT = Path(__file__).with_name("vpn_vulnerabilities.json")

# Hand-picked: CVE -> (product family, why it counts as a remote-access VPN gateway flaw).
SELECTED = {
    # On CISA's known-exploited list
    "CVE-2026-104935": ("Ivanti Connect Secure", "Connect Secure is a VPN gateway product"),
    "CVE-2026-111357": ("Ivanti Connect Secure", "Connect Secure is a VPN gateway product"),
    "CVE-2026-118527": ("Ivanti Connect Secure", "Connect Secure is a VPN gateway product"),
    "CVE-2025-0282": ("Ivanti Connect Secure", "Connect Secure is a VPN gateway product"),
    "CVE-2023-4966": ("Citrix NetScaler Gateway", "Affects NetScaler configured as a Gateway (VPN virtual server)"),
    "CVE-2025-5777": ("Citrix NetScaler Gateway", "Affects NetScaler configured as a Gateway (VPN virtual server)"),
    "CVE-2026-8452": ("Citrix NetScaler Gateway", "Affects NetScaler configured as a Gateway (SSL VPN)"),
    "CVE-2023-20269": ("Cisco ASA/FTD", "Flaw in the remote access VPN feature"),
    "CVE-2025-20333": ("Cisco ASA/FTD", "Flaw in the VPN web server"),
    "CVE-2025-20362": ("Cisco ASA/FTD", "Flaw in the VPN web server"),
    "CVE-2026-76418": ("Cisco ASA/FTD", "Flaw in the Remote Access SSL VPN service"),
    "CVE-2024-3400": ("Palo Alto GlobalProtect", "Flaw in the GlobalProtect feature"),
    "CVE-2026-0257": ("Palo Alto GlobalProtect", "Flaw in the GlobalProtect portal and gateway"),
    "CVE-2022-42475": ("Fortinet FortiOS SSL-VPN", "Flaw in FortiOS SSL-VPN"),
    "CVE-2023-27997": ("Fortinet FortiOS SSL-VPN", "Flaw in FortiOS SSL-VPN"),
    "CVE-2024-53704": ("SonicWall SonicOS SSLVPN", "Flaw in SSLVPN authentication"),
    "CVE-2026-19868": ("SonicWall SonicOS SSLVPN", "Flaw in the SonicOS SSLVPN service"),
    "CVE-2024-24919": ("Check Point Security Gateway", "Affects gateways with Remote Access VPN or Mobile Access enabled"),
    "CVE-2026-50751": ("Check Point Security Gateway", "Flaw in Remote Access certificate validation"),
    # Not on CISA's list: comparison group
    "CVE-2025-22467": ("Ivanti Connect Secure", "Connect Secure is a VPN gateway product"),
    "CVE-2025-7776": ("Citrix NetScaler Gateway", "Affects NetScaler configured as a Gateway (VPN virtual server)"),
    "CVE-2026-20103": ("Cisco ASA/FTD", "Flaw in the Remote Access SSL VPN function"),
    "CVE-2024-2550": ("Palo Alto GlobalProtect", "Flaw in the GlobalProtect gateway"),
    "CVE-2026-121528": ("Fortinet FortiOS SSL-VPN", "Flaw in certificate checks on an SSL-VPN channel"),
    "CVE-2025-40600": ("SonicWall SonicOS SSLVPN", "Flaw in the SonicOS SSL VPN interface"),
}


def get(url):
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "vpn-dataset-builder"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except OSError:
            if attempt == 4:
                raise
            time.sleep(10)


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def scorer(metric):
    return "NVD" if metric["source"] == "nvd@nist.gov" else "vendor or other CVE source"


def pick_cvss(metrics):
    """Prefer CVSS 3.x so scores are comparable; prefer NVD's own score over the vendor's."""
    for key in ("cvssMetricV31", "cvssMetricV30", "cvssMetricV40"):
        found = sorted(metrics.get(key, []), key=lambda m: m["type"] != "Primary")
        if found:
            m = found[0]
            d = m["cvssData"]
            return {
                "score": d["baseScore"],
                "severity": d.get("baseSeverity"),
                "version": d["version"],
                "vector": d["vectorString"],
                "scored_by": scorer(m),
                # Organisations can score the same flaw differently, so keep every 3.x score.
                "all_v3_scores": [
                    {"score": x["cvssData"]["baseScore"], "version": x["cvssData"]["version"], "scored_by": scorer(x)}
                    for k in ("cvssMetricV31", "cvssMetricV30") for x in metrics.get(k, [])
                ],
            }
    return None


def main():
    kev_raw = get(KEV_URL)
    kev_time = now()
    kev = {v["cveID"]: v for v in kev_raw["vulnerabilities"]}
    epss = {d["cve"]: d for d in get(EPSS_URL + ",".join(SELECTED))["data"]}
    epss_time = now()

    records = []
    for cve, (family, reason) in SELECTED.items():
        nvd = get(NVD_URL + cve)["vulnerabilities"][0]["cve"]
        nvd_time = now()
        k, e = kev.get(cve), epss.get(cve)
        cvss = pick_cvss(nvd.get("metrics", {}))
        text = next(d["value"] for d in nvd["descriptions"] if d["lang"] == "en")
        advisories = [r["url"] for r in nvd.get("references", []) if "Vendor Advisory" in r.get("tags", [])]
        rec = {
            "cve_id": cve,
            "product_family": family,
            "inclusion_reason": reason,
            "description": " ".join(text.split()),
            "published": nvd["published"][:10],
            "cvss": cvss,
            "epss": e and {
                "probability_30d": float(e["epss"]),
                "percentile": float(e["percentile"]),
                "score_date": e["date"],
            },
            "kev": {
                "listed": k is not None,
                "date_added": k and k["dateAdded"],
                "due_date": k and k["dueDate"],
                "ransomware_use": k and k["knownRansomwareCampaignUse"],
                "summary": k and k["shortDescription"],
            },
            "chained_with": [],
            "missing": [n for n, v in (("cvss", cvss), ("epss", e), ("vendor_advisory", advisories)) if not v],
            "sources": {
                "nvd": {"url": f"https://nvd.nist.gov/vuln/detail/{cve}", "retrieved": nvd_time},
                "epss": {"url": EPSS_URL + cve, "retrieved": epss_time},
                "kev": {"url": KEV_URL, "retrieved": kev_time},
                "vendor_advisories": sorted(set(advisories)),
            },
        }
        records.append(rec)
        print(cve, "ok", flush=True)
        time.sleep(6.5)  # NVD allows 5 requests per 30 seconds without a key

    # CISA names related CVEs in its summaries; record each link in both directions.
    by_id = {r["cve_id"]: r for r in records}
    for r in records:
        for other in re.findall(r"CVE-\d{4}-\d+", r["kev"]["summary"] or ""):
            if other != r["cve_id"] and other in by_id:
                for a, b in ((r, other), (by_id[other], r["cve_id"])):
                    if b not in a["chained_with"]:
                        a["chained_with"].append(b)

    OUT.write_text(json.dumps({
        "generated": now(),
        "kev_catalog_version": kev_raw["catalogVersion"],
        "count": len(records),
        "vulnerabilities": records,
    }, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
