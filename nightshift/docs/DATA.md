# Intelligence scope and provenance

The offline cache contains nine real public CVE records joined by exact canonical CVE ID. Retrieval occurred on 12 December 2026 UTC; the FIRST score observations are dated 11 December 2026. Consult `datasets/raw/manifest.json` for exact per-source timestamps, URLs, hashes and timestamped raw snapshots. The synthetic inventory is a separate dataset and does not describe any real hospital.

## Inclusion rule

Include an individual CVE only when a vendor advisory or a government advisory identifies an enterprise gateway's remote-access VPN feature or a vulnerable gateway configuration used for remote access. The explicit allowlist is in `engine/ingestion/feeds.py`; vendor name alone is never an inclusion rule. Product labels describe the deliberately selected deployment context, not every product affected by the CVE.

| CVE | Selected deployment | Scope evidence |
| --- | --- | --- |
| CVE-2018-13379 | FortiOS SSL VPN | [Fortinet FG-IR-18-384](https://www.fortiguard.com/psirt/FG-IR-18-384) |
| CVE-2022-42475 | FortiOS SSL VPN | [Fortinet FG-IR-22-398](https://fortiguard.fortinet.com/psirt/FG-IR-22-398) |
| CVE-2023-27997 | FortiOS SSL VPN | [Fortinet analysis](https://www.fortinet.com/blog/psirt-blogs/analysis-of-cve-2023-27997-and-clarifications-on-volt-typhoon-campaign) |
| CVE-2024-21762 | FortiOS SSL VPN | [Fortinet FG-IR-24-015](https://www.fortiguard.com/psirt/FG-IR-24-015) |
| CVE-2024-3400 | PAN-OS GlobalProtect portal/gateway | [Palo Alto advisory](https://security.paloaltonetworks.com/CVE-2024-3400) |
| CVE-2023-46805 | Ivanti Connect Secure | [NCSC advisory](https://www.ncsc.gov.uk/news/exploitation-ivanti-vulnerabilities) |
| CVE-2024-21887 | Ivanti Connect Secure | [NCSC advisory](https://www.ncsc.gov.uk/news/exploitation-ivanti-vulnerabilities) |
| CVE-2020-3452 | Cisco ASA with AnyConnect or WebVPN configured | [Cisco advisory](https://sec.cloudapps.cisco.com/security/center/content/CiscoSecurityAdvisory/cisco-sa-asaftd-ro-path-KJuQhB86) |
| CVE-2023-20269 | Cisco ASA remote-access VPN | [Cisco advisory](https://sec.cloudapps.cisco.com/security/center/content/CiscoSecurityAdvisory/cisco-sa-asaftd-ravpn-auth-8LyfCkeC) |

Exclude desktop VPN clients, unrelated management-only products, general endpoints, blanket vendor matches and records without individual gateway relevance. FortiProxy, Ivanti Policy Secure and Cisco FTD can appear in upstream advisories but are not silently added as synthetic product families. GlobalProtect client software is distinct from the PAN-OS gateway. Applicability depends on release and enabled features; the prototype does not implement CPE version-range matching. Every synthetic CVE-to-gateway mapping and bundled patch is an explicit simulation assumption.

This is a purposive historical sample, not a statistical sample of all VPN vulnerabilities. All nine happen to be KEV-listed in the retrieved snapshot, so KEV-first has limited discriminatory information here. It cannot support claims about vendor prevalence, unlisted exploitation, or detection performance.

## Pipeline

1. Fetch the [official CISA KEV GitHub mirror](https://github.com/cisagov/kev-data) in bulk.
2. Fetch all selected CVEs in one [FIRST EPSS API](https://api.first.org/data/v1/epss) query, preserving each row's score date.
3. Fetch each selected CVE from [NVD API 2.0](https://nvd.nist.gov/developers/vulnerabilities), spacing unauthenticated calls by 6.2 seconds. Requests are read-only, timeout after 30 seconds, and use a 24-hour checksum-verified cache. There is no automatic background refresh.
4. Reject duplicate canonical IDs and incorrect NVD joins. Validate score ranges and canonical CVE syntax through Pydantic before replacing processed output.
5. Select CVSS deterministically: version 4.0, then 3.1, 3.0, 2.0; within a version prefer Primary then source name. Preserve scoring source, vector and all alternatives. Different scores within the selected version are flagged as conflicting. Stress scenarios can use the maximum of alternatives **within that same version**. Versions are labelled, never treated as equivalent calibrated quantities.
6. Export `vulnerabilities.json` and `.csv`; preserve missing values as null and explicit indicators. Raw feed content and provenance stay separate. API startup reads only the processed cache.

EPSS describes global exploitation over the next 30 days; it does not estimate compromise of this fictional trust. KEV absence means not listed in this dated snapshot. It is not evidence that exploitation never occurred. Ransomware `Unknown` is retained as unknown. CISA addition dates are not exploitation start dates. A failed NVD fetch can leave explicitly missing CVSS/publication data; critical CISA or EPSS fetch failures abort refresh before replacing the processed dataset.

Descriptions and technical attributes originate from their attributed public feeds. The root source URLs and actual retrieval timestamps are supplied on each record; inclusion-advisory URLs describe scope verification and are not falsely timestamped as pipeline downloads. No confidential NHS data or device addresses are used.
