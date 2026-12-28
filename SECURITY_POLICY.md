# Security & Privacy Policy — CrossFlow for GitHub

**Publisher:** Gilman Apps  
**Website:** https://www.gilmanapps.com  
**Security & Support Contact:** support@gilmanapps.com  
**Privacy Policy:** https://www.gilmanapps.com/privacy  
**Terms of Service:** https://www.gilmanapps.com/terms

## 1. Zero-Source-Code-Egress Execution
- `apps/crossflow-github/src/runner.mjs` computes DORA metrics, PR review-queue SLA analytics, bottleneck attribution, and 10,000-trial Monte Carlo forecasts strictly inside your GitHub Actions runner.
- Zero external runtime npm dependencies; zero outbound HTTP calls; zero SaaS analytics warehouses holding your engineering delivery telemetry.
- The companion GitHub App (`github-app-manifest.json`) intentionally omits `contents` permission so GitHub blocks repository source-code access by the App.

## 2. Zero-PII Marketplace Billing & Webhooks
- All incoming webhook deliveries are authenticated using fail-closed **HMAC-SHA256 (`X-Hub-Signature-256`)** with `crypto.timingSafeEqual`.
- The entitlement store retains only a one-way SHA-256 hash of numeric GitHub `account.id`, plan ID, unit count, trial state, and effective date — never emails, logins, PR contents, or delivery metrics.

## 3. Hardened Artifacts
- All CSV exports (`crossflow-metrics.csv`) neutralize spreadsheet formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`, and leading-whitespace bypasses) with RFC-4180 quoting.
- Flow reports (`crossflow-report.json`) include a deterministic SHA-256 digest (`reportSha256`) over canonical JSON and seeded reproducible Monte Carlo results.

## 4. Vulnerability Disclosure
Report security findings directly to `support@gilmanapps.com`. Gilman Apps responds within 24 hours.
