import fs from 'fs';
import path from 'path';
import { BRANDS, type BrandConfig, type BrandKey, type CurrencyCode } from '@config/brands';
import { attachJson } from './reporting';

export interface PolicyReceipt {
  timestamp: string;
  jiraStory: string;
  brand: BrandKey;
  paymentMethod: string;
  frequency: 'monthly' | 'annual';
  petCount: number;
  petNames: string[];
  amount?: string;
  currency: CurrencyCode;
  billingRequestId?: string;
  billingRequestFlowId?: string;
  policyNumbers?: string[];
}

export interface BrandReceiptDetails {
  paymentMethod: string;
  frequency: 'monthly' | 'annual';
  petNames: string[];
  petCount?: number;
  amount?: string;
  billingRequestId?: string;
  billingRequestFlowId?: string;
  policyNumbers?: string[];
}

export const POLICY_REPORTS_DIR = path.resolve(process.cwd(), 'reports', 'policy');
export const MANIFEST_PATH = path.join(POLICY_REPORTS_DIR, 'policy-manifest.jsonl');
export const SUMMARY_MD_PATH = path.join(POLICY_REPORTS_DIR, 'policy-summary.md');
export const DASHBOARD_HTML_PATH = path.join(POLICY_REPORTS_DIR, 'index.html');

/** Clears the policy manifest at the start of a fresh test run so receipts aren't mixed across runs. */
export function resetPolicyManifest(): void {
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, '', 'utf8');
}

/**
 * Persists a structured policy/payment receipt line to `reports/policy/policy-manifest.jsonl`
 * and attaches it to Allure — providing an audit trail outside Playwright's managed `test-results/`.
 */
export async function recordPolicyReceipt(receipt: PolicyReceipt): Promise<void> {
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  fs.appendFileSync(MANIFEST_PATH, `${JSON.stringify(receipt)}\n`, 'utf8');
  await attachJson('Policy & Payment Receipt', receipt);
}

/**
 * Builds a `PolicyReceipt` from the active `BrandConfig` and checkout results,
 * then writes it to the run manifest and attaches it to Allure.
 * Eliminates repeating brand/timestamp/pet-count boilerplate across every checkout flow.
 */
export async function recordBrandPolicyReceipt(
  brand: BrandConfig,
  details: BrandReceiptDetails,
): Promise<void> {
  await recordPolicyReceipt({
    timestamp: new Date().toISOString(),
    jiraStory: brand.jiraStory,
    brand: brand.key,
    paymentMethod: details.paymentMethod,
    frequency: details.frequency,
    petCount: details.petCount ?? Math.max(details.petNames.length, 1),
    petNames: details.petNames,
    amount: details.amount,
    currency: brand.currency,
    billingRequestId: details.billingRequestId,
    billingRequestFlowId: details.billingRequestFlowId,
    policyNumbers: details.policyNumbers?.length ? details.policyNumbers : undefined,
  });
}

/**
 * Reads all valid policy receipts recorded during the current run.
 * Ignores any malformed JSON lines so an interrupted worker write cannot break teardown.
 */
export function readPolicyReceipts(): PolicyReceipt[] {
  if (!fs.existsSync(MANIFEST_PATH)) {
    return [];
  }
  const receipts: PolicyReceipt[] = [];
  for (const rawLine of fs.readFileSync(MANIFEST_PATH, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    try {
      receipts.push(JSON.parse(line) as PolicyReceipt);
    } catch {
      // Skip malformed partial line rather than failing global teardown
    }
  }
  return receipts;
}

/**
 * Prints a concise Jira Story reconciliation table to the terminal and writes a
 * paste-ready Markdown summary to `reports/policy/policy-summary.md`.
 */
export function writeAndPrintPolicySummary(): void {
  const receipts = readPolicyReceipts();
  if (receipts.length === 0) {
    return;
  }

  const byBrand = new Map<BrandKey, PolicyReceipt[]>();
  for (const receipt of receipts) {
    const list = byBrand.get(receipt.brand) ?? [];
    list.push(receipt);
    byBrand.set(receipt.brand, list);
  }

  const mdLines: string[] = [
    '# Policy & Payment Reconciliation Summary',
    '',
    '| Jira Story | Brand | Policies Created (Run / Project Total) | Breakdown |',
    '|---|---|---|---|',
  ];

  const divider = '─'.repeat(110);
  console.log(`\n${divider}`);
  console.log('  Policy & Payment Reconciliation (saved to reports/policy/policy-summary.md)');
  console.log(divider);
  for (const [brandKey, list] of byBrand.entries()) {
    const brand = BRANDS[brandKey];
    const breakdown = list
      .map((r) => {
        const ref = r.policyNumbers?.length
          ? r.policyNumbers.join(', ')
          : (r.billingRequestId ?? 'issued');
        return `${r.paymentMethod} (${r.petCount}p, ${r.amount ?? r.currency}) [${ref}]`;
      })
      .join('; ');

    console.log(
      `  ${brand.jiraStory}  |  ${brand.displayName.padEnd(32, ' ')}  |  ${list.length}/${brand.expectedPolicies} policies`,
    );
    for (const r of list) {
      const ref = r.policyNumbers?.length
        ? r.policyNumbers.join(', ')
        : (r.billingRequestId ?? 'issued');
      console.log(
        `    • ${r.paymentMethod.padEnd(22, ' ')} ${String(r.petCount)}p  ${(r.amount ?? r.currency).padEnd(10, ' ')} ${ref}`,
      );
    }

    mdLines.push(
      `| ${brand.jiraStory} | ${brand.displayName} | ${list.length} / ${brand.expectedPolicies} | ${breakdown} |`,
    );
  }
  console.log(`${divider}\n`);

  fs.mkdirSync(path.dirname(SUMMARY_MD_PATH), { recursive: true });
  fs.writeFileSync(SUMMARY_MD_PATH, `${mdLines.join('\n')}\n`, 'utf8');
  fs.writeFileSync(DASHBOARD_HTML_PATH, buildPolicyDashboardHtml(receipts, byBrand), 'utf8');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a self-contained HTML dashboard (`reports/policy/index.html`) suitable
 * for Jenkins HTML Publisher (`Policy Dashboard` tab) without external assets or JS.
 */
function buildPolicyDashboardHtml(
  receipts: PolicyReceipt[],
  byBrand: Map<BrandKey, PolicyReceipt[]>,
): string {
  const brandOrder: BrandKey[] = ['iyp-direct', 'iyp-ctm', 'pet-direct', 'supervalu'];
  const totalExpected = brandOrder.reduce((sum, key) => sum + BRANDS[key].expectedPolicies, 0);
  const totalIssuedNumbers = receipts.reduce((sum, r) => sum + (r.policyNumbers?.length ?? 0), 0);
  const envName = escapeHtml(process.env.TEST_ENV || 'staging');
  const generatedAt = escapeHtml(new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC');

  const brandCards = brandOrder
    .map((key) => {
      const brand = BRANDS[key];
      const list = byBrand.get(key) ?? [];
      const complete = list.length >= brand.expectedPolicies;
      const badgeClass = complete ? 'ok' : list.length > 0 ? 'warn' : 'muted';
      return `<div class="story">
        <div class="story-top">
          <span class="story-key">${escapeHtml(brand.jiraStory)}</span>
          <span class="badge ${badgeClass}">${list.length} / ${brand.expectedPolicies} cases</span>
        </div>
        <div class="story-name">${escapeHtml(brand.displayName)}</div>
        <div class="story-url">${escapeHtml(brand.baseURL)}</div>
      </div>`;
    })
    .join('\n');

  const rows = receipts
    .map((r, index) => {
      const brand = BRANDS[r.brand];
      const policies = r.policyNumbers?.length
        ? r.policyNumbers.map((p) => `<code>${escapeHtml(p)}</code>`).join('<br>')
        : '<span class="muted">—</span>';
      const brId = r.billingRequestId
        ? `<code>${escapeHtml(r.billingRequestId)}</code>`
        : '<span class="muted">—</span>';
      const petLabel = r.petCount === 1 ? 'Single pet (1)' : `Multi-pet (${r.petCount})`;
      const petNames = r.petNames.length ? escapeHtml(r.petNames.join(', ')) : '—';
      const time = escapeHtml(r.timestamp.replace('T', ' ').slice(0, 19) + 'Z');
      return `<tr>
        <td>${index + 1}</td>
        <td><b>${escapeHtml(r.jiraStory)}</b></td>
        <td>${escapeHtml(brand.displayName)}</td>
        <td>${escapeHtml(r.paymentMethod)}</td>
        <td>${petLabel}<div class="sub">${petNames}</div></td>
        <td><b>${escapeHtml(r.amount ?? r.currency)}</b></td>
        <td>${brId}</td>
        <td>${policies}</td>
        <td class="sub">${time}</td>
      </tr>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PET-2525 · DD Automation Policy Dashboard</title>
<style>
  :root { --bg:#f5f7fb; --card:#fff; --ink:#1c2333; --muted:#5d6779; --line:#e3e8f0; --brand:#2f5bea; --ok:#0f8a6b; --ok-bg:#e3f5ef; --warn:#b7791f; --warn-bg:#fdf5e3; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:14px/1.5 "Segoe UI",system-ui,-apple-system,Arial,sans-serif; }
  .hero { background:linear-gradient(135deg,#1f3fbf,#2f5bea 60%,#5b7cf5); color:#fff; padding:26px 24px; }
  .wrap { max-width:1180px; margin:0 auto; padding:22px 24px 48px; }
  .hero h1 { margin:4px 0 6px; font-size:24px; }
  .hero p { margin:0; opacity:.9; font-size:13.5px; }
  .kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:14px; margin-bottom:20px; }
  .kpi { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:14px 16px; }
  .kpi .v { font-size:26px; font-weight:700; line-height:1.1; }
  .kpi .l { color:var(--muted); font-size:12.5px; margin-top:4px; }
  .stories { display:grid; grid-template-columns:repeat(4,1fr); gap:14px; margin-bottom:22px; }
  .story { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:14px 16px; }
  .story-top { display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; }
  .story-key { font-weight:700; color:var(--brand); }
  .story-name { font-weight:600; font-size:14px; }
  .story-url { font-size:12px; color:var(--muted); word-break:break-all; margin-top:3px; }
  .badge { padding:2px 8px; border-radius:999px; font-size:12px; font-weight:600; }
  .badge.ok { background:var(--ok-bg); color:var(--ok); }
  .badge.warn { background:var(--warn-bg); color:var(--warn); }
  .badge.muted { background:#eef1f5; color:var(--muted); }
  .card { background:var(--card); border:1px solid var(--line); border-radius:10px; overflow-x:auto; }
  table { width:100%; border-collapse:collapse; font-size:13.5px; }
  th, td { text-align:left; padding:10px 12px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { background:#f8fafd; color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.04em; }
  tr:last-child td { border-bottom:none; }
  code { background:#f1f3f8; padding:1px 6px; border-radius:4px; font-size:12px; }
  .sub, .muted { color:var(--muted); font-size:12px; }
  @media (max-width:900px) { .kpis, .stories { grid-template-columns:repeat(2,1fr); } }
</style>
</head>
<body>
  <div class="hero">
    <div class="wrap" style="padding:0">
      <div>PET-2525 · Phase 1 – Part A · Direct Debit Automation</div>
      <h1>Cover-More Pet Insurance — E2E Policy Reconciliation</h1>
      <p>Environment: <b>${envName}</b> · Generated: ${generatedAt}</p>
    </div>
  </div>
  <div class="wrap">
    <div class="kpis">
      <div class="kpi"><div class="v">${byBrand.size} / ${brandOrder.length}</div><div class="l">Brands executed</div></div>
      <div class="kpi"><div class="v">${receipts.length} / ${totalExpected}</div><div class="l">Test scenarios passed &amp; recorded</div></div>
      <div class="kpi"><div class="v">${totalIssuedNumbers}</div><div class="l">Individual policy numbers issued</div></div>
      <div class="kpi"><div class="v">${receipts.filter((r) => Boolean(r.billingRequestId)).length}</div><div class="l">GoCardless Billing Requests captured</div></div>
    </div>
    <div class="stories">${brandCards}</div>
    <div class="card">
      <table>
        <thead>
          <tr><th>#</th><th>Story</th><th>Brand</th><th>Payment Method</th><th>Pets</th><th>Amount</th><th>GoCardless Request</th><th>Issued Policy Numbers</th><th>Timestamp</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>
</body>
</html>\n`;
}
