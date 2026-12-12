# Supplemental public VPN evidence

This separate snapshot retains the original nine processed records exactly and adds five individually scoped enterprise gateway CVEs. It does not replace the original cache or original experiment. See `raw/manifest.json` for retrieval URLs/times/hashes and `processed/vulnerabilities.csv` or `.json` for all attributes.

| Added CVE | Product feature | Selected CVSS | Cached EPSS | Retrieved KEV membership | Scope evidence |
| --- | --- | ---: | ---: | --- | --- |
| CVE-2024-26006 | FortiOS web SSL-VPN UI | 6.1 | 0.00610 | Not listed | [NHS alert](https://digital.nhs.uk/cyber-alerts/2024/cc-4522) |
| CVE-2025-25253 | FortiOS SSL-VPN web portal | 7.5 | 0.00114 | Not listed | [Fortinet advisory](https://fortiguard.fortinet.com/psirt/FG-IR-24-457) |
| CVE-2024-50562 | FortiOS SSL-VPN session management | 4.8 | 0.01230 | Not listed | [Fortinet advisory](https://fortiguard.fortinet.com/psirt/FG-IR-24-339) |
| CVE-2024-0010 | PAN-OS GlobalProtect portal | 6.1 | 0.00490 | Not listed | [Vendor advisory](https://security.paloaltonetworks.com/CVE-2024-0010) |
| CVE-2024-21888 | Ivanti Connect Secure | 8.8 | 0.85670 | Not listed | [NCSC advisory](https://www.ncsc.gov.uk/news/exploitation-ivanti-vulnerabilities) |

Values are the retrieved dated observations, not guaranteed current scores. NVD scoring source/version/alternatives are preserved; a selected score can differ from the vendor's score. Non-membership in KEV is not evidence that exploitation never occurred. All additional ransomware associations are kept unknown where the catalog supplies no positive observation.

The complete 14-record sample spans CVSS 4.8–10.0 and EPSS 0.00114–0.99999, across four selected product families. It is purposively curated, not exhaustive or representative. Feature conditions and affected releases still matter; the synthetic firmware/CVE assignments are not operational applicability checks.

The expanded synthetic experiment assigns CVEs by deterministic product-specific catalogue permutations using IDs and product labels, not their risk scores or held-out outcomes. Default original demonstrations remain unchanged. Use `evidence_dataset: "expanded"` in an optimisation request or `GET /api/v1/vulnerabilities?dataset=expanded`. Refresh this supplemental cache explicitly with `nightshift expand-evidence`.
