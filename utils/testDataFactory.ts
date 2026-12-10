import crypto from 'crypto';
import type { GoCardlessBillingDetails, UserScenario } from '../types/testData';

/**
 * Generates a short, pure-alphanumeric per-test tag (e.g. "k9m4x2a1").
 * Avoids `+` plus-addressing because legacy ASP.NET/staging validators may reject `+`.
 */
export function createTestRunTag(): string {
  return crypto.randomBytes(4).toString('hex');
}

/**
 * Produces an isolated per-test email address (e.g. `john.smith.k9m4x2a1@test.com`)
 * so parallel or repeated runs never collide on staging customer records or GoCardless
 * saved-details autofill. Set `PW_UNIQUE_EMAILS=false` to keep static JSON emails.
 */
export function isolateEmail(baseEmail: string, runTag?: string): string {
  if (!runTag || process.env.PW_UNIQUE_EMAILS === 'false') {
    return baseEmail;
  }
  const atIndex = baseEmail.indexOf('@');
  if (atIndex <= 0) {
    return baseEmail;
  }
  const local = baseEmail.slice(0, atIndex);
  const domain = baseEmail.slice(atIndex + 1);
  return `${local}.${runTag}@${domain}`;
}

export function withIsolatedUserEmail(user: UserScenario, runTag?: string): UserScenario {
  return {
    ...user,
    email: isolateEmail(user.email, runTag),
  };
}

export function withIsolatedBillingEmail<T extends { billingDetails: GoCardlessBillingDetails }>(
  payment: T,
  runTag?: string,
): T {
  return {
    ...payment,
    billingDetails: {
      ...payment.billingDetails,
      email: isolateEmail(payment.billingDetails.email, runTag),
    },
  };
}
