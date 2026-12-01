# Hotel Deals and Package Deals contract

## Scope and shared patterns

### Coupons

`Coupon` uses a unique case-insensitive code, description, percentage or fixed NGN value, optional maximum discount, minimum spend, applicable booking type or selected deal IDs, inclusive Africa/Lagos validity dates, optional total/per-customer limits, first-booking restriction, deal/early-bird combination flags, tax-basis flag, and Draft/Active/Paused/Expired status. The standalone `src/utils/couponPricing.ts` validates an explicit basket and returns a rounded whole-naira discount or a reason. The global browser-local NGN floor is the minimum payable per booking, defaults to zero, and is not a real cost price.

The admin owns canonical rolling demo coupon seeds and copies them, the store, pure function and parity test using `node scripts/copy-deal-seeds.mjs`. Admin and customer browser storage do not synchronize. Each customer origin records simulated completed deal bookings locally, including normalized email and optional coupon ID, for local-only first-booking and usage checks. An email is required for customer-specific limits. Checkouts revalidate before recording; usage is not atomic across tabs. No ordinary checkout is included. Flight discounts default to pre-tax base, optionally including taxes; hotel and package quoted totals are treated as the base because taxes are not separated. Package percentage deposits are recalculated on the discounted total; fixed deposits are capped at that total, and balance is the remainder. No payment is processed.

### Blog posts

Both apps use `BlogPost`: `id`, `title`, unique lowercase `slug`, `excerpt`, HTML `body`, `coverImage`, `coverAlt`, `category`, `tags`, `author`, ISO `publishDate`, `status` (`Draft`, `Published`, `Archived`), `seoTitle`, `seoDescription`, `publishedSlugs`, and internal `isSeed`. Categories are a simple independently stored list; categories in use cannot be removed or renamed. A published post requires title, valid slug and date, excerpt, visible body, a safe cover image and alt text. The editor accepts JPG/PNG/WebP up to 5 MB, compresses images and preserves edits when storage is full.

The four existing articles are canonical seeds in admin `src/seeds/blogSeeds.ts`. The seed-copy script copies the model, store, sanitiser, seeds and parity test to the customer app. Stored edits win over seeds, and deletion tombstones prevent deleted seeds returning. Apps have independent browser storage; publishing in admin does not publish on the customer site. Customer lists and homepage show Published posts newest first; archived/draft posts are not displayed. Published slugs remain reserved and redirect to the current slug while the post is Published; unknown or unpublished URLs show not-found. Deleting a post also deletes its redirect history.

Bodies are sanitised on display with an allowlist for headings, paragraphs, lists, links, bold, italic, images and quotes, and safe URLs. The back end must independently validate and sanitise on save and on output, enforce slug uniqueness and preserve redirect history.

### Seed infrastructure

The canonical seed recipes are in admin `src/seeds/dealSeeds.ts`; `node scripts/copy-deal-seeds.mjs` copies them, the storage helper, parity tests and local placeholder into the sibling customer project. One Africa/Lagos calendar date is resolved at module load and passed to every recipe. Tests inject a fixed date; new loads rebase untouched seeds while stored edits retain their saved dates. Bookings must snapshot actual selections and prices; they must never move when the seed clock moves.

Hotel and package booking windows, cut-offs, early-bird checks and past-date checks use the current Africa/Lagos business date, independent of the customer's time zone. Customer-selected dates remain plain calendar dates. The server must enforce the same business time zone when it rechecks bookings.

Seeds contain internal `isSeed: true`, not a customer label or an ID convention. Seven airline, nine active hotel, one draft hotel, seven active package and one draft package seed are defined; Umrah seeds are deferred. Customer exports exclude Draft, Paused and Expired records. An existing stored ID wins over its seed, and seed deletion is recorded; copies created by an admin are not marked as seeds. Existing legacy array storage remains readable, with an envelope written on the next change. The two apps have independent browser storage and do not synchronize.

All seed imagery currently references a local geometric placeholder; licensed photographs are pending. Airline terms and some return segments are fictional placeholders, not actual supplier conditions. Dates, availability, prices and early-bird offers are not live. See [the seed plan](SEED_PLAN.md) and [asset inventory](../ASSETS.md).

Hotels and tour packages are self-contained deals, not references to the existing hotel or package catalogs. This is demo-only: no real payment processing, seat holds or production inventory integration. Airline Deals must not be changed. Reuse existing pagination, styling, image-upload and defaults-plus-exceptions patterns where applicable; adapt category-specific fields without changing Airline Deals.

The hotel catalog stays unchanged until Hotel Deals works end to end (admin, customer search, offers slider and booking queue) and the user has committed to Git. Removing it is a final step requiring confirmation. Package management removal is also last, only after an impact check comparable to the hotel impact check and after the replacement works end to end; nothing is removed now.

## Hotel Deal

### Self-contained hotel and rooms

- Embedded hotel name, address or area, star rating, description, check-in and check-out times, house rules and amenities.
- Amenities: a tick-list of common items (Wi-Fi, pool, parking, breakfast, air conditioning, gym, spa, airport shuttle, etc.) plus an Add other field. Common tick-list values are the customer filter vocabulary; custom amenities are displayed but need not be filter options.
- A gallery of up to 10 uploaded images, with one cover used on search cards and offers sliders. Compress on upload to about 1200px wide. If browser storage is full, show a clear error and keep the unsaved deal in the editor. If storage becomes problematic in testing, report it before lowering the cap.
- Each embedded room type has a stable ID, name and maximum guests (adults and children combined); description and bed type are optional. Inventory and prices are per room type, not catalog references.

### Deal terms and schedule

- Deal title, description, percentage off, fixed nightly rate, free nights or bundle; currency; featured flag; display order; sales window and lifecycle status (Draft, Active, Paused, Expired).
- Per-room-type rates per room per night for each occupancy (single, double, extra adult, child) and meal plan (room only, breakfast, half board, full board). Blank means not offered. Single or double is the base according to adult count, plus the extra-adult rate per adult beyond two and child rate per child. A required blank rate makes that configuration unavailable; total guests cannot exceed the room's maximum.
- For percentage off, the entered rates are normal rates and the percentage is applied to them. Fixed-rate and bundle deals use the entered nightly rates. Inclusions describe the bundle.
- For free nights, enter normal nightly rates and specify stay X, pay Y. Apply once per stay by default; an unchecked-by-default **Repeat for every X nights** option enables repetition. Free nights are the cheapest nights in the stay. The preview identifies the rule and shows each night's rate, free nights and the total.
- Check-in date range, allowed weekdays, minimum and optional maximum nights, booking lead time, and availability date range. Each room type has an explicit default rooms available per night; never infer zero for an unspecified default.
- Sparse exceptions, following the Airline Deals editor pattern, for single dates, date ranges or weekdays within a range. An exception can apply to all room types or selected room types. A rooms-per-night override applies separately to each affected room type; blank availability and per-room rate overrides inherit that room type's own defaults, never an assumed zero. A checked **No sales on these dates** exception closes each affected room type. Single dates take precedence over date ranges, then weekday ranges; overlapping exceptions of the same kind use the last one. Check every night, including blackout dates.
- Stay pricing (occupancy, nightly rates, exceptions and free nights) uses the same standalone calculation in the admin preview and customer search. Until a back end replaces it, the two repositories contain identical copies of the module and its tests; changes must be mirrored and tested in both.
- Pricing failures carry a stable `reason.code`, a `reason.message`, and relevant context such as a date, limit or allowed weekdays. Reasons distinguish check-in dates/weekdays, minimum/maximum nights, booking lead time, sales window, closed dates, insufficient or unspecified inventory, guest capacity, unavailable rates, invalid input and inactive offers. Customer presentation replaces missing-inventory/capacity configuration details with a generic unavailable message and uses the customer page limits for invalid input; the detailed reason remains available for admin preview and logs. Booking-date checks apply when the caller supplies today's date; the illustrative admin preview does not supply it.
- The shared multi-room quote considers every valid guest allocation for one room type and meal plan and reports a failure only if none works. An offer-level unavailable message must likewise account for all room types and meal plans before concluding no selection works. The customer search still uses its existing allocator; the editable details page uses the shared multi-room quote.
- Inclusions such as breakfast, transfer and late checkout; taxes and fees included or not; cancellation policy either non-refundable or free until X days before arrival.

### Hotel Deal data shape

The admin implementation uses the following shape (money amounts are in the deal's currency; dates are `YYYY-MM-DD`):

```ts
type MealPlan = 'room-only' | 'breakfast' | 'half-board' | 'full-board';
type Occupancy = 'single' | 'double' | 'extra-adult' | 'child';
type Rate = { roomTypeId: string; occupancy: Occupancy; mealPlan: MealPlan; price: number };
type HotelException = {
  id: string;
  type: 'single-date' | 'date-range' | 'weekday-range';
  date: string; startDate: string; endDate: string; daysOfWeek: number[];
  roomTypeIds: string[] | null; // null = all room types; otherwise selected room IDs
  roomsAvailablePerNight?: number; // applied per room type; blank inherits its default
  rates: Rate[]; closed: boolean; note: string;
};
type HotelDeal = {
  id: string;
  hotel: {
    name: string; location: string; starRating?: number; description: string;
    amenities: string[]; photos: { id: string; src: string; alt: string }[];
    coverPhotoId: string; checkInTime: string; checkOutTime: string; houseRules: string;
  };
  roomTypes: {
    id: string; name: string; maxGuests?: number; description: string;
    bedType: string; defaultRoomsAvailablePerNight?: number;
  }[];
  title: string; description: string;
  dealType: 'percentage-off' | 'fixed-nightly-rate' | 'free-nights' | 'bundle';
  discount?: number; stayNights?: number; payNights?: number; repeatFreeNights: boolean;
  currency: string;
  schedule: { dateRangeStart: string; dateRangeEnd: string; defaultRates: Rate[]; exceptions: HotelException[] };
  stayRules: {
    validCheckInStartDate: string; validCheckInEndDate: string; allowedCheckInWeekdays: number[];
    minimumNights?: number; maximumNights?: number; bookAtLeastDaysInAdvance?: number;
  };
  inclusions: string[];
  cancellationPolicy: { type: 'free-until' | 'non-refundable'; daysBefore?: number };
  taxesAndFeesIncluded: boolean; salesStartDate: string; salesEndDate: string;
  featured: boolean; displayOrder: number; internalNotes: string;
  status: 'Draft' | 'Active' | 'Paused' | 'Expired'; createdAt: string; updatedAt: string;
};
```

Optional fields allow incomplete drafts; activation validation requires the applicable fields. Cover image selection is independent of photo order. Older single-room exceptions are converted on read without changing their stored records; they retain the same room selection.

### Admin list and form

List search and status filter use shared pagination. Create/edit self-contained hotel and room information and all deal terms above. The preview shows the selected room, guest mix and meal plan, each sample nightly charge, total, free-night calculation and inclusions; it is illustrative and does not create a booking. Only complete, valid deals may be Active, and the form lists missing details. Storage errors must be visible and must not discard the current edits.

### Customer integration and bookings (Step 3 demo)

In hotel search, show matching deals in the existing result-card pattern with a Special offer label. Match location, sales window, check-in and stay rules, available room count on **every** night, room maximum guests and offered occupancy/meal-plan rates. Sum nightly charges and apply the deal terms. Filters use actual amenities and the selected stay's average price per room per night; sorting uses that price or hotel name. With mixed currencies, all results remain visible by name until the customer selects one currency for price comparisons; there is no exchange-rate conversion. Hotel ratings and reviews are not displayed. Landing and homepage hotel offers use eligible deal data and link directly to the URL-backed details selection; their displayed price is an example stay.

Demo checkout creates an in-memory booking snapshot with guest details, optional plain-text special requests of at most 500 characters, stay dates, room count, nightly prices, total and terms. It starts **Pending confirmation**. The unified Bookings page reads independent admin hotel bookings: customer submissions and their requests do not appear there. The existing hotel detail displays its own booking's requests as escaped text. Customer bookings and the original admin fixtures are lost on reload; new admin-created bookings persist in local browser storage as described below. The admin can record a hotel confirmation number and PDF/image voucher and mark **Confirmed**, or mark **Cannot confirm** with a reason. Customer checkout takes no payment; amount paid is zero. A back end must connect the apps, validate and securely expose requests, and preserve booking snapshots even if a deal later changes.

Legacy hotel details and checkout URLs without an ID redirect to search. Numeric IDs 1, 2 and 3 map respectively to `hotel-london`, `seed-hotel-paddington` and `seed-hotel-strand`; unknown IDs redirect to search with a visible message. Existing files are retained for the eventual retirement phase.

The initial hotel flow is `Pending confirmation → Confirmed` or `Pending confirmation → Cannot confirm`; the confirmation number and voucher belong to the confirmed booking, and a reason is recorded for a refusal. The demo allows subsequent corrections between outcomes and records status changes. The demo deadline is the earlier of 24 hours after booking or six hours before check-in, clamped no earlier than booking time; it uses the browser's local time zone. The limits, time zone, overdue action and refunds require product-owner decisions before production.

### Hotel booking follow-up: details (Step B)

The details page allows editing check-in/out, adults, children and rooms, immediately reprices each offered room/meal-plan combination, and shows availability and specific failures. A known selection remains selected even when it stops qualifying; Continue is disabled until it qualifies again or another available combination is selected. Multiple applicable independent failures are available under Other availability details, with room-specific failures identified by room.

The details URL uses `checkIn`, `checkOut`, `adults`, `children`, `rooms`, `roomType` and `mealPlan` only, with dates as `YYYY-MM-DD`; it never includes prices or personal/contact details. On load it validates dates, stay length, counts and option IDs, displays a notice when falling back, and always reprices. Bounds are 1–30 nights within the deal's minimum/maximum, 1–5 rooms, 1–10 adults, 0–6 children and at least one adult per room. Invalid interactive edits show reasons instead of being silently reset. Refresh, Back and links opened in a new tab reconstruct the details selection.

### Hotel booking follow-up: checkout (Step C)

Checkout reconstructs and requotes the URL selection, shows the stay and nightly breakdown, and links back to details with the selection. Missing, invalid or unavailable selections cannot be booked. On submit it rechecks the selection, availability and the displayed price and breakdown; changed or unavailable quotes show a reason and require review, without creating a booking. A synchronous guard and disabled button prevent duplicate submissions in this in-memory flow. The confirmation shows the booking reference and Pending confirmation status. Guest contact fields are component state only and clear on refresh. The back end must perform authoritative, atomic revalidation and idempotent booking creation.

## Package Deal

### Admin model and terms (Step 4)

The admin deal embeds all package details and does not reference the package catalog. The gallery holds up to 10 images, with one cover; images are compressed to about 1200px wide. Storage failures leave the editor open with its changes. Inclusions and exclusions combine common tick-list items with custom entries. Visa and passport notes are optional.

The implemented schedule is **fixed departures**: a date range and days of the week, with default seats and sparse exceptions. Single-date exceptions take precedence over date ranges, then weekday ranges; the last matching exception wins within a type. Blank overrides inherit defaults; “No sales on these dates” closes the departure. No seat hold, real payment or shared inventory is implemented.

```ts
type Sharing = 'single' | 'twin' | 'triple' | 'quad';
type PackageDeal = {
  id: string;
  title: string; description: string; destination: string; departureCity: string;
  meetingPoint: string; durationDays?: number; durationNights?: number;
  photos: { id: string; src: string; alt: string }[]; coverPhotoId: string;
  itinerary: { id: string; day?: number; title: string; description: string }[];
  inclusions: string[]; exclusions: string[]; visaNotes: string; passportNotes: string;
  cancellationScale: { id: string; daysBefore?: number; chargePercent?: number }[];
  currency: 'NGN';
  schedule: {
    dateRangeStart: string; dateRangeEnd: string; daysOfWeek: number[];
    defaultSeats?: number;
    exceptions: {
      id: string; type: 'single-date' | 'date-range' | 'weekday-range';
      date: string; startDate: string; endDate: string; daysOfWeek: number[];
      seats?: number; standardPrices: Partial<Record<Sharing, number>>;
      earlyBirdPrices: Partial<Record<Sharing, number>>;
      earlyBirdBookBy: string; balanceDueDaysBefore?: number; closed: boolean; note: string;
    }[];
  };
  pricing: {
    sharing: Record<Sharing, { enabled: boolean; standard?: number; earlyBird?: number }>;
    childBands: { id: string; minAge?: number; maxAge?: number; price?: number; occupiesPlace: boolean }[];
    maxChildrenPerAdult?: number; earlyBirdBookBy: string;
    deposit: { type: 'fixed' | 'percentage'; amount?: number }; balanceDueDaysBefore?: number;
  };
  minimumTravellers?: number; minimumDecisionDaysBefore?: number;
  maximumGroupSize?: number; bookingCutoffDays?: number;
  salesStartDate: string; salesEndDate: string; featured: boolean; displayOrder: number;
  status: 'Draft' | 'Active' | 'Paused' | 'Expired'; createdAt: string; updatedAt: string;
};
```

Optional fields allow incomplete drafts. Active requires title, description, cover, complete itinerary, at least one enabled sharing option with a price, departure range/weekdays and seats, sales window, deposit and balance rules, minimum/decision and maximum group size, booking cutoff, cancellation scale, and complete configured child bands/exceptions. Supplied invalid values cannot be saved even as Draft. Dates must be ordered; prices and seats non-negative; sales and booking cutoff must permit a scheduled departure. Early-bird prices cannot exceed standard prices; fixed deposits cannot exceed any offered per-person price, and percentages cannot exceed 100%.

Each enabled sharing option has its own standard and optional early-bird price. A blank standard price is not offered; a blank early-bird price means no early-bird price. One book-by date applies across the deal, optionally overridden per exception; prices may also be overridden per exception. Child bands must not overlap, may be open-ended, and have independent prices, with no early-bird discount. `occupiesPlace` defaults to true; a non-occupying infant shares a parent's bed but still counts as a traveller and seat. Maximum children per adult applies across the group. Fixed deposits apply per traveller, including children; percentage deposits apply to each traveller's actual price, rounded to two decimals. The balance is total less deposit. Balance due and minimum-decision dates are calculated as days before departure (defaults 45 and 30).

Customers select an explicit room mix and assign adults and child ages to each room. Every room must be full and include at least one adult; no roommate matching or automatic allocation is assumed. The preview shows places left, applied early-bird/standard rates, totals, deposit, balance due and inclusions. The minimum travellers is a departure-wide operational threshold, not a minimum individual booking size. Demo seats and group size are checked against the selected group only; server-side totals and concurrency are required.

`src/utils/packageDealPricing.ts` is standalone, with its own types and no React/browser imports, ready to copy with its tests for Step 5. It returns an `error` and structured `reason` (`code`, `message`, optional date/limit; configuration details are internal) or a detailed quote. Codes are `invalid_input`, `offer_unavailable`, `sales_window`, `departure_dates`, `departure_weekdays`, `closed`, `no_seats`, `group_size`, `booking_cutoff`, `room_unavailable`, `room_mix`, `child_age`, `children_per_adult` and `configuration`. Configuration failures expose only “This offer is not available for your selection.” to customers; `reason.detail` is for admins/logs only.

### Customer details (Step 5a)

The customer deal details page reprices on changes to departure, adults, child ages, room mix and explicit per-room allocation. The departure selector contains scheduled departures from today onward that are open, have seats, are within the sales window and meet the booking cutoff; the selected group's quote still checks remaining demo seats and all other rules. It shows the allocation, prices, rule, total, deposit, balance due and departure-wide minimum. Search, offers and checkout are available; checkout rechecks the selection and price and creates an independent in-memory booking with a simulated deposit, not a payment.

The URL contains `departure` (`YYYY-MM-DD`), `adults` (1–10), `childAges` (comma-separated, 0–6 ages from 0–120), `rooms` (e.g. `twin-1,single-1`; offered sharing types only, at most 10 rooms), and `alloc`. `alloc` has one entry per room, in the encoded room order, with adult count `a`, place-occupying child count `c`, and, when needed, non-occupying child count `i`; e.g. `a2i1,a1c1`. Child ages are encoded in room order and assigned within each occupancy category. Older links without `i` assign non-occupying children to the first room. This extra count preserves an explicit infant-room choice across refresh and new tabs. No prices, names or contact details belong in the URL.

The page validates values, offered rooms, available departure and allocation, including one adult per room and full room places. Invalid or missing allocation is replaced with a suggested valid allocation when possible and a visible message; if the group cannot fill the selected rooms, the page explains that the mix must change. Other invalid parameters fall back with a visible message. It always recalculates pricing and strips unrelated URL parameters. Interactive mismatches remain visible until corrected. The pricing copies and their shared tests are byte-identical in both apps until the back end replaces them.

### Customer integration and bookings

Matching package deals appear in search and the offers slider. The single admin Bookings page contains independent package bookings, not customer submissions; statuses are **Pending confirmation**, **Confirmed**, **Balance due**, **Completed** and **Cancelled**. Package details contain travellers (including child ages), allocation, departure/return, price breakdown, special requests, deposit and balance, operator confirmation and activity. The original fictional fixtures disappear on reload; new admin-created package bookings and actions persist in the local browser only. No real payment or refund processing occurs.

Allowed transitions are `Pending confirmation → Confirmed / Cancelled`, `Confirmed → Balance due / Completed / Cancelled`, and `Balance due → Completed / Cancelled`; Completed and Cancelled are terminal. Confirmation requires an operator reference and a non-empty PDF/image up to 2 MB. Operator refusal is available while pending and cancels with a required reason, no charge and the paid deposit shown as fully refundable for information only. Customer cancellation requires a reason and snapshots its informational charge from the booking's cancellation scale: select the greatest days-before threshold not exceeding the remaining Lagos calendar days, clamped to zero after departure. No refund is processed.

The confirmation deadline is the earlier of 24 hours after booking or midnight at the beginning of departure day in Africa/Lagos, clamped to booking time. Payment states are Paid in full, Balance overdue after the due date, Balance due from seven days before through the due date, Deposit paid, or Deposit unpaid where no deposit is recorded. The seven-day window is one setting. Only confirmed bookings can record positive balance payments, with a valid date, method note and amount no greater than the outstanding balance; an unpaid deposit must be recorded first outside this demo. Marking Balance due requires an outstanding balance in the window or overdue. Completion requires full payment and a Lagos date after the return date. All successful actions record the actor, time and details; cancellation type and reason are visible in the unified list. The back end must store immutable quote and cancellation snapshots, verify payments, securely validate uploaded files and retain audit history.

## Unified Bookings structure

The admin reads legacy mock/override bookings, managed bookings (including airline deal ticketing), hotel deal bookings and fictional package deal bookings into one list. Display references are source-qualified (`legacy:`, `managed:`, `hotel:` or `package:`) so IDs from different sources remain distinct; duplicate IDs within a source produce an error rather than hiding records. Original IDs and existing data are not changed. Flight deal status displays its own ticketing status, hotel and package deals display their own confirmation status, and ordinary bookings retain their booking status; these unlike workflows are not converted into one another. Payment is displayed separately. A Deal label requires an explicit ID and type: historical airline `dealId` or `details.airlineDealId` is typed by its existing flight booking type; hotel and package records provide both fields.

`/bookings` provides type/status/search filters and shared pagination. Old deal-list URLs redirect to the corresponding type filter; old detail URLs redirect to source-qualified records, which render the existing flight or hotel fulfilment panel. Ordinary details remain accessible and package details provide the demo fulfilment actions above. Source stores and histories remain separate; this is not a migration or a customer-to-admin connection. The back end must generate globally unique durable references, migrate historical records without losing fulfilment or audit history, and provide one authoritative booking list.

### Admin creation from deals

The create page offers Flight deal, Hotel deal, Package deal and Manual booking (no deal, including visa). Deal choices are active-only. Hotel and package selection and pricing use the customer utilities; flight eligibility uses the customer adapter and cutoff helper. A standalone passenger pricing function uses the deal's passenger fares and taxes, with departure-date ages and placeholder rules: infant 0–1, child 2–11, adult 12+, one infant per adult and no infant seat. These are shown to the admin and saved with the quote; actual rules require airline confirmation. Manual hotel entry no longer reads the catalog.

On save, the app re-reads the deal and rejects changed price or terms, records customer and manually received payment, a snapshot of the selection/rates/terms, explicit deal reference, Admin source and creator activity, and opens the corresponding fulfilment detail. Payment is not processed. Hotel/package records and their actions are stored in a separate local key, while old fixtures retain their in-memory behaviour; flight records use the existing managed store. No new seat or room inventory is decremented or reserved. Backend atomic pricing, inventory, unique references, secure customer data, payment verification and shared persistence remain essential.

## Sequencing

Step 2 builds the Hotel Deals admin list and form only. Step 3 adds the customer hotel search, offers slider and booking queue; Steps 4 and 5 address self-contained package deals and their customer flow. Stop after each numbered step and wait for confirmation. Hotel catalog removal is a final step after the prerequisites above. Package management removal is also deferred until its own impact check and a working replacement.
