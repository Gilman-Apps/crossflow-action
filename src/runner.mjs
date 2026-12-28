#!/usr/bin/env node
/**
 * CrossFlow for GitHub — Zero-Source-Egress DORA Metrics, PR SLA & 10,000-Trial Monte Carlo Forecast
 * Publisher: Gilman Apps (https://www.gilmanapps.com | support@gilmanapps.com)
 *
 * Executes 100% locally inside the customer's GitHub Actions runner with zero
 * external npm dependencies and zero outbound network calls.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VENDOR_BRAND = Object.freeze({
  name: 'Gilman Apps',
  website: 'https://www.gilmanapps.com',
  supportEmail: 'support@gilmanapps.com'
});

const DEFAULT_DATA_CANDIDATES = Object.freeze([
  'crossflow-data.json',
  'dora-metrics.json',
  'flow-metrics.json',
  'metrics/crossflow-data.json',
  'metrics/dora-metrics.json',
  '.github/crossflow-data.json'
]);

const DORA_TIER_SCORE = Object.freeze({
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  ELITE: 4
});

const SCORE_TO_DORA_TIER = Object.freeze({
  1: 'LOW',
  2: 'MEDIUM',
  3: 'HIGH',
  4: 'ELITE'
});

/**
 * Neutralizes CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) including
 * leading-whitespace bypasses, and applies strict RFC-4180 escaping.
 */
export function neutralizeCsvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }
  let text = String(value);
  if (/^[\t\r=+\-@]/.test(text) || /^\s+[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toSafeCsv(headers, rows) {
  const safeHeaderLine = headers.map((h) => neutralizeCsvCell(h)).join(',');
  const safeRows = (rows ?? []).map((row) => {
    const cells = Array.isArray(row) ? row : headers.map((h) => row?.[h]);
    return cells.map((cell) => neutralizeCsvCell(cell)).join(',');
  });
  return [safeHeaderLine, ...safeRows].join('\r\n');
}

export function canonicalJson(value) {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
}

export function sha256Hex(input) {
  return crypto.createHash('sha256').update(String(input), 'utf8').digest('hex');
}

function round2(num) {
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function parseMs(raw) {
  if (!raw) return null;
  const ms = Date.parse(String(raw));
  return Number.isFinite(ms) ? ms : null;
}

function hoursBetween(startRaw, endRaw) {
  const s = parseMs(startRaw);
  const e = parseMs(endRaw);
  if (s === null || e === null) return null;
  return Math.max(0, (e - s) / (60 * 60 * 1000));
}

export function percentile(sortedValues, p) {
  if (!Array.isArray(sortedValues) || sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];
  const clamped = Math.max(0, Math.min(100, p));
  const idx = Math.ceil((clamped / 100) * sortedValues.length) - 1;
  return sortedValues[Math.max(0, Math.min(sortedValues.length - 1, idx))];
}

function median(values) {
  if (!Array.isArray(values) || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function mean(values) {
  if (!Array.isArray(values) || values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

/**
 * Deterministic seeded PRNG (Mulberry32) so identical inputs & seed always
 * yield identical 10,000-trial Monte Carlo release forecasts.
 */
export function createSeededPrng(seed = 20261228) {
  let state = (Number(seed) >>> 0) || 20261228;
  return function nextFloat() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addCalendarDaysIso(startDateIso, days) {
  const baseMs = Date.parse(`${startDateIso}T00:00:00.000Z`);
  if (!Number.isFinite(baseMs) || !Number.isFinite(days)) return null;
  const d = new Date(baseMs + Math.round(days) * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

/**
 * Runs a deterministic seeded Monte Carlo release-date simulation locally.
 */
export function runMonteCarloForecast({
  dailyThroughput = [],
  remainingItems = 0,
  trials = 10000,
  seed = 20261228,
  startDateIso = '2026-12-28',
  maxSimulatedDays = 1095
} = {}) {
  const cleanSamples = (Array.isArray(dailyThroughput) ? dailyThroughput : [])
    .map((v) => Math.max(0, Number(v) || 0))
    .filter((v) => Number.isFinite(v));

  const targetItems = Math.max(0, Math.round(Number(remainingItems) || 0));
  const numTrials = Math.max(100, Math.min(100000, Math.round(Number(trials) || 10000)));
  const numericSeed = (Number(seed) >>> 0) || 20261228;
  const avgDailyThroughput = cleanSamples.length > 0 ? round2(mean(cleanSamples)) : 0;

  if (targetItems === 0) {
    return {
      trials: numTrials,
      seed: numericSeed,
      remainingItems: 0,
      sampleDaysCount: cleanSamples.length,
      meanDailyThroughput: avgDailyThroughput,
      forecastable: true,
      startDate: startDateIso,
      p50Days: 0,
      p70Days: 0,
      p85Days: 0,
      p95Days: 0,
      minDays: 0,
      maxDays: 0,
      meanDays: 0,
      p50Date: startDateIso,
      p70Date: startDateIso,
      p85Date: startDateIso,
      p95Date: startDateIso
    };
  }

  const hasPositiveThroughput = cleanSamples.some((v) => v > 0);
  if (!hasPositiveThroughput) {
    return {
      trials: numTrials,
      seed: numericSeed,
      remainingItems: targetItems,
      sampleDaysCount: cleanSamples.length,
      meanDailyThroughput: 0,
      forecastable: false,
      startDate: startDateIso,
      p50Days: null,
      p70Days: null,
      p85Days: null,
      p95Days: null,
      minDays: null,
      maxDays: null,
      meanDays: null,
      p50Date: null,
      p70Date: null,
      p85Date: null,
      p95Date: null
    };
  }

  const rand = createSeededPrng(numericSeed);
  const sampleLen = cleanSamples.length;
  const outcomes = new Array(numTrials);

  for (let t = 0; t < numTrials; t += 1) {
    let remaining = targetItems;
    let days = 0;
    while (remaining > 0 && days < maxSimulatedDays) {
      const idx = Math.floor(rand() * sampleLen);
      remaining -= cleanSamples[idx];
      days += 1;
    }
    outcomes[t] = days;
  }

  outcomes.sort((a, b) => a - b);
  const p50Days = percentile(outcomes, 50);
  const p70Days = percentile(outcomes, 70);
  const p85Days = percentile(outcomes, 85);
  const p95Days = percentile(outcomes, 95);

  return {
    trials: numTrials,
    seed: numericSeed,
    remainingItems: targetItems,
    sampleDaysCount: sampleLen,
    meanDailyThroughput: avgDailyThroughput,
    forecastable: true,
    startDate: startDateIso,
    p50Days,
    p70Days,
    p85Days,
    p95Days,
    minDays: outcomes[0],
    maxDays: outcomes[outcomes.length - 1],
    meanDays: round2(mean(outcomes)),
    p50Date: addCalendarDaysIso(startDateIso, p50Days),
    p70Date: addCalendarDaysIso(startDateIso, p70Days),
    p85Date: addCalendarDaysIso(startDateIso, p85Days),
    p95Date: addCalendarDaysIso(startDateIso, p95Days)
  };
}

function classifyDeploymentFrequencyTier(deploysPerDay) {
  if (deploysPerDay >= 1) return 'ELITE';
  if (deploysPerDay >= 1 / 7) return 'HIGH';
  if (deploysPerDay >= 1 / 30) return 'MEDIUM';
  return 'LOW';
}

function classifyLeadTimeTier(medianHours) {
  if (medianHours <= 24) return 'ELITE';
  if (medianHours <= 168) return 'HIGH';
  if (medianHours <= 720) return 'MEDIUM';
  return 'LOW';
}

function classifyCfrTier(cfrPercent) {
  if (cfrPercent <= 5) return 'ELITE';
  if (cfrPercent <= 10) return 'HIGH';
  if (cfrPercent <= 15) return 'MEDIUM';
  return 'LOW';
}

function classifyMttrTier(mttrHours) {
  if (mttrHours <= 1) return 'ELITE';
  if (mttrHours <= 24) return 'HIGH';
  if (mttrHours <= 168) return 'MEDIUM';
  return 'LOW';
}

function deriveDailyThroughputFromEvents(pullRequests, deployments, evaluatedAtMs, windowDays) {
  const buckets = new Array(windowDays).fill(0);
  const dayMs = 24 * 60 * 60 * 1000;
  const windowStartMs = evaluatedAtMs - windowDays * dayMs;

  const timestamps = [];
  for (const pr of pullRequests) {
    const mergedMs = parseMs(pr?.merged_at ?? pr?.mergedAt);
    if (mergedMs !== null) timestamps.push(mergedMs);
  }
  if (timestamps.length === 0) {
    for (const d of deployments) {
      const depMs = parseMs(d?.deployed_at ?? d?.deployedAt ?? d?.created_at);
      if (depMs !== null) timestamps.push(depMs);
    }
  }

  for (const ts of timestamps) {
    if (ts >= windowStartMs && ts <= evaluatedAtMs) {
      const idx = Math.min(windowDays - 1, Math.max(0, Math.floor((ts - windowStartMs) / dayMs)));
      buckets[idx] += 1;
    }
  }
  return buckets;
}

export function discoverFlowDataFile(scanDir = '.') {
  const baseDir = path.resolve(scanDir);
  for (const rel of DEFAULT_DATA_CANDIDATES) {
    const candidate = path.join(baseDir, rel);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return { path: candidate, relPath: rel.replace(/\\/g, '/') };
    }
  }
  return null;
}

export function evaluateCrossFlowGate(options = {}) {
  const data = options.flowData && typeof options.flowData === 'object' ? options.flowData : {};
  const repository = String(options.repository || data.repository || 'unknown/repo');
  const headSha = String(options.headSha || '');
  const evaluatedAtIso = (() => {
    const raw = options.evaluatedAt || data.evaluatedAt || data.evaluated_at || new Date().toISOString();
    const ms = parseMs(raw);
    return ms !== null ? new Date(ms).toISOString() : new Date().toISOString();
  })();
  const evaluatedAtMs = Date.parse(evaluatedAtIso);

  const windowDays = Math.max(1, Math.round(Number(options.windowDays ?? data.windowDays ?? 30) || 30));
  const prFirstReviewSlaHours = Math.max(1, Number(options.prFirstReviewSlaHours ?? 24) || 24);
  const prMergeSlaHours = Math.max(1, Number(options.prMergeSlaHours ?? 72) || 72);
  const maxChangeFailureRatePercent = Number.isFinite(Number(options.maxChangeFailureRatePercent))
    ? Number(options.maxChangeFailureRatePercent)
    : 15;
  const maxLeadTimeHours = Number.isFinite(Number(options.maxLeadTimeHours))
    ? Number(options.maxLeadTimeHours)
    : 168;
  const maxSlaBreachRatePercent = Number.isFinite(Number(options.maxSlaBreachRatePercent))
    ? Number(options.maxSlaBreachRatePercent)
    : 25;

  const deployments = Array.isArray(data.deployments) ? data.deployments : [];
  const pullRequests = Array.isArray(data.pullRequests)
    ? data.pullRequests
    : Array.isArray(data.pull_requests)
      ? data.pull_requests
      : [];
  const incidents = Array.isArray(data.incidents) ? data.incidents : [];

  // 1. DORA Metrics
  const deploysPerDay = round2(deployments.length / windowDays);
  const deploysPerWeek = round2((deployments.length / windowDays) * 7);

  const leadTimesHours = [];
  let failedDeployments = 0;
  for (const dep of deployments) {
    const lt =
      typeof dep?.lead_time_hours === 'number'
        ? Math.max(0, dep.lead_time_hours)
        : hoursBetween(
            dep?.first_commit_at ?? dep?.commit_at ?? dep?.created_at,
            dep?.deployed_at ?? dep?.deployedAt
          );
    if (lt !== null && Number.isFinite(lt)) {
      leadTimesHours.push(lt);
    }
    if (dep?.failed === true || dep?.caused_incident === true || dep?.rolled_back === true || dep?.status === 'failure') {
      failedDeployments += 1;
    }
  }
  // Fallback to merged PR cycle time if deployments omit commit timestamps
  if (leadTimesHours.length === 0) {
    for (const pr of pullRequests) {
      const lt = hoursBetween(pr?.first_commit_at ?? pr?.created_at, pr?.merged_at ?? pr?.mergedAt);
      if (lt !== null) leadTimesHours.push(lt);
    }
  }

  const sortedLeadTimes = [...leadTimesHours].sort((a, b) => a - b);
  const leadTimeMedianHours = round2(median(leadTimesHours));
  const leadTimeP85Hours = round2(percentile(sortedLeadTimes, 85));
  const leadTimeMeanHours = round2(mean(leadTimesHours));

  const changeFailureRatePercent =
    deployments.length > 0 ? round2((failedDeployments / deployments.length) * 100) : 0;

  const restoreTimesHours = [];
  for (const inc of incidents) {
    const rt =
      typeof inc?.restore_hours === 'number'
        ? Math.max(0, inc.restore_hours)
        : hoursBetween(inc?.started_at ?? inc?.opened_at, inc?.resolved_at ?? inc?.closed_at);
    if (rt !== null && Number.isFinite(rt)) {
      restoreTimesHours.push(rt);
    }
  }
  const mttrMedianHours = round2(median(restoreTimesHours));
  const mttrMeanHours = round2(mean(restoreTimesHours));

  const tierBreakdown = {
    deploymentFrequency: classifyDeploymentFrequencyTier(deploysPerDay),
    leadTimeForChanges: classifyLeadTimeTier(leadTimeMedianHours),
    changeFailureRate: classifyCfrTier(changeFailureRatePercent),
    mttr: classifyMttrTier(mttrMedianHours)
  };
  const avgTierScore = Math.round(
    (DORA_TIER_SCORE[tierBreakdown.deploymentFrequency] +
      DORA_TIER_SCORE[tierBreakdown.leadTimeForChanges] +
      DORA_TIER_SCORE[tierBreakdown.changeFailureRate] +
      DORA_TIER_SCORE[tierBreakdown.mttr]) /
      4
  );
  const overallDoraTier = SCORE_TO_DORA_TIER[Math.max(1, Math.min(4, avgTierScore))] || 'MEDIUM';

  // 2. PR Review-Queue SLA & Bottleneck Diagnostics
  const prSlaBreaches = [];
  const reviewerStats = new Map();
  const firstReviewHoursList = [];
  const mergeCycleHoursList = [];

  for (const pr of pullRequests) {
    const prNumber = String(pr?.number ?? pr?.id ?? 'unknown');
    const title = String(pr?.title ?? `PR #${prNumber}`);
    const author = String(pr?.author ?? pr?.user ?? 'unknown');
    const createdAt = pr?.created_at ?? pr?.createdAt;
    const firstReviewAt = pr?.first_review_at ?? pr?.firstReviewAt ?? null;
    const mergedAt = pr?.merged_at ?? pr?.mergedAt ?? null;
    const state = String(pr?.state ?? (mergedAt ? 'merged' : 'open')).toLowerCase();

    const firstReviewWaitHours = firstReviewAt
      ? hoursBetween(createdAt, firstReviewAt)
      : hoursBetween(createdAt, evaluatedAtIso);
    const totalCycleHours = mergedAt
      ? hoursBetween(createdAt, mergedAt)
      : hoursBetween(createdAt, evaluatedAtIso);

    if (firstReviewWaitHours !== null) firstReviewHoursList.push(firstReviewWaitHours);
    if (totalCycleHours !== null) mergeCycleHoursList.push(totalCycleHours);

    const breachReasons = [];
    if (firstReviewWaitHours !== null && firstReviewWaitHours > prFirstReviewSlaHours) {
      breachReasons.push(
        `first-review wait ${round2(firstReviewWaitHours)}h > ${prFirstReviewSlaHours}h SLA`
      );
    }
    if (totalCycleHours !== null && totalCycleHours > prMergeSlaHours) {
      breachReasons.push(`merge cycle ${round2(totalCycleHours)}h > ${prMergeSlaHours}h SLA`);
    }

    const reviewers = Array.isArray(pr?.reviewers)
      ? pr.reviewers
      : pr?.reviewer
        ? [pr.reviewer]
        : [];
    for (const r of reviewers) {
      const rName = String(typeof r === 'string' ? r : r?.login ?? r?.user ?? 'unassigned').trim();
      if (!reviewerStats.has(rName)) {
        reviewerStats.set(rName, { reviewer: rName, assignedPrs: 0, slaBreaches: 0, waitHours: [] });
      }
      const stat = reviewerStats.get(rName);
      stat.assignedPrs += 1;
      if (firstReviewWaitHours !== null) stat.waitHours.push(firstReviewWaitHours);
      if (breachReasons.length > 0) stat.slaBreaches += 1;
    }

    if (breachReasons.length > 0) {
      prSlaBreaches.push({
        number: prNumber,
        title,
        author,
        state,
        reviewers: reviewers.map((r) => (typeof r === 'string' ? r : r?.login ?? 'unknown')),
        firstReviewWaitHours: firstReviewWaitHours !== null ? round2(firstReviewWaitHours) : null,
        totalCycleHours: totalCycleHours !== null ? round2(totalCycleHours) : null,
        reasons: breachReasons
      });
    }
  }

  const prSlaBreachCount = prSlaBreaches.length;
  const prSlaBreachRatePercent =
    pullRequests.length > 0 ? round2((prSlaBreachCount / pullRequests.length) * 100) : 0;

  const reviewBottlenecks = [...reviewerStats.values()]
    .map((s) => ({
      reviewer: s.reviewer,
      assignedPrs: s.assignedPrs,
      slaBreaches: s.slaBreaches,
      medianFirstReviewHours: round2(median(s.waitHours)),
      p85FirstReviewHours: round2(percentile([...s.waitHours].sort((a, b) => a - b), 85))
    }))
    .sort((a, b) => {
      if (b.slaBreaches !== a.slaBreaches) return b.slaBreaches - a.slaBreaches;
      if (b.medianFirstReviewHours !== a.medianFirstReviewHours) {
        return b.medianFirstReviewHours - a.medianFirstReviewHours;
      }
      return a.reviewer.localeCompare(b.reviewer);
    });

  // 3. Deterministic 10,000-Trial Monte Carlo Release Forecast
  const explicitThroughput = Array.isArray(data.dailyThroughput)
    ? data.dailyThroughput
    : Array.isArray(data.daily_throughput)
      ? data.daily_throughput
      : null;
  const throughputSamples =
    explicitThroughput && explicitThroughput.length > 0
      ? explicitThroughput
      : deriveDailyThroughputFromEvents(pullRequests, deployments, evaluatedAtMs, windowDays);

  const remainingItems =
    Number(options.remainingItems) > 0
      ? Math.round(Number(options.remainingItems))
      : Math.max(0, Math.round(Number(data.remainingItems ?? data.remaining_items ?? 0) || 0));

  const startDateIso =
    options.forecastStartDate && /^\d{4}-\d{2}-\d{2}$/.test(String(options.forecastStartDate).trim())
      ? String(options.forecastStartDate).trim()
      : evaluatedAtIso.slice(0, 10);

  const monteCarlo = runMonteCarloForecast({
    dailyThroughput: throughputSamples,
    remainingItems,
    trials: Number(options.monteCarloTrials ?? 10000),
    seed: Number(options.monteCarloSeed ?? 20261228),
    startDateIso
  });

  // 4. Policy threshold checks
  const violations = [];
  if (deployments.length > 0 && changeFailureRatePercent > maxChangeFailureRatePercent) {
    violations.push({
      code: 'DORA_CHANGE_FAILURE_RATE_BREACH',
      severity: 'HIGH',
      metric: 'changeFailureRatePercent',
      actual: changeFailureRatePercent,
      threshold: maxChangeFailureRatePercent,
      message: `Change Failure Rate (${changeFailureRatePercent}%) exceeds policy cap (${maxChangeFailureRatePercent}%).`
    });
  }
  if (leadTimesHours.length > 0 && leadTimeMedianHours > maxLeadTimeHours) {
    violations.push({
      code: 'DORA_LEAD_TIME_BREACH',
      severity: 'HIGH',
      metric: 'leadTimeMedianHours',
      actual: leadTimeMedianHours,
      threshold: maxLeadTimeHours,
      message: `Median Lead Time for Changes (${leadTimeMedianHours}h) exceeds policy cap (${maxLeadTimeHours}h).`
    });
  }
  if (pullRequests.length > 0 && prSlaBreachRatePercent > maxSlaBreachRatePercent) {
    violations.push({
      code: 'PR_REVIEW_SLA_BREACH_RATE_EXCEEDED',
      severity: 'HIGH',
      metric: 'prSlaBreachRatePercent',
      actual: prSlaBreachRatePercent,
      threshold: maxSlaBreachRatePercent,
      message: `PR review/merge SLA breach rate (${prSlaBreachRatePercent}%) exceeds policy cap (${maxSlaBreachRatePercent}%).`
    });
  }

  const passed = violations.length === 0;

  const coreReport = {
    schemaVersion: 'gilman.crossflow.report.v1',
    vendor: VENDOR_BRAND.name,
    website: VENDOR_BRAND.website,
    supportEmail: VENDOR_BRAND.supportEmail,
    zeroSourceEgress: true,
    repository,
    headSha,
    evaluatedAt: evaluatedAtIso,
    windowDays,
    verdict: passed ? 'PASS' : 'FAIL',
    dora: {
      overallTier: overallDoraTier,
      tierBreakdown,
      deploymentCount: deployments.length,
      failedDeploymentCount: failedDeployments,
      deploymentFrequencyPerDay: deploysPerDay,
      deploymentFrequencyPerWeek: deploysPerWeek,
      leadTimeMedianHours,
      leadTimeP85Hours,
      leadTimeMeanHours,
      changeFailureRatePercent,
      incidentCount: incidents.length,
      mttrMedianHours,
      mttrMeanHours
    },
    prSla: {
      evaluatedPrCount: pullRequests.length,
      firstReviewSlaHours: prFirstReviewSlaHours,
      mergeSlaHours: prMergeSlaHours,
      medianFirstReviewHours: round2(median(firstReviewHoursList)),
      medianMergeCycleHours: round2(median(mergeCycleHoursList)),
      breachCount: prSlaBreachCount,
      breachRatePercent: prSlaBreachRatePercent,
      breaches: prSlaBreaches,
      reviewBottlenecks
    },
    monteCarlo,
    violations
  };

  const reportSha256 = sha256Hex(canonicalJson(coreReport));
  const report = {
    ...coreReport,
    reportSha256
  };

  const csv = buildCrossFlowCsv(report);
  const summaryMarkdown = renderStepSummary({ report, reportSha256 });

  return {
    passed,
    reportSha256,
    report,
    csv,
    summaryMarkdown
  };
}

export function buildCrossFlowCsv(report) {
  const headers = ['section', 'metric_or_subject', 'value', 'unit_or_tier', 'status', 'details'];
  const d = report.dora;
  const p = report.prSla;
  const mc = report.monteCarlo;

  const rows = [
    ['DORA', 'overall_tier', d.overallTier, 'tier', report.verdict, `Window: ${report.windowDays}d`],
    ['DORA', 'deployment_frequency_per_week', d.deploymentFrequencyPerWeek, d.tierBreakdown.deploymentFrequency, 'MEASURED', `${d.deploymentCount} deployments`],
    ['DORA', 'lead_time_median_hours', d.leadTimeMedianHours, d.tierBreakdown.leadTimeForChanges, 'MEASURED', `P85=${d.leadTimeP85Hours}h`],
    ['DORA', 'change_failure_rate_percent', d.changeFailureRatePercent, d.tierBreakdown.changeFailureRate, 'MEASURED', `${d.failedDeploymentCount}/${d.deploymentCount} failed`],
    ['DORA', 'mttr_median_hours', d.mttrMedianHours, d.tierBreakdown.mttr, 'MEASURED', `${d.incidentCount} incidents`],
    ['PR_SLA', 'breach_rate_percent', p.breachRatePercent, '%', p.breachCount > 0 ? 'BREACH' : 'OK', `${p.breachCount}/${p.evaluatedPrCount} PRs breached SLA`],
    ['MONTE_CARLO', 'p50_release_forecast', mc.p50Days ?? 'N/A', 'days', mc.forecastable ? 'FORECAST' : 'UNFORECASTABLE', `Date=${mc.p50Date ?? 'N/A'} (trials=${mc.trials}, seed=${mc.seed})`],
    ['MONTE_CARLO', 'p85_release_forecast', mc.p85Days ?? 'N/A', 'days', mc.forecastable ? 'FORECAST' : 'UNFORECASTABLE', `Date=${mc.p85Date ?? 'N/A'} (items=${mc.remainingItems})`],
    ['MONTE_CARLO', 'p95_release_forecast', mc.p95Days ?? 'N/A', 'days', mc.forecastable ? 'FORECAST' : 'UNFORECASTABLE', `Date=${mc.p95Date ?? 'N/A'} (meanDaily=${mc.meanDailyThroughput})`]
  ];

  for (const b of p.breaches) {
    rows.push([
      'PR_BREACH',
      `PR #${b.number} (${b.title})`,
      b.totalCycleHours ?? '',
      'hours',
      'BREACH',
      b.reasons.join('; ')
    ]);
  }

  for (const rb of p.reviewBottlenecks) {
    rows.push([
      'REVIEW_BOTTLENECK',
      rb.reviewer,
      rb.medianFirstReviewHours,
      'hours',
      rb.slaBreaches > 0 ? 'BOTTLENECK' : 'OK',
      `assigned=${rb.assignedPrs}, breaches=${rb.slaBreaches}, p85=${rb.p85FirstReviewHours}h`
    ]);
  }

  return toSafeCsv(headers, rows);
}

function renderStepSummary({ report, reportSha256 }) {
  const d = report.dora;
  const p = report.prSla;
  const mc = report.monteCarlo;

  const lines = [
    `## CrossFlow for GitHub — DORA Metrics, PR SLA & Monte Carlo Forecast (${report.verdict})`,
    '',
    `**Publisher:** ${VENDOR_BRAND.name} (\`${VENDOR_BRAND.website}\`) · **Zero-Source-Egress Local Engine**`,
    '',
    '### DORA 4 Key Metrics Scorecard',
    '',
    '| Metric | Measured Value | DORA Tier |',
    '| :--- | :--- | :--- |',
    `| Overall DORA Tier | **${d.overallTier}** | **${d.overallTier}** |`,
    `| Deployment Frequency | \`${d.deploymentFrequencyPerWeek}/week\` (\`${d.deploymentFrequencyPerDay}/day\`) | \`${d.tierBreakdown.deploymentFrequency}\` |`,
    `| Lead Time for Changes | \`${d.leadTimeMedianHours}h\` median (\`${d.leadTimeP85Hours}h\` P85) | \`${d.tierBreakdown.leadTimeForChanges}\` |`,
    `| Change Failure Rate | \`${d.changeFailureRatePercent}%\` (${d.failedDeploymentCount}/${d.deploymentCount}) | \`${d.tierBreakdown.changeFailureRate}\` |`,
    `| MTTR | \`${d.mttrMedianHours}h\` median (${d.incidentCount} incidents) | \`${d.tierBreakdown.mttr}\` |`,
    '',
    `### Deterministic ${mc.trials.toLocaleString('en-US')}-Trial Monte Carlo Release Forecast (Seed \`${mc.seed}\`)`,
    '',
    '| Confidence Level | Projected Days | Projected Release Date |',
    '| :--- | :--- | :--- |',
    `| Remaining Backlog | \`${mc.remainingItems}\` items (avg \`${mc.meanDailyThroughput}\`/day) | Anchor: \`${mc.startDate}\` |`,
    `| **P50 (Median)** | \`${mc.p50Days ?? 'N/A'}\` days | \`${mc.p50Date ?? 'N/A'}\` |`,
    `| **P85 (Commit Target)** | \`${mc.p85Days ?? 'N/A'}\` days | \`${mc.p85Date ?? 'N/A'}\` |`,
    `| **P95 (High Confidence)** | \`${mc.p95Days ?? 'N/A'}\` days | \`${mc.p95Date ?? 'N/A'}\` |`,
    '',
    '### PR Review-Queue SLA & Bottlenecks',
    '',
    `- Evaluated PRs: \`${p.evaluatedPrCount}\` · SLA Breaches: \`${p.breachCount}\` (\`${p.breachRatePercent}%\`) · Median First Review: \`${p.medianFirstReviewHours}h\` · Median Merge Cycle: \`${p.medianMergeCycleHours}h\``,
    `- Report SHA-256: \`${reportSha256}\``
  ];

  if (p.reviewBottlenecks.length > 0) {
    lines.push('', '| Reviewer | Assigned PRs | SLA Breaches | Median First Review | P85 First Review |', '| :--- | :--- | :--- | :--- | :--- |');
    for (const rb of p.reviewBottlenecks.slice(0, 10)) {
      lines.push(`| \`${rb.reviewer}\` | ${rb.assignedPrs} | ${rb.slaBreaches} | ${rb.medianFirstReviewHours}h | ${rb.p85FirstReviewHours}h |`);
    }
  }

  return lines.join('\n');
}

function parseBooleanInput(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  return String(raw).trim().toLowerCase() === 'true';
}

function loadFlowDataInput(rawInput, scanDir) {
  const trimmed = String(rawInput ?? '').trim();
  if (trimmed) {
    if (trimmed.startsWith('{')) {
      return JSON.parse(trimmed);
    }
    const resolved = path.resolve(trimmed);
    if (fs.existsSync(resolved)) {
      return JSON.parse(fs.readFileSync(resolved, 'utf8'));
    }
  }
  const discovered = discoverFlowDataFile(scanDir || '.');
  if (discovered) {
    return JSON.parse(fs.readFileSync(discovered.path, 'utf8'));
  }
  return {};
}

function appendGitHubOutput(outputFile, outputs) {
  if (!outputFile) return;
  const lines = Object.entries(outputs).map(([k, v]) => `${k}=${String(v ?? '')}`);
  fs.appendFileSync(outputFile, `${lines.join('\n')}\n`, 'utf8');
}

export function runAction(env = process.env) {
  const getInput = (name, fallback = '') => {
    const key = `INPUT_${name.toUpperCase().replace(/ /g, '_')}`;
    const altKey = `INPUT_${name.toUpperCase().replace(/-/g, '_')}`;
    return env[key] ?? env[altKey] ?? fallback;
  };

  const scanDir = getInput('scan-dir', '.');
  const flowData = loadFlowDataInput(getInput('flow-data-json', ''), scanDir);

  const result = evaluateCrossFlowGate({
    flowData,
    repository: getInput('repository') || env.GITHUB_REPOSITORY || '',
    headSha: getInput('head-sha') || env.GITHUB_SHA || '',
    evaluatedAt: getInput('evaluated-at', ''),
    windowDays: Number(getInput('window-days', '30')),
    remainingItems: Number(getInput('remaining-items', '0')),
    monteCarloTrials: Number(getInput('monte-carlo-trials', '10000')),
    monteCarloSeed: Number(getInput('monte-carlo-seed', '20261228')),
    forecastStartDate: getInput('forecast-start-date', ''),
    prFirstReviewSlaHours: Number(getInput('pr-first-review-sla-hours', '24')),
    prMergeSlaHours: Number(getInput('pr-merge-sla-hours', '72')),
    maxChangeFailureRatePercent: Number(getInput('max-change-failure-rate-percent', '15')),
    maxLeadTimeHours: Number(getInput('max-lead-time-hours', '168')),
    maxSlaBreachRatePercent: Number(getInput('max-sla-breach-rate-percent', '25'))
  });

  const outputDir = path.resolve(getInput('output-dir', 'crossflow-reports'));
  fs.mkdirSync(outputDir, { recursive: true });
  const reportPath = path.join(outputDir, 'crossflow-report.json');
  const csvPath = path.join(outputDir, 'crossflow-metrics.csv');

  fs.writeFileSync(reportPath, `${JSON.stringify(result.report, null, 2)}\n`, 'utf8');
  fs.writeFileSync(csvPath, `${result.csv}\r\n`, 'utf8');

  if (env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `${result.summaryMarkdown}\n`, 'utf8');
  }

  const d = result.report.dora;
  const p = result.report.prSla;
  const mc = result.report.monteCarlo;

  appendGitHubOutput(env.GITHUB_OUTPUT, {
    passed: String(result.passed),
    'dora-tier': d.overallTier,
    'deployment-frequency-per-week': String(d.deploymentFrequencyPerWeek),
    'lead-time-median-hours': String(d.leadTimeMedianHours),
    'change-failure-rate-percent': String(d.changeFailureRatePercent),
    'mttr-median-hours': String(d.mttrMedianHours),
    'pr-sla-breach-count': String(p.breachCount),
    'pr-sla-breach-rate-percent': String(p.breachRatePercent),
    'monte-carlo-p50-days': String(mc.p50Days ?? ''),
    'monte-carlo-p85-days': String(mc.p85Days ?? ''),
    'monte-carlo-p95-days': String(mc.p95Days ?? ''),
    'monte-carlo-p50-date': String(mc.p50Date ?? ''),
    'monte-carlo-p85-date': String(mc.p85Date ?? ''),
    'monte-carlo-p95-date': String(mc.p95Date ?? ''),
    'report-sha256': result.reportSha256,
    'report-path': reportPath,
    'csv-path': csvPath
  });

  const failOnViolation = parseBooleanInput(getInput('fail-on-violation'), true);
  return {
    ...result,
    reportPath,
    csvPath,
    exitCode: !result.passed && failOnViolation ? 1 : 0
  };
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const outcome = runAction(process.env);
  const d = outcome.report.dora;
  const mc = outcome.report.monteCarlo;
  console.log(
    `[CrossFlow for GitHub] verdict=${outcome.report.verdict} doraTier=${d.overallTier} cfr=${d.changeFailureRatePercent}% p50=${mc.p50Days}d p85=${mc.p85Days}d p95=${mc.p95Days}d`
  );
  process.exit(outcome.exitCode);
}
