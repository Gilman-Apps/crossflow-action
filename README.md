# CrossFlow for GitHub — Zero-Egress DORA Metrics, PR SLA & Monte Carlo Forecast

**Publisher:** Gilman Apps (`https://www.gilmanapps.com` · `support@gilmanapps.com`)

CrossFlow for GitHub is a **zero-source-egress engineering flow & DORA analytics engine** that computes Deployment Frequency, Lead Time for Changes, Change Failure Rate (CFR), MTTR, PR review-queue SLA breaches, reviewer bottlenecks, and a **deterministic seeded 10,000-trial Monte Carlo release-date forecast (P50 / P85 / P95)** 100% locally inside your GitHub Actions runner with zero external npm dependencies.

## Zero-Source-Egress Guarantee
- **GitHub Action (`action.yml`):** Computes all DORA metrics, SLA diagnostics, and 10,000-trial Monte Carlo simulations locally inside your runner (`0` external npm packages, `0` outbound HTTP requests).
- **Companion GitHub App (`github-app-manifest.json`):** Requests strictly metadata/checks/pull_requests/deployments permissions — **never `contents`** — so repository source code is never read or stored.

## Analytics Computed Locally
1. **DORA 4 Key Metrics & Tier Classification (`ELITE` / `HIGH` / `MEDIUM` / `LOW`):**
   - Deployment Frequency (deploys/day & deploys/week over rolling window).
   - Lead Time for Changes (median, P85, and mean hours from first commit/PR creation to deploy/merge).
   - Change Failure Rate (`%` of deployments resulting in rollback or incident).
   - Mean & Median Time to Restore Service (MTTR in hours).
2. **PR Review-Queue SLA & Bottleneck Analysis:**
   - First-review wait SLA tracking (`pr-first-review-sla-hours`, default `24h`).
   - Total PR merge cycle SLA tracking (`pr-merge-sla-hours`, default `72h`) plus stale open PR detection.
   - Reviewer bottleneck attribution (assigned review load, breach counts, median turnaround hours).
3. **Deterministic 10,000-Trial Monte Carlo Release Forecast:**
   - Uses a seeded deterministic PRNG (`monte-carlo-seed`) resampling empirical daily throughput counts.
   - Emits exact **P50**, **P70**, **P85**, and **P95** completion day counts and projected ISO calendar dates.
4. **Deterministic Outputs:** Emits `crossflow-report.json` (with `reportSha256`), formula-safe RFC-4180 `crossflow-metrics.csv`, rich **GitHub Step Summary** tables, and machine-readable **GitHub Outputs**.

## Quickstart Workflow
```yaml
name: CrossFlow Weekly DORA & Monte Carlo Forecast
on:
  schedule:
    - cron: '0 14 * * 1'
  workflow_dispatch:

jobs:
  crossflow:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run CrossFlow DORA & Monte Carlo Engine
        uses: Gilman-Apps/crossflow-action@v1
        with:
          flow-data-json: 'metrics/crossflow-data.json'
          window-days: '30'
          remaining-items: '40'
          monte-carlo-trials: '10000'
          monte-carlo-seed: '20261228'
          pr-first-review-sla-hours: '24'
          pr-merge-sla-hours: '72'
          max-change-failure-rate-percent: '15'
          max-lead-time-hours: '168'
          max-sla-breach-rate-percent: '25'
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: crossflow-dora-forecast
          path: crossflow-reports/
```

## Pricing (GitHub Marketplace Native Billing)
- **Free:** Free forever for public repositories + full open-runner DORA & Monte Carlo Action.
- **Team (`$199/mo`):** Up to 25 private repositories, DORA scorecard, PR SLA breach alerts, 10,000-trial Monte Carlo forecast.
- **Business (`$499/mo`):** Up to 150 private repositories, cross-repo bottleneck attribution, SHA-256 JSON & safe CSV exports.
- **Enterprise (`$799/mo`):** Unlimited private repositories, org-wide DORA governance gates, GitHub Enterprise Consolidated Invoice (or optional `$15/seat/mo`).
