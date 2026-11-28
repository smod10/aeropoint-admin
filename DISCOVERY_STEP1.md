# Step 1: Discovery and Plan - Hotel Deals and Package Deals

## Summary

Completed comprehensive analysis of:
1. **Existing Airline Deals implementation** (admin and customer site)
2. **Current Hotel and Package structures** (data models and admin pages)
3. **Customer site search, booking, and checkout flows**
4. **Reusable components and patterns**

Result: Detailed contract document written to `docs/deals-hotels-packages-contract.md` defining all data shapes, booking flows, admin UIs, and customer-facing logic for Hotel Deals and Package Deals.

---

## Reusable Components (No Changes Needed)

These can be used as-is for both Hotel and Package deals:

1. **PaginationControls.tsx**
   - Previous/Next arrows with "Page X of Y"
   - Rows-per-page dropdown (10, 25, 50, 100)
   - localStorage persistence of selected page size
   - Resets to page 1 when filters change

2. **Image Handling**
   - 2 MB file size limit (rejected if larger)
   - Automatic compression to ≤1 MB
   - Data URL storage in browser localStorage (demo)
   - Same `compressDealImage()` function can be shared

3. **Form Styling & Patterns**
   - Input class: `'mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100'`
   - Label class: `'block text-xs font-medium text-gray-600'`
   - Button styles for primary, secondary, danger actions

4. **Status Lifecycle UI**
   - Status badges: Draft, Active, Paused, Expired
   - Status transition buttons and validation
   - Same color scheme across all deals

5. **Schedule Defaults + Exceptions Pattern**
   - dateRangeStart/dateRangeEnd (availability window)
   - daysOfWeek array (0-6, Sun-Sat)
   - Sparse exceptions (never stored per-day)
   - Three exception types: single-date, date-range, weekday-range
   - Precedence: single-date > date-range > weekday-range > defaults

6. **Display Order & Featured Flags**
   - `featured: boolean` for homepage slider eligibility
   - `displayOrder: number` for ascending order
   - Both used in customer search and admin list sorting

7. **Currency & Base Fields**
   - `currency: string` (ISO 4217 code, default NGN)
   - `createdAt`, `updatedAt` timestamps (ISO 8601)
   - `internalNotes: string` for admin-only information

8. **Search & Filter Patterns**
   - Text search by title/description
   - Status filter dropdown
   - Date range filters
   - Reset to page 1 on filter change
   - Sort by name, status, date, etc.

---

## Components to Extract for Reuse

These currently exist in Airline Deals but should be extracted into shared utilities/components:

### 1. Deal Activation Validation

**Current location:** Airline Deals form
**Purpose:** Prevents status = Active unless all required fields are filled

**What it checks:**
- Image and alt text present
- All segments have cabin baggage and checked baggage specified
- Base fare and taxes filled for adult, child, infant
- Fare conditions (refund/change rules) filled
- Schedule and departures configured

**To Extract:**
Create a shared utility function that:
- Takes a deal object (any type)
- Returns array of missing field names (strings)
- Can be used to:
  - Disable the "Active" status option in dropdown
  - Display clear list of "Required before activation: [list]"
  - Dynamically check fields as form updates

**Signature:**
```ts
function getMissingDealActivationFields(deal: HotelDeal | PackageDeal | AirlineDeal): string[]
```

### 2. Schedule Exception Lookup

**Current location:** Airline Deals service (`getScheduledDepartureDates()`, exception precedence logic)
**Purpose:** Given a date, determine which exception applies (if any), following precedence rules

**Precedence:** Single-date > Date-range > Weekday-range > Default

**To Extract:**
Utility function that:
- Takes date, exception array, defaults
- Returns the effective value (seats, price, closed status, rate overrides)
- Used by both customer search and admin booking management

**Signature:**
```ts
function findApplicableException(
  date: string,
  exceptions: DealScheduleException[],
  defaults: { seatsAvailable: number; price: number; closed: boolean }
): {
  seatsAvailable: number;
  price: number;
  closed: boolean;
  exception?: DealScheduleException;
}
```

### 3. Offers Slider Component

**Current location:** None yet (static in customer home page)
**Purpose:** Homepage slider showing featured deals with images and "Book now" buttons

**To Create as Reusable:**
A component that accepts:
- Array of deals (HotelDeal[] | PackageDeal[] | AirlineDeal[])
- Deal type (flights | hotels | packages)
- Callback for "Book now" action
- Filtered by: featured = true, ordered by displayOrder

**Output per slide:**
- Deal image
- Primary entity (airline name | hotel name | package destination)
- "From ₦XXX" price (nightly for hotels, per-person for packages)
- Offer text (deal title or description snippet)
- "Book now" button

**Reuses:** Existing slider component structure from customer site

### 4. Deal Card for Search Results

**Current location:** Customer site uses NormalizedFlightResult for flights
**Purpose:** Add "Special offer" label and deal-specific pricing to search result cards

**Changes needed:**
- Extend card rendering to show:
  - "Special offer" badge
  - Deal-specific total price (instead of default hotel/package price)
  - Key inclusions or offer text
- Reuse existing card styling and structure

---

## Data Model Comparison

| Aspect | Airline Deal | Hotel Deal | Package Deal |
|--------|--------------|-----------|--------------|
| **Selection** | From journey segments | Existing hotel + room types | Existing package |
| **Availability** | Schedule (defaults + exceptions per date) | Schedule (defaults + exceptions per date) | Schedule (fixed dates or flexible range) |
| **Pricing** | Per passenger type (adult/child/infant) | Per occupancy + meal plan | Per person + room sharing options |
| **Minimum Stay** | Implicit in return dates | Explicit (min/max nights) | N/A (tour dates set) |
| **Inclusions** | Baggage allowances, fare conditions | Breakfast, transfer, checkout time, etc. | Flights, meals, accommodation, activities |
| **Booking Unit** | Full itinerary (1+ passengers) | Room nights (1+ rooms for N nights) | Group of travellers on 1 departure |
| **Admin Confirm** | "Ticketed" via e-ticket numbers | "Confirmed" with hotel conf# + voucher | "Confirmed" with operator conf# |
| **Customer View** | "Pending ticketing" | "Pending confirmation" | "Pending confirmation" |

---

## Admin UI Menu Structure (Proposed)

### Flights > Airline Deals
- List, Create, Edit, Deal Bookings (existing, unchanged)

### Hotels > Hotel Deals *(NEW)*
- List (search, status filter, pagination)
- Create
- Edit
- Hotel Deal Bookings

### Packages > Package Deals *(NEW)*
- List (search, status filter, pagination)
- Create
- Edit
- Package Deal Bookings

---

## Customer Site Integration Summary

### Hotel Search Results
- Show "Special offer" label for deals matching:
  - Hotel + location
  - Check-in within stayRules.validCheckInStartDate to validCheckInEndDate
  - Allowed weekday (if configured)
  - Guest/room count matches available rates
  - Stay length within min/max nights
  - No blackout dates for any night
  - Rooms available every night

### Hotel Checkout
- Existing guest info form (name, email, phone)
- Confirm: check-in, check-out, room type, meal plan, occupancy, room count
- Paystack payment
- Create HotelDealBooking with status "Pending confirmation"

### Hotel Bookings Admin
- List of all HotelDealBooking records
- Click to view/edit:
  - Confirmation status dropdown
  - Hotel confirmation number field
  - Voucher file upload
  - Activity log

---

### Package Search Results
- Show "Special offer" label for deals matching:
  - Package destination + search criteria
  - Departure date(s) available
  - Enough seats for traveller count
  - Within sales window

### Package Checkout
- Traveller details form (lead + additional)
- Room sharing selection
- Display: deposit required, balance due date, total
- Paystack payment of deposit
- Create PackageDealBooking with status "Pending confirmation"

### Package Bookings Admin
- List of all PackageDealBooking records
- Click to view/edit:
  - Confirmation status dropdown
  - Operator confirmation number field
  - Balance tracking
  - Activity log

---

## Questions for You

Before proceeding to Step 2 (Hotel Deals Admin Form), please clarify:

1. **Hotel Deal Types - Free Nights Logic:**
   - For "stay 3 pay 2" offers, should the form accept:
     - Option A: One rate per occupancy/meal plan (the full price for 3 nights)?
     - Option B: Per-night rate and discount percentage?
     - Option C: Separate inputs for paid nights and free nights rates?

2. **Hotel Rates by Occupancy:**
   - Current occupancy options proposed: single, double, extra-adult, child
   - Should rates be cumulative (double = single + X, triple = double + X)?
   - Or independent rates for each?

3. **Package Room Sharing:**
   - Should we support options beyond twin-share and single-supplement?
   - E.g. triple room, quad room, family room?

4. **Child Age Bands (Packages):**
   - For one tour departure, should we allow multiple age bands?
   - E.g. age 0-5 = ₦50K, 6-11 = ₦75K, 12+ = adult price?
   - Or single child price for all children regardless of age?

5. **Early-Bird Pricing (Packages):**
   - Should early-bird pricing apply globally (one cutoff date for entire deal)?
   - Or per-departure (different cutoff per departure date)?

6. **Hotel Blackout Dates:**
   - Should we allow date ranges for blackouts, or only individual dates?
   - Or both (add individual dates or date range in one editor)?

7. **Availability Inheritance:**
   - When an exception has no override, should it inherit default or be treated as 0?
   - E.g. if default is 10 rooms, and date has rate override but no rooms override, does it have 10 rooms or 0?

---

## Next Steps (Waiting for Your Confirmation)

Once you confirm the questions above and approve the data contract, we'll proceed to:

**Step 2:** Hotel Deals Admin Page
- List page with search and status filter
- Create/Edit form with all fields
- Form validation and activation checks
- Preview mode

**Step 3:** Hotel Deals on Customer Site
- Modify hotel search to show deal matches
- Hotel Checkout for deals
- Hotel Deal Bookings admin page

**Step 4:** Package Deals Admin Page
- Same pattern as hotels

**Step 5:** Package Deals on Customer Site
- Same pattern as hotels

---

**Deliverables Completed:**
✅ docs/deals-hotels-packages-contract.md (25.8 KB) - Complete data model and UI specification
✅ DISCOVERY_STEP1.md (this file) - Reusable components, extraction plan, and clarification questions

**Estimated Duration for Steps 2-5:** 4-6 hours depending on answers to clarification questions
