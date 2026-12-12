// Illustrative presentation fixture. Gateway assignments, jobs and reasons are fictional.
// Public CVE identifiers and links are for interface demonstration; missing fields stay null.
export const fixture = {
  meta: { source: 'illustrative fixture', scenario: 'Fictional hospital night shift', generatedAt: '2026-12-12T09:00:00Z', timezone: 'Europe/London' },
  summary: { riskMeasure: null, note: 'The backend has not supplied an agreed aggregate risk measure.' },
  assets: [
    { id: 'VPN-GW-01', name: 'North access gateway', vendor: 'Ivanti', product: 'Connect Secure', cveIds: ['CVE-2024-21887'], services: ['Emergency access', 'Clinical records'] },
    { id: 'VPN-GW-02', name: 'East access gateway', vendor: 'Fortinet', product: 'FortiOS SSL VPN', cveIds: ['CVE-2024-21762'], services: ['Clinical records', 'Remote diagnostics'] },
    { id: 'VPN-GW-03', name: 'West access gateway', vendor: 'Citrix', product: 'NetScaler Gateway', cveIds: ['CVE-2023-4966'], services: ['Remote diagnostics'] }
  ],
  vulnerabilities: [
    { id: 'CVE-2024-21887', vendor: 'Ivanti', product: 'Connect Secure', description: 'Command injection affecting Ivanti Connect Secure gateways.', published: null, cvss: { score: null, version: null }, epss: { score: null, percentile: null, date: null }, kev: { status: 'listed', dateAdded: null }, ransomware: 'unknown', sources: [{ label: 'NIST NVD record', url: 'https://nvd.nist.gov/vuln/detail/CVE-2024-21887' }, { label: 'CISA advisory PDF', url: 'https://www.cisa.gov/sites/default/files/2024-02/AA24-060B-Threat-Actors-Exploit-Multiple-Vulnerabilities-in-Ivanti-Connect-Secure-and-Policy-Secure-Gateways_0.pdf' }], retrievedAt: null, missing: ['Publication date', 'CVSS score and version', 'EPSS score, percentile and date', 'KEV date added', 'Source retrieval timestamp'] },
    { id: 'CVE-2024-21762', vendor: 'Fortinet', product: 'FortiOS SSL VPN', description: 'Out-of-bounds write in FortiOS SSL VPN.', published: null, cvss: { score: null, version: null }, epss: { score: null, percentile: null, date: null }, kev: { status: 'listed', dateAdded: '2024-02-09' }, ransomware: 'unknown', sources: [{ label: 'NIST NVD record', url: 'https://nvd.nist.gov/vuln/detail/CVE-2024-21762' }], retrievedAt: null, missing: ['Publication date', 'CVSS score and version', 'EPSS score, percentile and date', 'Source retrieval timestamp'] },
    { id: 'CVE-2023-4966', vendor: 'Citrix', product: 'NetScaler Gateway', description: 'Sensitive information disclosure when NetScaler is configured as a gateway.', published: '2023-10-10', cvss: { score: 9.4, version: '3.1' }, epss: { score: null, percentile: null, date: null }, kev: { status: 'listed', dateAdded: '2023-10-18' }, ransomware: 'unknown', sources: [{ label: 'NIST NVD record', url: 'https://nvd.nist.gov/vuln/detail/CVE-2023-4966' }, { label: 'CISA guidance bulletin', url: 'https://content.govdelivery.com/accounts/USDHSCISA/bulletins/379e6c8' }], retrievedAt: null, missing: ['EPSS score, percentile and date', 'Source retrieval timestamp'] }
  ],
  plan: {
    id: 'ILLUSTRATIVE-PLAN', method: 'Illustrative schedule', scenario: 'Fictional hospital night shift', generatedAt: '2026-12-12T09:00:00Z', timezone: 'Europe/London', window: { start: '2026-12-12T22:00:00Z', end: '2026-12-13T06:00:00Z' },
    completion: { status: 'partial', explanation: 'One gateway remains deferred in this illustrative schedule.' },
    validation: { status: 'not_checked', explanation: 'No backend availability check is attached to this fixture.' },
    jobs: [
      { id: 'JOB-01', gatewayId: 'VPN-GW-01', cveIds: ['CVE-2024-21887'], start: '2026-12-12T22:30:00Z', end: '2026-12-12T23:30:00Z', reason: 'Illustrative slot only; scheduling rationale awaits the backend.', serviceDependencies: ['Emergency access', 'Clinical records'] },
      { id: 'JOB-02', gatewayId: 'VPN-GW-02', cveIds: ['CVE-2024-21762'], start: '2026-12-13T01:00:00Z', end: '2026-12-13T02:00:00Z', reason: 'Illustrative slot only; scheduling rationale awaits the backend.', serviceDependencies: ['Clinical records', 'Remote diagnostics'] }
    ],
    deferred: [{ gatewayId: 'VPN-GW-03', cveIds: ['CVE-2023-4966'], reason: 'Illustrative deferral; backend reason not yet supplied.' }],
    recommendations: [
      { gatewayId: 'VPN-GW-01', cveIds: ['CVE-2024-21887'], action: 'Review gateway update', reason: 'Illustrative recommendation; priority rationale awaits the backend.' },
      { gatewayId: 'VPN-GW-02', cveIds: ['CVE-2024-21762'], action: 'Review gateway update', reason: 'Illustrative recommendation; priority rationale awaits the backend.' },
      { gatewayId: 'VPN-GW-03', cveIds: ['CVE-2023-4966'], action: 'Review deferred gateway', reason: 'Illustrative recommendation; priority rationale awaits the backend.' }
    ],
    riskMeasure: null, assumptions: ['Gateway assignments, clinical service names and maintenance slots are fictional.', 'This fixture is illustrative, not an optimiser result.'], uncertainty: ['EPSS is missing in the illustrative records.', 'The availability of this plan has not been checked.']
  }
};
