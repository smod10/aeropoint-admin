export type { AirlineDeal, DealJourney, DealSegment, DealBaggageAllowance, DealScheduleException } from '../services/airlineDealsService';
import type { AirlineDeal } from '../services/airlineDealsService';

export type NormalizedFlightResult = {
  id: number; airline: string; flightNumber: string; departureTime: string; arrivalTime: string;
  departureAirport: string; arrivalAirport: string; duration: string; stops: number; price: string;
  baggage?: string; isCheapest?: boolean; layovers?: { airport: string; country?: string; duration: string }[];
};
export type AdaptedDealResult = {
  result: NormalizedFlightResult; dealId: string; dealTitle: string; departureDate: string; returnDate?: string;
  adultPrice: number; adultBaseFare: number; adultTaxes: number;
  outboundSegments: NonNullable<AirlineDeal['outboundJourney']>['segments'];
  returnSegments?: NonNullable<AirlineDeal['returnJourney']>['segments'];
  refundConditions?: string; fareConditions?: string;
};
