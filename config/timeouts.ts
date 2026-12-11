/**
 * Centralized timeout configuration (ms) for Playwright actions, assertions,
 * loaders, API responses, and third-party payment drop-ins.
 *
 * All values can be scaled via `PW_TIMEOUT_SCALE` (e.g. `1.5` on slow staging days).
 */
const scale = Number(process.env.PW_TIMEOUT_SCALE) || 1;
const ms = (base: number): number => Math.round(base * scale);

export const TIMEOUTS = {
  /** Global per-test ceiling (allows headroom for slow staging + GoCardless sandbox + VPN). */
  test: ms(270_000),
  /** Default Playwright `expect()` assertion timeout. */
  expect: ms(15_000),
  /** Default click/fill action timeout. */
  action: ms(15_000),
  /** Page navigation (`page.goto`) timeout. */
  navigation: ms(60_000),
  /** Short optional UI checks (cookie banners, referral modals, optional prompts). */
  shortUi: ms(5_000),
  /** Standard interactive control / autocomplete / dropdown readiness. */
  ui: ms(15_000),
  /** Cross-origin autocomplete / address lookup / GoCardless billing step transition. */
  uiSlow: ms(20_000),
  /** GoCardless bank form / redirect / confirmation elements. */
  paymentUi: ms(30_000),
  /** Third-party iframe appearance & new-tab bank auth handoff. */
  dropinAppear: ms(45_000),
  /** GoCardless iframe ready / policy confirmation / CTM handoff ceiling. */
  dropinReady: ms(60_000),
  /** Slow staging backend APIs & blocking loading spinners. */
  api: ms(90_000),
  loader: ms(90_000),
  /** Brief windows to detect whether an async loader appears after clicking. */
  loaderAppearBrief: 500,
  loaderAppearShort: 1_000,
  loaderAppearMedium: 1_500,
  loaderAppearLong: 2_000,
} as const;
