# NIGHTSHIFT

Intelligence Evolved, SpyHack 2026. NIGHTSHIFT helps a hospital decide which remote-access VPN gateways to patch first,
and when, without cutting off clinical services. The hospital is fictional. The CVE evidence is real and public.

```
cd platform
npm install
npm run dev        # http://localhost:5173
npm test
```

One app, six views:

| Route | View | Owner |
|---|---|---|
| `#/bunker` | Bunker entrance | Developer A |
| `#/command` | Command Room | Developer A |
| `#/archive` | Intelligence Archive | Developer A |
| `#/map` | Tactical Map | Developer B |
| `#/strategy` | Strategy Room | Developer B |
| `#/briefing` | Briefing Office (print or save as PDF) | Developer A |

**The schedules and risk figures are samples** until the engine is connected. The app says so on every data view.

- [platform/README.md](platform/README.md): how the parts fit together and how to connect the engine
- [docs/DEV_A_HANDOFF.md](docs/DEV_A_HANDOFF.md): integration rules, with the results of its checklist
- [datasets/README.md](datasets/README.md): where the CVE evidence comes from
