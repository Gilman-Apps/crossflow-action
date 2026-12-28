# GitHub Marketplace Listing — CrossFlow for GitHub

## Listing Metadata
- **App Name:** `CrossFlow for GitHub — Zero-Egress DORA Metrics, PR SLA & Monte Carlo Forecast`
- **Short Description (≤100 chars):** `Zero-egress DORA metrics, PR review SLA & 10,000-trial Monte Carlo release forecast in your runner.`
- **Primary Category:** `Monitoring`
- **Secondary Category:** `Code quality`
- **Publisher:** `Gilman Apps` (`https://www.gilmanapps.com`)
- **Support URL:** `https://www.gilmanapps.com/support`
- **Support Email:** `support@gilmanapps.com`
- **Privacy Policy URL:** `https://www.gilmanapps.com/privacy`
- **Terms of Service URL:** `https://www.gilmanapps.com/terms`
- **Documentation URL:** `https://www.gilmanapps.com/docs/crossflow-github`

## Detailed Marketplace Overview
Most engineering intelligence platforms force you to ship sensitive repository metadata, commit timestamps, and developer activity into third-party SaaS clouds for `$35+/seat/mo`.

**CrossFlow for GitHub** computes all four **DORA metrics**, **PR review-queue SLA breaches & bottlenecks**, and a deterministic **10,000-trial Monte Carlo release-date forecast (P50 / P85 / P95)** 100% locally inside your GitHub Actions runner — with **zero source-code egress** and **zero external npm dependencies**.

### What CrossFlow Delivers Locally
- **Complete DORA Scorecard:** Deployment Frequency, Lead Time for Changes (median & P85), Change Failure Rate (CFR), and Mean/Median Time to Restore (MTTR) automatically classified into `ELITE`, `HIGH`, `MEDIUM`, or `LOW` tiers.
- **PR Review-Queue SLA & Bottleneck Intelligence:** Flags first-review wait breaches, merge cycle-time breaches, stale unreviewed PRs, and ranks reviewer queue load & median turnaround hours.
- **Deterministic 10,000-Trial Monte Carlo Release Forecast:** Resamples your team's real empirical daily throughput with a seeded PRNG to deliver reproducible **P50**, **P85**, and **P95** completion day counts and calendar dates.
- **Audit-Ready Outputs:** Deterministic **SHA-256 JSON report**, formula-safe **RFC-4180 CSV**, **GitHub Step Summary** tables, and machine-readable **GitHub Outputs**.

## Pricing Plans (14-Day Free Trial · Native GitHub Enterprise Billing)

| Plan | Monthly Price | Billing Model | Included Scope |
| :--- | :---: | :--- | :--- |
| **Free** | `$0 / month` | Free | Free forever for public repositories + full open-runner DORA & Monte Carlo Action |
| **Team** | `$199 / month` | Flat-rate Org | Up to 25 private repositories, DORA scorecard, PR SLA breach alerts, 10,000-trial Monte Carlo forecast |
| **Business** | `$499 / month` | Flat-rate Org | Up to 150 private repositories, cross-repo bottleneck attribution, SHA-256 JSON & safe CSV exports |
| **Enterprise** | `$799 / month` | Flat-rate Org | Unlimited private repositories, org-wide DORA governance gates, GitHub Enterprise Consolidated Invoice |
| **Per-Seat Enterprise (Optional)** | `$15 / seat / month` | Per-unit | Alternative seat-aligned procurement tier |

## 5% Flat Commission Unit Economics
- **Team (`$199/mo`):** `$9.95` GitHub fee -> **`$189.05/mo` net Gilman Apps take-home (`95%`)**
- **Business (`$499/mo`):** `$24.95` GitHub fee -> **`$474.05/mo` net Gilman Apps take-home (`95%`)**
- **Enterprise (`$799/mo`):** `$39.95` GitHub fee -> **`$759.05/mo` net Gilman Apps take-home (`95%`)**
- **Per-Seat (`$15/seat/mo`):** `$0.75` GitHub fee -> **`$14.25/seat/mo` net Gilman Apps take-home (`95%`)**
