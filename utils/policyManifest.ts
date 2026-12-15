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
}
