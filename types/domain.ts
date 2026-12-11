/** Shared payment frequency across all UK and Ireland brands (replaces duplicate `MvcPaymentFrequency`). */
export type PaymentFrequency = 'annual' | 'monthly';

/** Annual checkout payment methods supported on Quote Journey Step 4. */
export type AnnualPaymentMethod = 'Card' | 'Direct Debit' | 'Pay by bank';

/** Lifetime Cover vet-fee tier IDs on SuperValu PetQuote Step 3 (`€2,000` / `€4,000` / `€6,000`). */
export type SuperValuVetFeeTier = '2000' | '4000' | '6000';
