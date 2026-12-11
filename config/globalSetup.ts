import { resetPolicyManifest } from '@utils/policyManifest';

/**
 * Playwright Global Setup — resets `reports/policy/policy-manifest.jsonl` before each run
 * so the end-of-run reconciliation table reflects only policies created in this run.
 */
export default function globalSetup(): void {
  resetPolicyManifest();
}
