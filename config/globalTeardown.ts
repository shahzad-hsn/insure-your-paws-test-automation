import { writeAndPrintPolicySummary } from '../utils/policyManifest';

/**
 * Playwright Global Teardown — prints and saves `test-results/policy-summary.md`
 * reconciling every issued policy & GoCardless BillingRequestID by Jira story.
 */
export default function globalTeardown(): void {
  writeAndPrintPolicySummary();
}
