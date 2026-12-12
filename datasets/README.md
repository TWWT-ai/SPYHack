# VPN gateway vulnerabilities

`vpn_vulnerabilities.json` holds 25 real flaws in remote-access VPN gateways, taken from official sources.
Rebuild it with `python datasets/build_vpn_vulnerabilities.py` (about 3 minutes, no packages needed).

| Field | Source |
|---|---|
| `cvss`, `description`, `published` | NIST NVD |
| `epss` (chance of exploitation in the next 30 days) | FIRST |
| `kev` (known exploited, date added, ransomware use) | CISA |
| `chained_with` | CVEs that CISA's summaries say can be used together |

## How the flaws were chosen

- 19 are on CISA's known-exploited list. 6 are not, so there is something to compare against.
- Each one affects a VPN gateway product or a remote-access VPN feature. `inclusion_reason` says which.
- Left out: VPN client apps, small-office routers, and flaws only in the admin interface.
- The list was hand-picked, not randomly sampled. **Do not use it to calculate statistics** about VPN flaws in general.

## Before you use it

- `kev.listed: false` means "not on CISA's list". It does not prove the flaw has never been exploited.
- `ransomware_use: "Unknown"` does not mean "no".
- EPSS is a worldwide estimate, not the chance that a particular hospital is attacked.
- `cvss.score` uses NVD's own score where there is one, otherwise the vendor's. `all_v3_scores` keeps every
  version 3 score, because they sometimes differ.
- Flaws affect specific software versions. Check `description` before giving a gateway several flaws at once.
- The Kaggle dataset `francescomanzoni/vulnerability-management-datasets` (12 December 2026 version) marks every
  flaw as not exploited in its `cisa_kev` column. Use CISA's list instead.

This product uses the NVD API but is not endorsed or certified by the NVD.
