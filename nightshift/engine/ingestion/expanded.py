"""Separate supplemental evidence snapshot; original observations are never replaced."""
import json
import time
import random

from .feeds import DATA, CISA, EPSS, NVD, cached_fetch, normalise, load_vulnerabilities, save_processed

EXPANDED = DATA / "expanded"
ADDITIONAL_SCOPE = {
    "CVE-2024-26006": ("Fortinet", "FortiOS SSL VPN", "https://digital.nhs.uk/cyber-alerts/2024/cc-4522"),
    "CVE-2025-25253": ("Fortinet", "FortiOS SSL VPN", "https://fortiguard.fortinet.com/psirt/FG-IR-24-457"),
    "CVE-2024-50562": ("Fortinet", "FortiOS SSL VPN", "https://fortiguard.fortinet.com/psirt/FG-IR-24-339"),
    "CVE-2024-0010": ("Palo Alto Networks", "PAN-OS GlobalProtect", "https://security.paloaltonetworks.com/CVE-2024-0010"),
    "CVE-2024-21888": ("Ivanti", "Ivanti Connect Secure", "https://www.ncsc.gov.uk/news/exploitation-ivanti-vulnerabilities"),
}


def assign_expanded_inventory(inventory, records, seed):
    """Product-specific catalogue assignment; never selects CVEs using risk scores."""
    rng = random.Random(seed)
    families = {}
    for record in records:
        families.setdefault(record.product, []).append(record.cve_id)
    offsets = {}
    for product, identifiers in sorted(families.items()):
        identifiers.sort()
        rng.shuffle(identifiers)
        offsets[product] = 0
    for gateway in inventory.gateways:
        identifiers = families[gateway.product]
        index = offsets[gateway.product]
        gateway.vulnerability_ids = [identifiers[index % len(identifiers)]]
        if index % 3 == 0 and len(identifiers) > 1:
            gateway.vulnerability_ids.append(identifiers[(index + 1) % len(identifiers)])
        offsets[gateway.product] += 1
    inventory.assumptions.append("Expanded illustrative CVE assignments use deterministic product-specific catalogue permutations, not observed firmware applicability or risk-selected samples.")
    return inventory


def acquire_expanded():
    original = load_vulnerabilities()
    kev, ks = cached_fetch(CISA, "kev.json", data_dir=EXPANDED)
    epss, es = cached_fetch(EPSS + "?cve=" + ",".join(ADDITIONAL_SCOPE), "epss.json", data_dir=EXPANDED)
    if epss.get("status") != "OK":
        raise ValueError("FIRST supplemental fetch failed")
    sources, nvd = {"kev": ks, "epss": es}, {}
    for i, identifier in enumerate(ADDITIONAL_SCOPE):
        if i:
            time.sleep(6.2)
        nvd[identifier], sources[identifier] = cached_fetch(NVD + "?cveId=" + identifier, identifier + ".json", data_dir=EXPANDED)
        print(f"Fetched supplemental {identifier}", flush=True)
    extra = normalise(kev, epss, nvd, sources, product_scope=ADDITIONAL_SCOPE)
    records = original + extra
    if len({v.cve_id for v in records}) != len(records):
        raise ValueError("Supplemental sample duplicates an original CVE")
    save_processed(records, data_dir=EXPANDED)
    summary = {"original_count": len(original), "additional_count": len(extra), "total_count": len(records),
               "kev_listed": sum(v.kev is True for v in records), "not_listed_in_snapshot": sum(v.kev is False for v in records),
               "minimum_epss": min(v.epss_probability for v in records if v.epss_probability is not None),
               "maximum_epss": max(v.epss_probability for v in records if v.epss_probability is not None),
               "minimum_cvss": min(v.cvss_score for v in records if v.cvss_score is not None),
               "maximum_cvss": max(v.cvss_score for v in records if v.cvss_score is not None),
               "note": "Original nine processed records retained exactly. Supplemental records have their own new public source provenance. Not listed in KEV does not mean unexploited. Purposive sample, not representative."}
    (EXPANDED / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2), flush=True)
    return records


if __name__ == "__main__":
    acquire_expanded()
