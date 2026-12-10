# Cover-More Blue Pet Insurance — Multi-Brand Playwright E2E Automation

End-to-end Playwright + TypeScript Page Object Model (POM) automation framework covering **4 pet insurance brands / Jira stories** across **UK (`£`)** and **Ireland (`€`)**:

| Jira Story   | Playwright Project | Brand / Environment                                                  | Region        | Payment Coverage                                                                                           |
| ------------ | ------------------ | -------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------- |
| **PET-2526** | `iyp-direct`       | Insure Your Paws (`staging.insureyourpaws.co.uk`)                    | UK (`£`)      | Monthly DD, Annual DD, Annual Pay by Bank, Annual Card × (Single + Multi-Pet)                              |
| **PET-2527** | `pet-direct`       | Pet Direct (`stg.petinsurance.ie` → `petie.ppr.halolynx.com`)        | Ireland (`€`) | Monthly DD, Annual DD × (Single + Multi-Pet) _(requires corporate/IE VPN)_                                 |
| **PET-2528** | `supervalu`        | SuperValu Affiliate (`stagingsupervalu.petquote.ie`)                 | Ireland (`€`) | Monthly DD, Annual DD × (Single + Multi-Pet)                                                               |
| **PET-2529** | `iyp-ctm`          | IYP via Compare the Market (`journey-gateway-product.uat.ctmers.io`) | UK (`£`)      | Monthly DD, Annual DD, Annual Pay by Bank × (Single + Multi-Pet) _(requires CTM UAT auth + WAF allowlist)_ |

---

## Architecture (Strict Page Object Model)

```text
├── config/
│   ├── brands.ts                   # Central brand registry (URLs, currencies, locales, Jira stories)
│   ├── timeouts.ts                 # Centralized timeouts (scalable via PW_TIMEOUT_SCALE)
│   ├── globalSetup.ts              # Resets policy-manifest.jsonl before each run
│   └── globalTeardown.ts           # Prints & writes Jira policy reconciliation summary
├── pages/                          # Page Objects — unified top-of-file locator tables + actions
│   ├── BasePage.ts                 # Engine-agnostic base (navigation, API+loader sync, safe waits, tabs)
│   ├── quote-journey/              # Unified 4-step Quote Journey pages (hybrid iyp vs pet-direct locators)
│   │   ├── QuoteJourneyBasePage.ts # byBrand() hybrid locator resolver, active step & React-Select helpers
│   │   ├── HomePage.ts
│   │   ├── PetDetailsPage.ts
│   │   ├── QuotePage.ts
│   │   ├── SummaryPage.ts
│   │   └── PaymentPage.ts
│   ├── supervalu/                  # SuperValu ASP.NET MVC PetQuote pages (/Quote/Step1..4)
│   │   ├── MvcBasePage.ts
│   │   ├── MvcPetDetailsPage.ts
│   │   ├── MvcYourDetailsPage.ts
│   │   ├── MvcCoverPage.ts
│   │   └── MvcSummaryPaymentPage.ts
│   └── ctm/                        # Compare the Market aggregator pages (hands off to Quote Journey)
│       ├── CtmBasePage.ts
│       ├── CtmJourneyPage.ts
│       └── CtmResultsPage.ts
├── components/                     # Reusable cross-brand third-party UI widgets
│   ├── GoCardlessDropin.ts         # Shared UK & IE iframe launch, readiness, amount & billing checks
│   ├── GoCardlessBankAuth.ts       # UK (Open Banking + BACS) & IE (SEPA IBAN) bank auth/mandate flows
│   ├── BluePaymentsCardForm.ts     # Inline card payment form
│   ├── CookieBanner.ts             # OneTrust cookie banner (on-demand + Playwright auto locator handler)
│   └── MentionMeModal.ts           # Post-payment referral modal
├── flows/                          # Multi-page business journeys + Allure step reporting
│   ├── quote-journey/              # QuoteJourneyFlow, DirectDebitFlow, PayByBankFlow, CardPaymentFlow
│   ├── supervalu/                  # SuperValuJourneyFlow (Step 3 Add Pet -> Step 1 -> Step 3 loop)
│   └── ctm/                        # CtmToIypFlow (CTM -> dynamic Quote Journey handoff)
├── data/                           # Modular per-brand JSON test data (iyp, pet-direct, supervalu, ctm)
├── fixtures/                       # Modular Playwright DI fixtures composed in fixtures/test.ts
├── tests/                          # Clean specs per brand (zero Allure imports, 3 tags per test)
│   ├── iyp-direct/                 # direct-debit.spec.ts, pay-by-bank.spec.ts, card-payment.spec.ts
│   ├── iyp-ctm/                    # direct-debit.spec.ts, pay-by-bank.spec.ts
│   ├── pet-direct/                 # direct-debit.spec.ts
│   └── supervalu/                  # direct-debit.spec.ts
├── types/testData.ts               # Strict TypeScript data contracts (UK vs IE)
└── utils/                          # stringUtils.ts, reporting.ts, policyManifest.ts, testDataFactory.ts
```

---

## Setup

```bash
npm ci
cp .env.example .env
```

Fill in `.env` (gitignored) if running `iyp-ctm`:

```env
CTM_HTTP_USERNAME=your_ctm_uat_username
CTM_HTTP_PASSWORD=your_ctm_uat_password
```

---

## Running Tests

| Command                   | Description                                                                     |
| ------------------------- | ------------------------------------------------------------------------------- |
| `npm run test:active`     | Run all 3 active brands (`iyp-direct`, `pet-direct`, `supervalu`)               |
| `npm run test:all`        | Run all 4 projects (including `iyp-ctm`)                                        |
| `npm run test:smoke`      | Fast cross-brand `@smoke` subset across `iyp-direct`, `pet-direct`, `supervalu` |
| `npm run test:iyp`        | **PET-2526** — Insure Your Paws Direct UK (8 tests)                             |
| `npm run test:pet-direct` | **PET-2527** — Pet Direct Ireland (4 tests — requires VPN)                      |
| `npm run test:supervalu`  | **PET-2528** — SuperValu Affiliate Ireland (4 tests)                            |
| `npm run test:ctm`        | **PET-2529** — IYP via Compare the Market UK (6 tests)                          |
| `npm run typecheck`       | Strict TypeScript check (`tsc --noEmit`)                                        |
| `npm run lint`            | ESLint + `eslint-plugin-playwright` POM guardrails                              |
| `npm run format:check`    | Prettier formatting check (`npm run format` to auto-format)                     |
| `npm run test:allure`     | Clean, run active suite, and generate Allure report                             |
| `npm run allure:open`     | Open generated Allure report                                                    |
| `npm run report`          | Open Playwright HTML report                                                     |

Recommended runtime: **Node.js 22 LTS** (see `.nvmrc`). Useful env overrides:

```bash
PW_WORKERS=3 npm run test:active        # Override parallel worker count (default: 2)
PW_TIMEOUT_SCALE=1.5 npm run test:iyp   # Scale all timeouts on slow staging days
PW_VIDEO=1 npm run test:iyp             # Enable failure videos locally
PW_TRACE=1 npm run test:iyp             # Enable Playwright trace zip on failure
PW_UNIQUE_EMAILS=false npm run test:iyp # Disable per-test unique emails
```

---

## Reporting & Policy Audit Trail

- **Allure Report:** Automatically labels every test by Jira story (`tms`), brand, currency, feature, and story via `fixtures/base.fixtures.ts` — spec files contain zero Allure imports.
- **Policy Manifest & Jira Summary:** `config/globalSetup.ts` resets `test-results/policy-manifest.jsonl` at run start, every completed checkout appends a structured receipt, and `config/globalTeardown.ts` prints a reconciliation summary table + writes `test-results/policy-summary.md` comparing created policies against each Jira story's expected count.
