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
├── pages/                          # Page Objects — top-of-file locator tables + single-screen actions
│   ├── BasePage.ts                 # Engine-agnostic base (navigation, API+loader sync via utils/waits.ts)
│   ├── quote-journey/              # Split UK & IE page classes behind shared interfaces (contracts.ts)
│   │   ├── contracts.ts            # IHomePage, IPetDetailsPage, IQuotePage, ISummaryPage, IPaymentPage
│   │   ├── QuoteJourneyBasePage.ts # Shared loader, active step & scoped React-Select helpers
│   │   ├── iyp/                    # IypHomePage, IypPetDetailsPage, IypQuotePage, IypSummaryPage, IypPaymentPage
│   │   └── pet-direct/             # PetDirectHomePage, PetDirectPetDetailsPage, PetDirectQuotePage, PetDirectSummaryPage, PetDirectPaymentPage
│   ├── supervalu/                  # SuperValu ASP.NET MVC PetQuote pages (/Quote/Step1..4)
│   │   ├── MvcBasePage.ts
│   │   ├── MvcPetDetailsPage.ts
│   │   ├── MvcYourDetailsPage.ts
│   │   ├── MvcCoverPage.ts
│   │   └── MvcSummaryPaymentPage.ts
│   └── ctm/                        # Compare the Market aggregator pages (hands off to IYP Quote Journey)
│       ├── CtmBasePage.ts
│       ├── CtmJourneyPage.ts
│       └── CtmResultsPage.ts
├── components/                     # Reusable cross-brand third-party UI widgets (composition via utils/waits.ts)
│   ├── GoCardlessDropin.ts         # Shared UK & IE iframe launch, readiness, amount, billing + readonly bankAuth
│   ├── GoCardlessBankAuth.ts       # UK (Open Banking + BACS) & IE (SEPA IBAN) bank auth/mandate flows
│   ├── BluePaymentsCardForm.ts     # Inline card payment form
│   ├── CookieBanner.ts             # OneTrust cookie banner (on-demand + Playwright auto locator handler)
│   └── MentionMeModal.ts           # Post-payment referral modal
├── flows/                          # Multi-page business journeys + Allure step reporting
│   ├── quote-journey/              # QuoteJourneyFlow, DirectDebitFlow, PayByBankFlow, CardPaymentFlow
│   ├── supervalu/                  # SuperValuJourneyFlow (Step 3 Add Pet -> Step 1 -> Step 3 loop)
│   └── ctm/                        # CtmToIypFlow (CTM -> dynamic IYP handoff with pre-fill verification)
├── data/                           # Per-brand JSON test data + runtime schema validators in data/index.ts
├── fixtures/                       # Modular Playwright DI fixtures composed in fixtures/test.ts
├── tests/                          # Clean specs per brand (zero Allure imports; 3 tags: @smoke|@regression, @brand, @payment)
│   ├── iyp-direct/                 # direct-debit.spec.ts, pay-by-bank.spec.ts, card-payment.spec.ts
│   ├── iyp-ctm/                    # direct-debit.spec.ts, pay-by-bank.spec.ts
│   ├── pet-direct/                 # direct-debit.spec.ts
│   └── supervalu/                  # direct-debit.spec.ts
├── types/                          # Strict TypeScript data & shared domain types (testData.ts, domain.ts)
└── utils/                          # waits.ts, dates.ts, stringUtils.ts, reporting.ts, cleanConsoleReporter.ts, policyManifest.ts, testDataFactory.ts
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

| Command                   | Description                                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:active`     | Run all 3 active brands (`iyp-direct`, `pet-direct`, `supervalu`)                                                                                                                  |
| `npm run test:all`        | Run all 4 projects (including `iyp-ctm`)                                                                                                                                           |
| `npm run test:smoke`      | Fast cross-brand `@smoke` subset across the 3 active brands (`iyp-direct`, `pet-direct`, `supervalu`) — 5 tests _(CI Jenkins `Jenkinsfile-Smoke` runs `iyp-direct` `@smoke` only)_ |
| `npm run test:iyp`        | **PET-2526** — Insure Your Paws Direct UK (8 tests)                                                                                                                                |
| `npm run test:pet-direct` | **PET-2527** — Pet Direct Ireland (4 tests — requires VPN)                                                                                                                         |
| `npm run test:supervalu`  | **PET-2528** — SuperValu Affiliate Ireland (4 tests)                                                                                                                               |
| `npm run test:ctm`        | **PET-2529** — IYP via Compare the Market UK (6 tests)                                                                                                                             |
| `npm run typecheck`       | Strict TypeScript check (`tsc --noEmit`)                                                                                                                                           |
| `npm run lint`            | ESLint + `eslint-plugin-playwright` POM guardrails                                                                                                                                 |
| `npm run format:check`    | Prettier formatting check (`npm run format` to auto-format)                                                                                                                        |
| `npm run test:allure`     | Clean, run active suite, and generate Allure report                                                                                                                                |
| `npm run allure:open`     | Open generated Allure report                                                                                                                                                       |
| `npm run report`          | Open Playwright HTML report                                                                                                                                                        |

Recommended runtime: **Node.js 22 LTS** (see `.nvmrc`). Useful env overrides:

```bash
# macOS / Linux (Bash)
PW_WORKERS=3 npm run test:active
PW_TIMEOUT_SCALE=1.5 npm run test:iyp
PW_VIDEO=1 npm run test:iyp
PW_TRACE=1 npm run test:iyp
PW_UNIQUE_EMAILS=false npm run test:iyp

# Windows (PowerShell)
$env:PW_WORKERS=3; npm run test:active
$env:PW_TIMEOUT_SCALE=1.5; npm run test:iyp
```

---

## Reporting & Policy Audit Trail

- **Allure Report:** Automatically labels every test by Jira story (`tms`), brand, currency, feature, and story via `fixtures/base.fixtures.ts` — spec files contain zero Allure imports.
- **Policy Manifest & Jira Summary:** `config/globalSetup.ts` resets `reports/policy/policy-manifest.jsonl` at run start, every completed checkout appends a structured receipt outside Playwright's managed `test-results/`, and `config/globalTeardown.ts` prints an informational reconciliation summary table + writes `reports/policy/policy-summary.md` comparing created policies against each project's total test count.
