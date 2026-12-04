import rawPetDetails from './petDetails.json';
import rawQuoteDetails from './quoteDetails.json';
import rawPersonalDetails from './personalDetails.json';
import rawPaymentDetails from './paymentDetails.json';
import rawCardDetails from './cardDetails.json';
import type {
  CardDetailsData,
  PaymentDetailsData,
  PersonalDetailsData,
  PetDetailsData,
  QuoteDetailsData,
} from '../types/testData';

export const petDetailsData: PetDetailsData = rawPetDetails as PetDetailsData;
export const quoteDetailsData: QuoteDetailsData = rawQuoteDetails as QuoteDetailsData;
export const personalDetailsData: PersonalDetailsData = rawPersonalDetails;
export const paymentDetailsData: PaymentDetailsData = rawPaymentDetails;
export const cardDetailsData: CardDetailsData = rawCardDetails;
