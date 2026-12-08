import fs from 'fs';
import path from 'path';
import { attachJson } from './reporting';
import type { BrandKey, CurrencyCode } from '../config/brands';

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

const MANIFEST_PATH = path.resolve(process.cwd(), 'test-results', 'policy-manifest.jsonl');

/**
 * Persists a structured policy/payment receipt line to `test-results/policy-manifest.jsonl`
 * and attaches it to Allure — providing an audit trail for DD reconciliation
 * ("expecting 6 payments" / "Expecting 4 policies").
 */
export async function recordPolicyReceipt(receipt: PolicyReceipt): Promise<void> {
  fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  fs.appendFileSync(MANIFEST_PATH, `${JSON.stringify(receipt)}\n`, 'utf8');
  await attachJson('Policy & Payment Receipt', receipt);
}
