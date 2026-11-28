# Aeropoint: project status

## What we're building
A flight booking platform with a customer website (React, repo: C:\Users\USER\Desktop\aeropoint-express) and an admin dashboard (React, path: C:\Users\USER\Desktop\aeropoint-admin). Flights come from GDS/API modules (Amadeus, AirGateway). There is no back end yet. This work is front end only, to check the two apps line up and to prepare a handover for a back end developer.

## Key decisions
- We create our own airline deals in the admin ("Airline Deals"), separate from the Markup & Tax config. The intended integration is for deals to appear in customer search like normal flights (source = DIRECT, "Special offer" label) and in a homepage offers slider. Today search uses separate deal fixtures and the slider is static.
- Bookings on deals are ticketed manually from the admin (status "Pending ticketing"), not through a GDS API.
- Markup & Tax keeps only the default markup (B2C only, B2B removed), base currency (NGN) and tax. Nothing about airline deals there.
- Deals are built from journeys and segments (for connecting flights). Stops, total time and layovers are calculated, never typed.
- Schedule uses defaults plus exceptions, not a per-day table. Seats are tracked per departure date.
- No hardcoded baggage or refund text. Only show what a deal provides. A deal can only be Active when image, baggage, passenger fares and fare conditions are filled in.
- Payment and seat logic are left to the back end (server-side payment confirmation, seat holds, and price and seat re-checks).
- No mock API server and no import feature. No CSV export.

## AirGateway findings (from their API file)
- Deals can be attached through "qualifiers" (contract_id, promo_code, account_id) per airline, and via AgencyPresets. Booking flow: AirShopping, OfferPrice, OrderCreate, AirDocIssue.
- Prices come in "consumer" and "provider" versions (possibly different currencies). Markup is not in the API.
- Open questions for AirGateway: which airlines accept codes, whether AgencyPresets shows our deals, what consumer and provider prices mean, sandbox details, and the error when a price changes.

## Done so far
- Contract file: airline-deals-contract.md; report: airline-deals-mismatch-report.md
- Customer site: sample deals shown in search through an adapter, conditional baggage and fare conditions, and checkout demo showing "Pending ticketing". The adapter checks adult fares but not all activation requirements, and has eligibility gaps described in the handover.
- Admin: deal form with images (compressed, 2 MB limit), baggage, passenger fares, fare conditions and activation checks; Deal Bookings page with ticketing fields, deadline countdown, validation and activity log
- All Flights removed (from menu, routes and code)
- All Deals pagination: Previous and Next arrows with "Page X of Y", rows per page dropdown (10, 25, 50, 100; default 10), no page number buttons. Shared PaginationControls component, same style as Hotel Management page. Resets to page 1 when search/filters change, localStorage persists rows-per-page choice.
- Deals form with journeys and segments (connecting flights), stops/total time/layovers calculated
- Schedule uses defaults plus exceptions (not per-day table)
- B2B removed from Markup & Tax tab (B2C only, no airline deals on that page)
- CSV export removed (not wanted)
- Deal Bookings page with ticketing fields, deadline countdown, validation and activity log
- Known unrelated lint issues: sidebar and HotelMarkupRules.tsx; 6 npm audit warnings (not fixed, for the developer)
- Back-end handover written in HANDOVER.md and copied to the customer repository; endpoint examples are proposed, not implemented.
- Handover confirmed; open questions grouped by business and technical decisions, and planned Hotel Deals and Tour Package Deals noted.

## Hotel Deals and Package Deals - Step 1 (Discovery & Plan) - COMPLETED

### ✅ CHANGE OF DIRECTION: SELF-CONTAINED DEALS MODEL
- **User decision**: Hotels and packages exist ONLY as deals on customer website, like Airline Deals
- **Decision**: Hotel catalog removal is approved in principle, but deferred until the final step.
- **Benefits**: Simpler architecture, no catalog dependency, deals are self-contained

### ✅ Discovery Complete
- Full analysis of existing hotel/package data models and admin/customer flows
- Contract updated: **docs/deals-hotels-packages-contract.md** (now self-contained model)
- Impact analysis: **IMPACT_ANALYSIS.md** - Complete removal plan with safe phases

### ✅ User Answers Recorded
- Free nights: enter normal per-night rate; offer is "stay X, pay Y"; free nights are cheapest
- Hotel occupancy rates: independent per configuration; blank = not offered
- Package room sharing: single, twin-share, triple-share, quad-share; each has independent pricing
- Child age bands: multiple bands per deal with age ranges and prices
- Early-bird cutoff: one "book by" date per deal; can override per-departure via exceptions
- Blackout dates: support single dates and date ranges using exceptions editor
- Exception inheritance: blank fields inherit defaults; never assume zero rooms; "No sales on these dates" to close

### ✅ Hotel Deals New Data Model (Embedded, Self-Contained)
```typescript
HotelDeal {
  hotel: { name, address, area, starRating, description, photos[], amenities, checkInTime, checkOutTime, houseRules }
  roomTypes: { id, name, maxGuests, description }[]
  // Deal promotional info
  title, description, image, dealType, discount
  // Deal business logic
  schedule (defaults + exceptions), stayRules, inclusions, cancellationPolicy, taxesAndFees
  salesWindow, featured, displayOrder, status
}
// No reference to hotel catalog; all hotel details embedded in the deal
```

### ✅ Package Deals New Data Model (Embedded, Self-Contained)
```typescript
PackageDeal {
  // No packageId reference; details embedded (future enhancement)
  title, description, image
  schedule (fixed dates or flexible range, with defaults + exceptions)
  pricing (base price, room sharing options, child bands, early-bird)
  inclusionsExclusions
  bookingRequirements (minimum travellers, deposit, balance due date, booking cutoff)
  cancellationScale (penalty tiers)
  status
}
// Also self-contained; no dependency on package catalog
```

### ✅ Hotel Deals Admin Form (9 Steps)
1. Hotel Details (name, address, area, photos, amenities, check-in/out, house rules)
2. Room Types (name, maxGuests, description per room type)
3. Deal Basic Info (title, description, promotional image)
4. Deal Type & Discount (percentage/fixed/free-nights/bundle)
5. Rates (occupancy × meal plan grid)
6. Stay Rules (dates, weekdays, min/max nights, advance booking, blackouts)
7. Inclusions & Cancellation (checkboxes, free-cancellation window, refundable)
8. Schedule & Availability (sales window, availability range, default rooms, exceptions with calendar)
9. Sales & Display (featured, display order, currency, status)

## Remaining plan
- **Wait**: The user will answer the four clarification questions in their next message. Do not start or resume Step 2 before then. The earlier, incomplete Hotel Deals implementation already exists and still needs revision for the self-contained model.
- **Step 2**: Hotel Deals Admin Form - embed hotel details, build form UI. Leave hotel catalog code unchanged.
- **Step 3**: Hotel Deals on Customer Site - search results, checkout, deal bookings admin
- **Step 4**: Package Deals Admin Form (follows same self-contained pattern)
- **Step 5**: Package Deals on Customer Site
- Final walkthrough after integration: create a hotel deal in admin, book it on customer site, and verify the booking queue, search and offers slider. Package deal walkthrough.
- Extend handover document when Hotel/Package deal contract is finalized and integration complete.
- **Final step: Remove the hotel catalog** - only after Hotel Deals works end to end (admin form, customer search results, hotel offers slider and booking queue) and the user has committed the work to Git. Wait for confirmation before this step; do not remove or change hotel catalog code now.
  - Candidates for removal: catalog-only pages and components (HotelCatalog, HotelList, HotelListingEdit, HotelEdit, HotelRoomForm, HotelInventory, HotelRateCalendar, HotelBulkUpload, PublicHotels), catalog routes/menu links and catalog-only storage, types and demo data, after checking all dependencies.
  - Review HotelSettings, HotelMarkupRules and their utilities/settings before deciding whether any can be removed; retain anything still needed by deals or other functionality.
  - Adapt catalog-dependent booking creation and dashboard navigation without losing existing booking records or hotel booking/reporting functionality. Preserve stored catalog data until its disposition is agreed; removing code is not approval to erase data.
  - Keep Hotel Deals and its booking queue, customer hotel search/details/checkout, shared components and data used elsewhere, historical bookings/reports, and Airline Deals. Recheck dependencies and verify builds and affected flows before removal.

## Working rules for the AI
- One step at a time. Wait for confirmation before the next.
- Reuse existing components, styles and data formats. Do not create duplicates.
- Do not read .env files or keys. Do not run npm audit fix.
- Update this file after each step.
