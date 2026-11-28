# Hotel Deals and Package Deals Contract (REVISED - Self-Contained)

## KEY CHANGE: Hotel and Package Details Are Embedded in Deals

**Previous approach:** Deals referenced a hotel/package catalog. Admin had to manage hotels and packages separately.

**New approach:** Deals are self-contained. Hotel/package details are embedded directly in each deal. No dependency on separate hotel/package catalog. Hotels and packages exist **only as deals** on the customer website.

This aligns with how **Airline Deals** work: they are independent, self-contained offers. No reference to a "flight catalog."

---

## Part 1: Shared Reusable Components and Patterns

The following are **reused as-is** from Airline Deals and need no changes:

1. **PaginationControls.tsx**: Existing component for list pagination (Previous/Next arrows, "Page X of Y", rows-per-page dropdown, localStorage persistence)
2. **Image compression and upload**: Same 2 MB file size limit, compression to ≤1 MB, data URL storage in browser localStorage (demo)
3. **Status field UI patterns**: Draft → Active/Paused → Expired lifecycle
4. **Shared form input styles**: `inputClass`, `labelClass`, button styles for consistency
5. **Schedule with defaults + exceptions**: Same pattern of dateRangeStart/dateRangeEnd, daysOfWeek, exceptions (single-date, date-range, weekday-range), sparse exception storage (never expanded per-day)
6. **Display order and featured flag**: Both deals have `featured: boolean` and `displayOrder: number`
7. **Currency field**: Both deal types use `currency: string` (ISO 4217 code, default NGN)
8. **Search and filter patterns**: Search by title/description, filter by status, reset to page 1 on filter change

The following patterns need **extraction into shared components** (pulled out for reuse):

1. **Deal activation validation**: Logic that checks if required fields are filled before allowing status = Active. Currently in Airline Deals, should become a shared utility or hook for all deal types. Returns array of missing field names for display.
2. **Schedule exception precedence and lookup**: Single-date > date-range > weekday-range > defaults. Should be a shared utility function.
3. **Offers slider on homepage**: Currently static in customer site. Should be a reusable component that accepts deal array + type (flights/hotels/packages). Shows image, location/destination, "from" price, offer text, "Book now" button.
4. **Deal card for search results**: Should show "Special offer" label when item matches a deal, plus deal-specific pricing and terms.

---

## Part 2: Hotel Deals

### Data Shape: HotelDeal (Self-Contained)

```ts
export type HotelDealStatus = 'Draft' | 'Active' | 'Paused' | 'Expired';
export type HotelDealType = 'percentage-off' | 'fixed-nightly-rate' | 'free-nights' | 'bundle';
export type MealPlan = 'room-only' | 'breakfast' | 'half-board' | 'full-board';
export type Occupancy = 'single' | 'double' | 'extra-adult' | 'child';

// Hotel info embedded in deal
export interface HotelDetails {
  name: string; // Hotel name
  address: string; // Street address
  area: string; // City, district, or area name
  starRating: number; // 1-5 star rating
  description: string; // Hotel description (plain text or HTML)
  checkInTime: string; // HH:MM format, e.g. "15:00"
  checkOutTime: string; // HH:MM format, e.g. "11:00"
  houseRules: string; // E.g. "No pets. Quiet hours 22:00-08:00. ID required."
  amenities: string[]; // E.g. ["Free WiFi", "Pool", "Gym", "Restaurant"]
  photos: Array<{ id: string; url: string; alt: string }>; // Up to 10 photos
}

// Room type available in this deal
export interface DealRoomType {
  id: string; // Stable identifier
  name: string; // E.g. "Double Room", "Suite", "Twin Beds"
  maxGuests: number; // Maximum occupancy for this room type
  description?: string; // E.g. "32 sqm, city view, non-smoking"
}

export interface HotelDealRate {
  occupancy: Occupancy; // Rate applies to this room occupancy level
  mealPlan: MealPlan; // Rate for this meal plan
  pricePerNightNGN?: number; // Nightly rate in NGN; blank means this combo not offered
}

export interface HotelDealInclusion {
  name: string; // E.g. "Breakfast", "Free airport transfer", "Late checkout"
  included: boolean;
}

export interface HotelDealCancellationPolicy {
  freeUntilDaysBeforeArrival: number; // Days before check-in; 0 = day of arrival
  nonRefundableAfter: boolean; // True if non-refundable after the free-cancellation window
}

export interface HotelDealStayRules {
  validCheckInStartDate: string; // YYYY-MM-DD; first date guests can check in
  validCheckInEndDate: string; // YYYY-MM-DD; last date guests can check in
  allowedCheckInWeekdays?: number[]; // 0-6 (Sun-Sat); if supplied, only these weekdays allowed
  minimumNights: number; // Minimum stay length
  maximumNights?: number; // Maximum stay length; omit for no limit
  blackoutDates?: string[]; // YYYY-MM-DD dates when no check-ins allowed (also in exceptions.closed)
  bookAtLeastDaysInAdvance: number; // Booking must be placed this many days before arrival
}

export interface HotelDealException {
  id: string; // Stable identifier
  type: 'single-date' | 'date-range' | 'weekday-range'; // Date matching rule
  date?: string; // YYYY-MM-DD; used by single-date
  startDate?: string; // Inclusive YYYY-MM-DD; used by range rules
  endDate?: string; // Inclusive YYYY-MM-DD; used by range rules
  daysOfWeek?: number[]; // 0-6 (Sun-Sat); used by weekday-range
  roomsAvailablePerNight?: number; // Override; blank inherits deal default
  rateOverride?: Partial<HotelDealRate>[]; // Override rates; blank inherits defaults
  closed: boolean; // True ("No sales on these dates") to block bookings; used for blackouts
  note: string; // Admin note
}

export interface HotelDealSchedule {
  dateRangeStart: string; // YYYY-MM-DD; first date deal is available
  dateRangeEnd: string; // YYYY-MM-DD; last date deal is available
  defaultRoomsAvailablePerNight: number; // Default inventory per night
  defaultRates: HotelDealRate[]; // Default rates
  exceptions: HotelDealException[]; // Sparse overrides
}

export interface HotelDeal {
  id: string; // Stable deal identifier
  
  // Embedded hotel details (NEW - was: hotelId)
  hotel: HotelDetails;
  roomTypes: DealRoomType[]; // Room types available in this deal (NEW - was: roomTypeIds[])
  
  // Deal marketing info
  title: string; // Deal title, e.g. "50% off stays in June at The Ritz London"
  description: string; // Short marketing description
  dealType: HotelDealType; // Type of offer
  discount?: number; // For percentage-off: 0-100; for free-nights: how many free
  image: string; // Customer-facing image URL or data URL (deal promotional image)
  imageAlt?: string; // Required for Active deals
  currency: string; // ISO 4217 code, typically NGN
  
  // Deal business logic
  schedule: HotelDealSchedule; // Availability and rates with defaults + exceptions
  stayRules: HotelDealStayRules; // Check-in dates, nights, blackouts, advance booking
  inclusions: HotelDealInclusion[]; // What's included
  cancellationPolicy: HotelDealCancellationPolicy; // Cancellation terms
  taxesAndFeesIncluded: boolean; // Whether rates include taxes
  salesStartDate: string; // YYYY-MM-DD; first date deal can be purchased
  salesEndDate: string; // YYYY-MM-DD; last date deal can be purchased
  featured: boolean; // Eligible for homepage offers slider
  displayOrder: number; // Ascending display order
  internalNotes: string; // Admin-only notes
  status: HotelDealStatus; // Lifecycle state
  
  createdAt: string; // ISO 8601 timestamp
  updatedAt: string; // ISO 8601 timestamp
}

export type HotelDealDraft = Omit<HotelDeal, 'id' | 'createdAt' | 'updatedAt'>;
```

### Admin UI: Hotel Deals Form Steps

**Step 1: Hotel Details** (NEW)
- Hotel name (text field)
- Address (text field)
- Area/City/District (text field)
- Star rating (dropdown 1-5)
- Hotel description (textarea)
- Photos (image upload, up to 10 images, 2 MB limit each)
- Amenities (multi-select dropdown, pre-populated from Hotel Settings but allow free-form entry)
- Check-in time (time picker, e.g. 15:00)
- Check-out time (time picker, e.g. 11:00)
- House rules (textarea)

**Step 2: Room Types** (NEW)
- Add room type(s):
  - Room name (e.g. "Double Room", "Suite")
  - Maximum guests (number)
  - Description (optional)
- Each room type gets an internal ID for rate configuration
- Table/list showing all room types with edit/delete

**Step 3: Deal Basic Info**
- Deal title (not hotel name; e.g. "Special Summer Offer")
- Deal description (marketing text)
- Upload deal promotional image (2 MB limit)
- Image alt text

**Step 4: Deal Type & Discount**
- Radio: Percentage off | Fixed nightly rate | Free nights | Bundle
- Conditional fields:
  - Percentage off: discount percentage (0-100)
  - Free nights: "Stay X nights, pay for Y nights"
  - Fixed rate: nightly rate (replaces room-only base rate)
  - Bundle: description

**Step 5: Rates**
- For each occupancy (single, double, extra-adult, child) × meal plan (room-only, breakfast, half-board, full-board):
  - Nightly rate in NGN (blank = this combo not offered)
- Display as grid showing all combos
- Note: occupancy rates are independent; a blank field means that occupancy is not offered for the deal

**Step 6: Stay Rules**
- Valid check-in date range (from/to, date pickers)
- Allowed check-in weekdays (checkboxes Mon-Sun; leave empty = all days)
- Minimum nights (required, default 1)
- Maximum nights (optional)
- Advance booking requirement (days before arrival)
- Blackout dates (add/remove single dates or date ranges)

**Step 7: Inclusions & Cancellation**
- Checkboxes: Breakfast, Airport transfer, Late checkout, etc.
- Taxes & fees included: Toggle yes/no
- Free cancellation until (days before check-in)
- After window: Refundable/Non-refundable toggle

**Step 8: Schedule & Availability**
- Sales window (from/to dates when customers can book)
- Availability date range (from/to dates when rooms available)
- Default inventory per night
- Exceptions editor (same as Airline Deals pattern):
  - Add exception: type (single-date, date-range, weekday-range)
  - For each exception: matching dates, rooms-available override (blank = inherit), rate overrides (blank = inherit), "No sales on these dates" toggle, note
  - Blank fields in exception inherit from deal defaults
- Calendar view showing closed dates

**Step 9: Sales & Display**
- Featured toggle
- Display order
- Currency (default NGN)
- Status (Draft/Active/Paused/Expired)
- Internal notes

**Validation for Activation:**
Cannot set status = Active unless all required fields filled:
- Hotel name, address, area, star rating, description
- At least 1 room type (name, maxGuests)
- Deal promotional image and alt text
- All rates filled (or marked as not offered)
- Minimum nights ≥ 1; maximum nights valid if set
- Sales window complete
- Schedule availability complete

**Preview Mode:**
Show as customer would see:
- Hotel name, photo, star rating, amenities
- Deal title, promotional image
- Nightly rate range (e.g. "from ₦45,000")
- Sample 5-night stay calculation
- Inclusions
- Cancellation policy
- Check-in/out times
  roomType: string; // Room type booked
  guestName: string; // Primary guest
  guestEmail: string; // Guest email
  guestPhone: string; // Guest phone
  checkInDate: string; // YYYY-MM-DD
  checkOutDate: string; // YYYY-MM-DD
  nights: number; // Stay length
  roomCount: number; // Number of rooms
  adults: number; // Adult count
  children: number; // Children count
  mealPlan: MealPlan; // Selected meal plan
  occupancy: Occupancy; // Selected occupancy level
  currency: string; // Booking currency (usually NGN)
  nighlyRateNGN: number; // Rate per night
  totalNGN: number; // Total booking amount
  confirmationStatus: HotelDealBookingStatus; // Admin ticketing status
  hotelConfirmationNumber?: string; // Hotel's confirmation number
  voucherFile?: { name: string; mimeType: string; dataUrl: string }; // Uploaded voucher
  cannotConfirmReason?: string; // Reason if status = Cannot confirm
  createdAt: string; // ISO 8601 booking timestamp
  confirmedAt?: string; // ISO 8601 confirmation timestamp
  confirmedBy?: string; // Admin user who confirmed
}
```

### Admin Page: Hotel Deal Bookings
- List of all bookings with filters: status, date range, hotel
- For each booking: guest name, hotel, check-in/out dates, rooms, total, confirmation status
- Click to open details:
  - Booking info (guest, hotel, dates, rates)
  - Admin section:
    - Confirmation status dropdown
    - Hotel confirmation number field
    - Voucher upload (file input)
    - "Cannot confirm" reason field (shown when status selected)
    - Save button
    - Activity log showing status changes with timestamps and actor

---

## Part 4: Package Deals

### Data Shape: PackageDeal

```ts
export type PackageDealStatus = 'Draft' | 'Active' | 'Paused' | 'Expired';
export type DepartureType = 'fixed-dates' | 'flexible-dates';
export type RoomSharing = 'single' | 'twin-share' | 'triple-share' | 'quad-share';
export type ChildPriceBand = { minAge: number; maxAge: number; pricePerPersonNGN: number };

export interface PackageDealDeparture {
  id: string; // Stable identifier
  departureDate: string; // YYYY-MM-DD
  seatsAvailable: number; // How many seats for this departure
  pricePerPersonNGN: number; // Base price (before early-bird discount)
  childPrice?: ChildPriceBand[]; // Child pricing for this departure
}

export interface PackageDealException {
  id: string;
  type: 'single-date' | 'date-range' | 'weekday-range';
  date?: string; // YYYY-MM-DD
  startDate?: string;
  endDate?: string;
  daysOfWeek?: number[]; // 0-6 (Sun-Sat)
  seatsAvailableOverride?: number;
  priceOverride?: number; // Override base price
  closed: boolean;
  note: string;
}

export interface PackageDealSchedule {
  departureType: DepartureType; // Fixed dates or flexible range
  fixedDepartures?: PackageDealDeparture[]; // For fixed-dates mode
  flexibleDateRangeStart?: string; // For flexible-dates: YYYY-MM-DD
  flexibleDateRangeEnd?: string;
  flexibleDefaultSeatsPerDay?: number;
  flexibleDefaultPricePerPerson?: number;
  exceptions: PackageDealException[];
}

export interface PackageDealPricing {
  basePerPersonNGN: number; // Default price per person (before early-bird)
  roomSharing: {
    single?: { enabled: boolean; pricePerPersonNGN: number }; // Single room price (additional cost or discount)
    twinShare?: { enabled: boolean; pricePerPersonNGN: number }; // Twin share (additional cost or discount)
    tripleShare?: { enabled: boolean; pricePerPersonNGN: number }; // Triple share (additional cost or discount)
    quadShare?: { enabled: boolean; pricePerPersonNGN: number }; // Quad share (additional cost or discount)
  };
  childPriceBands: ChildPriceBand[]; // Age-based child pricing; multiple bands per deal (e.g. 0-1, 2-11, 12+)
  earlyBirdPricePerPersonNGN?: number; // Early-bird price per person (discount or new base price)
  earlyBirdCutoffDate?: string; // YYYY-MM-DD global "book by" date; can be overridden per-departure via exceptions
}

export interface PackageDealInclusionsExclusions {
  inclusions: string[]; // What's included: flights, accommodation, transfers, meals, activities, etc.
  exclusions: string[]; // What's not included: visas, travel insurance, personal expenses, etc.
}

export interface PackageDealBookingRequirements {
  minimumTravellers: number; // Minimum group size for tour to proceed
  minimumCutoffDate: string; // YYYY-MM-DD; decision date if minimum not reached by this date
  depositAmount: number; // Amount required upfront in NGN
  balanceDueDate: string; // YYYY-MM-DD; balance payment due date
  bookingCutoffDays: number; // Days before departure that booking must be completed
}

export interface PackageDealCancellationScale {
  daysBeforeDeparture: number; // e.g. 60 days before = 25% penalty
  penaltyPercent: number; // Percentage of total price forfeited
}

export interface PackageDeal {
  id: string;
  packageId: string; // Reference to existing package
  title: string; // Deal title, e.g. "Early bird: Umrah 2026 10% off"
  description: string;
  image: string; // Deal image
  imageAlt?: string; // Required for Active
  currency: string; // Usually NGN
  schedule: PackageDealSchedule; // Departure availability (fixed or flexible dates)
  pricing: PackageDealPricing; // Per-person rates, room sharing, early-bird
  inclusionsExclusions: PackageDealInclusionsExclusions;
  bookingRequirements: PackageDealBookingRequirements; // Min travellers, deposit, balance date, booking cutoff
  cancellationScale: PackageDealCancellationScale[]; // Array of penalty tiers (ascending daysBeforeDeparture)
  salesStartDate: string; // YYYY-MM-DD
  salesEndDate: string; // YYYY-MM-DD
  featured: boolean;
  displayOrder: number;
  internalNotes: string;
  status: PackageDealStatus;
  createdAt: string;
  updatedAt: string;
}

export type PackageDealDraft = Omit<PackageDeal, 'id' | 'createdAt' | 'updatedAt'>;
```

### Admin UI: Package Deals Form Fields

**Step 1: Basic Info**
- Select existing package
- Deal title
- Description
- Upload image

**Step 2: Departure Type & Availability**
- Radio: Fixed departure dates | Flexible date range
- For fixed dates:
  - Add/edit departures: date, seats available, price per person, optional per-departure overrides (child bands, early-bird cutoff)
  - Calendar showing departure dates
- For flexible dates:
  - Departure range (from/to dates)
  - Default seats per day
  - Default price per person

**Step 3: Pricing**
- Base price per person (NGN)
- Room sharing options (all optional, can enable/disable independently):
  - Single: price per person (additional cost or discount)
  - Twin share: price per person (additional cost or discount)
  - Triple share: price per person (additional cost or discount)
  - Quad share: price per person (additional cost or discount)
- Child price bands: multiple age ranges per deal
  - Add/remove bands: min age, max age, price per person
  - E.g. 0-1 years = ₦25K, 2-11 years = ₦50K, 12+ years = adult price
- Early-bird pricing:
  - Early-bird price per person (discount amount or new price)
  - Global "book by" date; can be overridden per-departure via exceptions

**Step 4: Booking Requirements**
- Minimum travellers for tour to proceed
- Minimum cutoff date (decision date if minimum not reached)
- Deposit amount (NGN)
- Balance due date
- Booking cutoff (days before departure)

**Step 5: Cancellation & Exceptions**
- Cancellation scale: table of tiers (days before departure | penalty %)
  - Add/remove tiers
  - Example: 60+ days = 25%, 30-59 days = 50%, 14-29 days = 75%, 0-13 days = 100%
- Exceptions editor (using same pattern as Airline Deals):
  - Type (single-date, date-range, weekday-range)
  - Matching dates
  - Seats available override (blank = inherit default)
  - Price override (blank = inherit default)
  - Early-bird cutoff override (blank = inherit global cutoff)
  - Child price band override (blank = inherit defaults)
  - "No sales on these dates" toggle (closed for cancellations, blackouts)
  - Admin note
  - Exception precedence: single-date > date-range > weekday-range > defaults
  - Blank fields inherit from deal defaults

**Step 6: Inclusions & Exclusions**
- Text area for inclusions (comma-separated or add/remove list)
- Text area for exclusions (comma-separated or add/remove list)
- Common options as quick-add buttons (Flights, Accommodation, Meals, Transfers, Activities, etc.)

**Step 7: Sales & Display**
- Sales window (from/to dates)
- Featured toggle
- Display order
- Internal notes
- Status

**Validation for Activation:**
- Image and alt text
- Package selected
- Pricing complete (base price, room sharing, child bands)
- Booking requirements complete (minimum travellers, deposit, balance date)
- Cancellation scale complete (at least one tier)
- Schedule complete (departures or flexible range)
- Inclusions/exclusions filled in

**Preview Mode:**
- Package name, deal title, image
- "From ₦XXX per person" (early-bird if available, otherwise base)
- Departure dates or range
- Key inclusions
- Booking requirements summary

---

## Part 5: Package Deal Bookings (Admin)

### Data Shape: PackageDealBooking

```ts
export type PackageDealBookingStatus = 'Pending confirmation' | 'Confirmed' | 'Balance due' | 'Completed' | 'Cancelled';

export interface PackageDealPassenger {
  type: 'adult' | 'child'; // Adult or child
  title?: string; // Mr, Mrs, Ms, etc.
  firstName: string;
  lastName: string;
  dateOfBirth?: string; // YYYY-MM-DD
  nationality?: string;
  passportNumber?: string;
}

export interface PackageDealBooking {
  id: string;
  dealId: string;
  packageId: string;
  departureDate: string; // YYYY-MM-DD selected departure
  passengers: PackageDealPassenger[]; // All travellers
  roomSharing: RoomSharing; // Twin share or single supplement
  currency: string;
  basePricePerPersonNGN: number;
  pricePerPersonNGN: number; // After room sharing adjustment
  totalPassengers: number; // Count of adults + children
  totalNGN: number; // Total booking amount
  depositNGN: number; // Deposit paid
  balanceDueNGN: number; // Remaining balance
  confirmationStatus: PackageDealBookingStatus;
  operatorConfirmationNumber?: string; // Tour operator's confirmation
  balanceDueDate: string; // YYYY-MM-DD when balance must be paid
  minimumTravel lers?: number; // For informational display
  minimumCutoffDate?: string; // For informational display (decision on whether tour proceeds)
  createdAt: string;
  confirmedAt?: string;
  confirmedBy?: string;
  cancellationReason?: string; // If status = Cancelled
  cancellationPenalty?: number; // Amount forfeited
}
```

### Admin Page: Package Deal Bookings
- List of bookings with filters: status, departure date range, package
- For each booking: passenger count, departure, total, deposit, balance due, confirmation status
- Click to open details:
  - Booking info (passengers, departure date, pricing)
  - Balance tracking: deposit paid, balance due, balance due date
  - Admin section:
    - Confirmation status dropdown
    - Operator confirmation number field
    - Save button
    - Activity log

---

## Part 6: Customer Site Integration

### Hotel Search Results
- When searching for hotels (check-in/out dates, location, room count):
  - Query: which hotel deals match?
    - Hotel matches the location/search criteria
    - Check-in date is within stayRules.validCheckInStartDate to validCheckInEndDate
    - Check-in date is in an allowed weekday (if stayRules.allowedCheckInWeekdays is set)
    - Guest/room count matches the rates available
    - Stay length is between stayRules.minimumNights and maximumNights (if set)
    - Stay length is not blacked out (all nights not in stayRules.blackoutDates)
    - No exception is closed for any night of the stay
    - Every night has roomsAvailablePerNight > 0 (after accounting for already-booked rooms)
  - If deal matches, add "Special offer" label to hotel result card
  - Show deal nightly rate and total for the selected stay dates

### Hotel Offers Slider (Homepage)
- Display featured hotel deals (featured: true)
- Order by displayOrder
- Each slide shows:
  - Deal image
  - Hotel name
  - "From ₦45,000 per night" (minimum nightly rate)
  - Offer text (e.g. "50% off stays in June", "Free breakfast included")
  - "Book now" button → opens hotel search prefilled with deal criteria

### Hotel Deal Checkout
- Customer completes booking with guest info (name, email, phone)
- Confirm: check-in date, check-out date, room type, meal plan, occupancy, number of rooms
- Payment (Paystack integration, existing)
- On successful payment:
  - Create HotelDealBooking record
  - Status = "Pending confirmation"
  - Show confirmation message with:
    - Booking ID
    - Guest name, hotel, dates, total
    - "Your booking is awaiting hotel confirmation. You'll receive a confirmation email and voucher shortly."

---

### Package Search Results
- When searching for packages (destination, travel dates, traveller count):
  - Query: which package deals match?
    - Package destination matches criteria
    - If dealSchedule.departureType = fixed-dates:
      - At least one departure date is within salesStartDate to salesEndDate
      - That departure is not marked closed
      - That departure has seatsAvailable >= required traveller count
    - If dealSchedule.departureType = flexible-dates:
      - Flexible range falls within salesStartDate to salesEndDate
      - Enough seats available on matching dates
  - If deal matches, add "Special offer" label to package result
  - Show "from ₦XXX per person" and offer text

### Package Offers Slider (Homepage)
- Featured package deals (featured: true), ordered by displayOrder
- Each slide shows:
  - Deal image
  - Package destination
  - "From ₦XXX per person" (early-bird if available, else base price)
  - Offer text (e.g. "Early bird: Umrah 10% off", "Limited seats: Hajj 2026")
  - "Book now" button → opens package search prefilled

### Package Deal Checkout
- Traveller details form (lead traveller + additional travellers)
- Room sharing selection (twin share or single supplement)
- Deposit + balance info:
  - Deposit required: ₦XXX
  - Balance due date: DD MMM YYYY
  - Full total: ₦XXX
- Payment of deposit (Paystack)
- On success:
  - Create PackageDealBooking record
  - Status = "Pending confirmation"
  - Show confirmation:
    - Booking ID
    - Passengers, departure, total
    - Deposit paid: ₦XXX
    - Balance due: ₦XXX by [date]
    - "Your booking is awaiting tour operator confirmation..."

---

## Clarifications Resolved

✅ **Free-nights offers**: Enter normal per-night rate. Offer is "stay X nights, pay Y nights". System calculates total; free nights are the cheapest nights of the stay.

✅ **Hotel occupancy rates**: Independent per configuration (single, double, extra-adult, child). Blank field = occupancy not offered.

✅ **Package room sharing**: Single, twin-share, triple-share, quad-share. Each can be enabled/disabled per deal with independent pricing.

✅ **Child age bands**: Multiple bands per deal. Admin sets age ranges and prices (e.g. 0-1, 2-11, 12+).

✅ **Early-bird cutoff**: One "book by" date for the whole deal, with optional per-departure override via exceptions.

✅ **Blackout dates**: Support both single dates and date ranges using the same exception editor as Airline Deals. Blackout = "closed" exception (No sales on these dates).

✅ **Exception inheritance**: Blank fields in exceptions inherit defaults. Never assume zero rooms. To close dates, admin ticks "No sales on these dates".

---

## Implementation Notes

- All deal bookings are **demo data only**; no real payment is processed server-side.
- Bookings are created with status Pending → admin confirms and adds confirmation number/voucher (hotels) or operator confirmation (packages).
- Admin cannot modify customer-entered details in bookings, only add confirmation/cancellation info.
- All times and dates are in customer's local timezone (not UTC).
- No backend payment confirmation; payment flow is UI-only for demo purposes.
- Booking storage uses browser localStorage for demo (same as airline deals).
