# Computed experimental results

All infrastructure and stress cases are synthetic. Public CVE observations are cached; masked fields are experimental inputs. No result measures actual attacks or clinical downtime.

378 schedules across 63 fully crossed configurations. Availability violations: 0.

Mean paired objective reduction against CVSS: 6.28% (range 0.00% to 15.39%). Better / tied / worse: 54 / 9 / 0.

Uncertainty ablation, robust versus nominal only, better / tied / worse: 17 / 46 / 0. Ties and adverse results are retained.

| Method | Mean objective (index-hours) | Mean completed | Mean deferred | Mean time (s) |
| --- | ---: | ---: | ---: | ---: |
| cvss | 217.067 | 7.22 | 6.11 | 0.0351 |
| epss | 223.782 | 7.13 | 6.21 | 0.0339 |
| kev | 218.718 | 7.29 | 6.05 | 0.0339 |
| nightshift | 204.407 | 7.56 | 5.78 | 0.0838 |
| nominal | 204.763 | 7.56 | 5.78 | 0.0712 |
| random | 227.465 | 7.33 | 6.00 | 0.0347 |

Solver status counts: `{"OPTIMAL": 126}`.

The common evaluation objective is expected cumulative risk plus 0.5 times maximum whole-scenario cumulative risk. Optimality applies only to the rounded integer model when status is OPTIMAL. Each row and each full schedule is exported; no unsuccessful configuration is dropped. KEV completion times are censored at the horizon for deferred exposures. These experiments use a small hand-curated historical KEV-heavy sample and invented risk coefficients; they test scheduling behavior, not predictive validity.

![Computed benchmark](benchmark.png)
