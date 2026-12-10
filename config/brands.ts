import { escapeRegex } from '../utils/stringUtils';

export type BrandKey = 'iyp-direct' | 'iyp-ctm' | 'pet-direct' | 'supervalu';

export type CurrencyCode = 'GBP' | 'EUR';
export type CurrencySymbol = '£' | '€';

export interface BrandConfig {
  key: BrandKey;
  displayName: string;
  jiraStory: string;
  baseURL: string;
  entryPath: string;
  currency: CurrencyCode;
  currencySymbol: CurrencySymbol;
  locale: 'en-GB' | 'en-IE';
  country: 'United Kingdom' | 'Ireland';
  expectedPolicies: number;
}

export const BRANDS: Record<BrandKey, BrandConfig> = {
  'iyp-direct': {
    key: 'iyp-direct',
    displayName: 'IYP Direct (UK)',
    jiraStory: 'PET-2526',
    baseURL:
      process.env.IYP_BASE_URL || process.env.BASE_URL || 'https://staging.insureyourpaws.co.uk/',
    entryPath: '/',
    currency: 'GBP',
    currencySymbol: '£',
    locale: 'en-GB',
    country: 'United Kingdom',
    expectedPolicies: 6,
  },
  'iyp-ctm': {
    key: 'iyp-ctm',
    displayName: 'IYP via Compare the Market (UK)',
    jiraStory: 'PET-2529',
    baseURL: process.env.CTM_BASE_URL || 'https://journey-gateway-product.uat.ctmers.io/',
    entryPath: '/pet/4.0/start',
    currency: 'GBP',
    currencySymbol: '£',
    locale: 'en-GB',
    country: 'United Kingdom',
    expectedPolicies: 6,
  },
  'pet-direct': {
    key: 'pet-direct',
    displayName: 'Pet Direct (Ireland)',
    jiraStory: 'PET-2527',
    baseURL: process.env.PET_DIRECT_BASE_URL || 'https://stg.petinsurance.ie/',
    entryPath: '/',
    currency: 'EUR',
    currencySymbol: '€',
    locale: 'en-IE',
    country: 'Ireland',
    expectedPolicies: 4,
  },
  supervalu: {
    key: 'supervalu',
    displayName: 'SuperValu Affiliate (Ireland)',
    jiraStory: 'PET-2528',
    baseURL: process.env.SUPERVALU_BASE_URL || 'https://stagingsupervalu.petquote.ie/',
    entryPath: '/Quote/Step1?affiliateNo=SuperValuIns',
    currency: 'EUR',
    currencySymbol: '€',
    locale: 'en-IE',
    country: 'Ireland',
    expectedPolicies: 4,
  },
};

export function getBrandConfig(key: BrandKey): BrandConfig {
  return BRANDS[key];
}

/** Builds a currency-aware price regex (e.g. /£[\d,]+\.\d{2}/ or /€[\d,]+\.\d{2}/). */
export function priceRegex(symbol: CurrencySymbol): RegExp {
  return new RegExp(`${escapeRegex(symbol)}\\s?[\\d,]+\\.\\d{2}`);
}
