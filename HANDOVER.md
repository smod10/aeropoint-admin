# Aeropoint: back-end handover

## Start here

- **What exists:** flight, hotel and package deals and deal checkouts; a unified admin Bookings page with fulfilment panels and admin creation; blog publishing; and coupons. See [the airline contract](docs/airline-deals-contract.md) and [hotel/package, blog and coupon contract](docs/deals-hotels-packages-contract.md).
- **What is simulated:** deal inventory, local quotes and redemptions, manual fulfilment, deal-checkout payments and confirmations. No deal payment, inventory hold, ticket issuance or refund is processed. Ordinary checkout may open Paystack, but its browser callback is not verified payment.
- **No shared data:** admin and customer use independent browser storage, fixtures and in-memory bookings. Admin edits do not appear on the customer site; customer bookings do not reach admin. Do not enter real customer data.
- **Build and test:** in each sibling repository (`aeropoint-admin` and `aeropoint-express`), run `npm install`, `npm run build`, then `npm test`. The customer full suite includes browser tests and needs installed Edge (or set `HOTEL_TEST_BROWSER=chrome`). Seed parity tests require both sibling repositories. See [Known issues](#8-known-issues) for slow-browser retries and lint/audit baselines.
- **Reset local data:** back up what is needed and select the correct app origin first. The targeted, destructive reset instructions and keys for deals/bookings, posts and coupons are in [Seed data and ID migration](#seed-data-and-id-migration). Resetting a key also discards its edits and deletion markers; reload restores its defaults. Never use `localStorage.clear()`.
- **Suggested back-end order:** (1) agree product decisions and secure authentication/authorization; (2) model and migrate deals, bookings, content and audit history; (3) implement server pricing, availability, coupons and atomic holds/booking; (4) add verified payment, fulfilment, documents, refunds and notifications; (5) connect both apps, test concurrency and legacy redirects, and complete the [pre-launch checklist](#pre-launch-checklist). Endpoint proposals and rules are below; none is a promised implemented API.

## 1. What this is

These two React applications implement the demo described above. The homepage has one offers section using eligible flight, hotel and package records from the customer app's own seeds/storage; it is not connected to admin edits. Some other modules have API clients; do not assume they provide a working shared back end for these features.

## 2. What the back end must replace

Paths below are relative to the named app. Ordinary temporary UI state, such as an open panel, need not be stored on the server.

| App and file | Current demo source | Replacement |
| --- | --- | --- |
| Admin `src/services/airlineDealsService.ts` | `aeropoint-airline-deals-v1` in localStorage, overlaid with canonical seed recipes for missing IDs. The service also calculates departures and local seats sold. | Shared deal database and admin API; authoritative departure inventory and server calculations. |
| Admin `src/pages/Flights/AirlineDeals.tsx` | Deal list, search and pagination in memory; `aeropoint-deals-page-size` in localStorage. Form images are compressed and stored as data URLs within deals. | Server-filtered/paginated deal list, CRUD and protected image upload/storage. If the rows-per-page preference must follow a user across devices, store it in that user's server preferences; otherwise agree to keep it browser-local. |
| Admin `src/utils/bookingStorage.ts`, `src/types/booking.ts`, `src/pages/Bookings/DealBookings.tsx` | Managed bookings and ticketing changes in localStorage; e-ticket files as data URLs; ticketing activity and deadline display are local. | Shared booking, payment and ticketing records; protected documents; server-authenticated actor and durable audit log. |
| Admin `src/pages/Bookings/BookingCreate.tsx` | Creates local managed bookings and local booking customers; reads a local currency setting. | Booking/customer APIs and authoritative currency configuration. |
| Admin `src/data/mockBookings.ts`, `src/pages/Bookings/BookingList.tsx`, `BookingDetails.tsx`, `BookingEdit.tsx`, `InvoiceView.tsx` | Sample bookings, with some localStorage overrides. | Shared booking list/detail/update and invoice data. |
| Admin `src/data/airports.ts`, `src/data/airlines.ts`, `src/pages/Flights/AirportsList.tsx`, `AirlinesList.tsx` | Static and locally imported airport/airline options used by the deal editor. | Authoritative airport, time-zone and airline reference data available to server validation and search. |
| Admin `src/utils/accountAccess.ts` | Role and actor ID come from localStorage; the default role is `super_admin`. | Real server-verified login, user identity and role permissions; never trust these browser values. |
| Customer `src/data/airlineDeals.ts`, `src/utils/dealFlightAdapter.ts`, `src/pages/FlightSearchResults.tsx` | Local deal fixtures and client-side filtering/formatting; hardcoded normal flights, default route, date carousel and other display values. | Search API using the submitted criteria, joining eligible shared deals with actual supplier flight results; authoritative prices and availability. Keep any UI-only formatting at the display boundary. |
| Customer `src/components/home/TrendingPackages.tsx` | Unified offers section reads eligible flight, hotel and package deals from customer-local seeds/storage, ordered by display order; independent of admin edits. | Featured-deals API and rights-verified hosted images, with server-side eligibility and ordering. |
| Customer `src/components/BookingWidget/AirportInput.tsx`, `FlightsForm.tsx`, `src/components/FlightDetailsModal.tsx`, `src/pages/FlightCheckout.tsx` | Airport choices are static; ordinary search may use router state. Deal checkout reconstructs selection from its URL, prices the whole group and shows an in-memory simulated confirmation. Traveller inputs are not submitted as a booking. Hard-coded flight and old hotel checkout coupon boxes were removed. | Use authoritative airport/city lookup, retrieve the selected deal and current quote, submit validated passengers/contact details, and use server-managed holds, payment and persistent booking status. Do not trust client-side prices or availability. |
| Customer `src/components/PaystackPayment.tsx` | Browser Paystack callback shows a reference pending verification; it does not create or verify a booking. | Server-created payment and verified provider notification/status; show the server's booking and payment state. |
| Customer `src/data/customerBookings.ts`, `src/pages/CustomerDashboard.tsx`, `BookingDetails.tsx`, `BalancePayment.tsx` | Static customer booking fixtures, selected using an email from sessionStorage. | Authenticated customer booking list/detail and payment status from the server, with an agreed secure guest-access flow. |
| Customer `src/pages/Auth.tsx`, `src/components/Navbar.tsx` | Demo sign-in identity kept in sessionStorage. | Real authentication and server-side authorization for customer records. |

Other admin and customer modules also use localStorage, sessionStorage and fixtures; review their integration independently. Hotel, package, blog and coupon details appear below.

## 3. Data model

The full proposed shared shapes are in [`airline-deals-contract.md`](../aeropoint-admin/docs/airline-deals-contract.md) in the admin repository; the companion [`airline-deals-mismatch-report.md`](../aeropoint-admin/docs/airline-deals-mismatch-report.md) describes the integration gaps. These links assume the two repositories are sibling folders.

- **Deal:** ID, title, description, status, currency, fares for adult/child/infant, image and alt text, baggage and fare conditions, sales dates and booking cut-off, featured/order, journeys made of ordered segments, and schedule defaults plus exceptions. Segment times are local to the airports; offsets are relative to each journey's departure date. Legacy top-level route, flight and stops fields are summaries; use the journeys as the detailed source. `internalNotes` is admin-only.
- **DealBooking:** proposed shared booking identity, customer/contact and passengers, selected dates and journey snapshots, amount/currency, separate booking/payment/ticketing states, airline reference, ticket numbers, e-ticket files, ticketing deadline and activity. The real admin `ManagedBooking` in `src/types/booking.ts` is less complete: most deal fields are optional, passengers are abbreviated, and it has a `details` map but no typed journey snapshots, departure dates, amount paid or updated timestamp. The customer demo does not create a `DealBooking`.
- **NormalizedFlightResult:** numeric card ID, airline/flight, local departure and arrival, airports, formatted duration, stops and price; optional baggage, layovers and cheapest marker. The customer `AdaptedDealResult` in `src/types/airlineDeal.ts` carries the string deal ID, selected dates, numeric adult price and fare/tax, segments and optional condition summaries separately. A live API needs stable IDs and numeric amounts in addition to the display string.

**Current code versus the documents:** The admin has typed ticketing fields and a local status-change log, contrary to older paragraphs in the mismatch report saying none are first-class fields. Canonical airline seeds now have structured baggage, image alt text and placeholder fare conditions, and active seeds pass admin activation checks. The customer adapter still only checks adult base fare and tax, not full activation completeness, and does not check the booking cut-off or live sold seats. Thus an arbitrary stored “Active” label is not proof that the current activation rules are met. The adapter's weekday calculation uses a one-based month in `Date.UTC`; its weekday matching can be wrong. Treat the contract as a proposed integration shape, not proof of implemented server validation. The contract requires a ticketing status on every booking; the examples below use `null` before confirmed payment, which needs agreement when finalizing the contract.

## 4. Consolidated proposed endpoint list

**Proposals, not implemented APIs:** the paths and operations below are a single inventory for discussion. The example airline paths following it are illustrative alternatives, not additional implemented APIs. Agree final names, schemas and lifecycle before integration. Admin routes require authentication and authorization; customer booking/document routes need secure authorized access.

| Area | Proposed operations | Required purpose and rules |
| --- | --- | --- |
| Flight deals, public | `GET /api/flights/search`; `GET /api/deals/featured`; `GET /api/deals/{id}` | Merge eligible deals with supplier results, ordered featured offers and public details; exclude internal notes and inactive or unavailable offers. |
| Flight deals, admin | `GET, POST /api/admin/deals`; `GET, PATCH, DELETE /api/admin/deals/{id}`; `POST /api/admin/deals/{id}/duplicate`; `PATCH /api/admin/deals/{id}/status`; `POST /api/admin/deal-images` | Search/paginate, CRUD, duplicate and activate with completeness checks; upload validated images; preserve booking history. |
| Hotel deals, public | `GET /api/hotel-deals/search`, `/api/hotel-deals/featured`, `/api/hotel-deals/{id}`; `POST /api/hotel-deals/{id}/quote` | Validate stays, guest allocations, every nightly room/rate and free-night calculation; return eligible results, public details and authoritative breakdowns. |
| Hotel deals, admin | `GET, POST /api/admin/hotel-deals`; `GET, PATCH, DELETE /api/admin/hotel-deals/{id}`; `POST /api/admin/hotel-deal-images` | Search/paginate, manage and validate activation and protected uploads. |
| Package deals, public | `GET /api/package-deals/search`, `/api/package-deals/featured`, `/api/package-deals/{id}`; `POST /api/package-deals/{id}/quote` | Validate departures, seats, room allocation, age bands, early-bird and deposit/balance terms. |
| Package deals, admin | `GET, POST /api/admin/package-deals`; `GET, PATCH, DELETE /api/admin/package-deals/{id}`; `POST /api/admin/package-deal-images` | Search/paginate, manage and validate activation and protected uploads. |
| Flight checkout | `POST /api/deals/{id}/quote`; `POST /api/deal-holds`; `POST /api/deal-bookings` | Reprice all passengers, check cutoffs and seats, hold/reserve atomically and create idempotent booking from an authoritative quote. |
| Hotel/package checkout | `POST /api/hotel-deal-bookings`; `POST /api/package-deal-bookings` | Atomically recheck quote, eligibility and inventory; snapshot terms and create a durable Pending confirmation booking idempotently. |
| Customer bookings | `GET /api/deal-bookings/{id}`; `GET /api/hotel-deal-bookings/{id}`; `GET /api/package-deal-bookings/{id}` | Return authorized booking, verified payment and fulfilment status; protect guest access and documents. |
| Unified admin bookings | `GET /api/admin/bookings`; `GET /api/admin/bookings/{id}`; `POST /api/admin/bookings` | Single type/status-filtered list, detail and manual/deal creation with explicit typed deal references, unique IDs, snapshots and audit. No separate package queue. |
| Fulfilment and documents | `PATCH /api/admin/deal-bookings/{id}/ticketing`; `PATCH /api/admin/hotel-deal-bookings/{id}/confirmation`; `PATCH /api/admin/bookings/{id}/package-fulfilment`; `POST /api/admin/bookings/{id}/documents` | Enforce type-specific transitions, confirmation/refusal reasons, operator references, balance payments, cancellation tiers and secure document access; record authenticated audit events. A per-type hotel voucher endpoint is an alternative proposed upload design. |
| Payments and refunds | `POST /api/payments`; `POST /api/payments/webhook`; `POST /api/admin/bookings/{id}/refunds` | Provider verification, idempotent reconciliation, partial/balance payments and agreed refund/retry handling; browser callbacks are not proof of payment. |
| Coupons | `GET, POST /api/admin/coupons`; `GET, PATCH, DELETE /api/admin/coupons/{id}`; `POST /api/coupons/quote` | Admin CRUD/status, case-insensitive uniqueness; server validates basket, dates, eligibility, stacking, tax basis, floor and limits, and atomically redeems with booking/payment. Quote alone must not consume usage. |
| Blog and categories | `GET /api/blog/posts`; `GET /api/blog/posts/{slug}`; `GET, POST /api/admin/blog/posts`; `GET, PATCH, DELETE /api/admin/blog/posts/{id}`; `GET, POST /api/admin/blog/categories`; `PATCH, DELETE /api/admin/blog/categories/{id}`; `POST /api/admin/blog/images` | Public published-only, newest-first posts and old-slug redirects; authorized CRUD, publish validation, unique reserved slugs, safe uploads and sanitisation on save and output. |

Business rules are consolidated in [section 5](#5-business-rules-the-server-must-enforce); ownership of unresolved decisions is in [section 7](#7-open-questions). The detailed hotel/package sections later describe existing behavior, not separate endpoint inventories.

### Illustrative airline request examples

Dates, availability, amounts and IDs below are illustrative. A `deal` or `booking` object shown with selected fields is abbreviated; use the contracts for complete shapes. The examples add quote/hold/payment fields not yet defined in the contract.

All GET request examples are the method and URL shown; they have no body. Admin requests require an authenticated, authorized admin. Customer booking access needs authorization, including a secure guest option. Errors must be explicit, including unavailable seats, changed price, expired hold, invalid transitions and failed uploads; the final error schema is open.

#### Customer examples

**Search flights, including deals** — `GET /api/flights/search`

Request: `GET /api/flights/search?origin=LOS&destination=LHR&departureDate=2026-12-10&tripType=One-way&adults=1&children=0&infants=0`

Example response:
```json
{"items":[{"source":"DIRECT","dealId":"deal-demo-2","departureDate":"2026-12-10","currency":"NGN","adultPrice":810000,"result":{"id":102,"airline":"Air France","flightNumber":"AF 149","departureTime":"22:45","arrivalTime":"09:00","departureAirport":"LOS","arrivalAirport":"LHR","duration":"11h 15m","stops":1,"price":"₦810,000","layovers":[{"airport":"CDG","country":"France","duration":"2h 30m"}]}}]}
```
Return normal supplier flights in the same results collection with their source and bookable identity. Include `returnDate` for a return search. `DIRECT` and the separate “Special offer” label are intended deal presentation, not an existing shared API field.

**Deal details** — `GET /api/deals/{dealId}`. Purpose: public description, image, fares and full journeys; never expose internal notes.

Request: `GET /api/deals/deal-demo-2`

Response, abbreviated: `{"deal":{"id":"deal-demo-2","title":"Lagos to London via Paris","tripType":"One-way","currency":"NGN","outboundJourney":{"segments":[{"id":"segment-1","origin":"LOS","destination":"CDG"},{"id":"segment-2","origin":"CDG","destination":"LHR"}]}}}`

**Featured deals for the slider** — `GET /api/deals/featured`. Purpose: public eligible featured offers in ascending display order.

Request: `GET /api/deals/featured`

Response: `{"items":[{"dealId":"deal-demo-2","title":"Lagos to London via Paris","image":"https://example.test/deals/london.jpg","imageAlt":"London","currency":"NGN","fromPrice":810000,"displayOrder":2}]}`

**Check price and seats** — `POST /api/deals/{dealId}/quote`. Purpose: calculate an authoritative price breakdown and current available seats without claiming seats.

Request: `{"departureDate":"2026-12-10","returnDate":null,"passengers":{"adult":1,"child":0,"infant":0}}`

Response: `{"quoteId":"quote-example","dealId":"deal-demo-2","departureDate":"2026-12-10","currency":"NGN","fares":[{"type":"adult","count":1,"baseFare":640000,"taxes":170000}],"total":810000,"availableSeats":12,"expiresAt":"2026-12-01T10:15:00Z"}`

**Hold seats** — `POST /api/deal-holds`. Purpose: atomically reserve seats against a current quote for a limited time.

Request: `{"quoteId":"quote-example","idempotencyKey":"hold-attempt-example"}`

Response: `{"holdId":"hold-example","quoteId":"quote-example","departureDate":"2026-12-10","seats":1,"expiresAt":"2026-12-01T10:15:00Z"}`

**Create booking** — `POST /api/deal-bookings`. Purpose: validate the hold, passengers, price and inventory; create a durable pending-payment booking and start payment.

Request: `{"holdId":"hold-example","idempotencyKey":"booking-attempt-example","contact":{"name":"Ada Okafor","email":"ada@example.test","phone":"+2348000000000"},"passengers":[{"type":"adult","firstName":"Ada","lastName":"Okafor"}]}`

Response, abbreviated: `{"booking":{"bookingId":"booking-example","dealId":"deal-demo-2","currency":"NGN","amount":810000,"paymentStatus":"Pending","ticketingStatus":null},"payment":{"status":"Pending","authorizationUrl":"https://example.test/pay/example"}}`

**Booking status** — `GET /api/deal-bookings/{bookingId}`. Purpose: retrieve the authorized customer's payment and ticketing outcome.

Request: `GET /api/deal-bookings/booking-example`

Response, after verified payment: `{"booking":{"bookingId":"booking-example","dealId":"deal-demo-2","paymentStatus":"Paid","ticketingStatus":"Pending ticketing","currency":"NGN","amount":810000}}`

**Payment notification** — `POST /api/payments/webhook`. Purpose: receive and verify the provider's event, confirm payment on the server and update the booking idempotently.

Request: provider-signed event in the provider's actual format; example placeholder `{"event":"payment-success","reference":"provider-example"}` (not a claimed Paystack schema).

Response: `{"received":true}` only after accepting the verified event; provider-specific response requirements must be confirmed.

#### Admin examples

**List deals** — `GET /api/admin/deals`. Purpose: server-side search, status filter and pagination.

Request: `GET /api/admin/deals?page=1&pageSize=10&search=London&status=Active`

Response, abbreviated: `{"items":[{"id":"deal-demo-2","title":"Lagos to London via Paris","status":"Active"}],"page":1,"pageSize":10,"total":1}`

**Create deal** — `POST /api/admin/deals`. Purpose: save a new deal as a draft or validate it before activation.

Request, abbreviated: `{"title":"Lagos to London via Paris","description":"One-stop flight","tripType":"One-way","currency":"NGN","status":"Draft","outboundJourney":{"segments":[{"id":"segment-1","airline":"Air France","flightNumber":"AF 149","origin":"LOS","destination":"CDG","departureTime":"22:45","departureDayOffset":0,"arrivalTime":"06:20","arrivalDayOffset":1,"cabin":"Economy"}]},"salesStartDate":"2026-12-01","salesEndDate":"2026-12-31","seatsAvailable":12,"bookingCutOffHours":18,"schedule":{"dateRangeStart":"2026-12-01","dateRangeEnd":"2026-12-31","daysOfWeek":[0,1,2,3,4,5,6],"returnDayOffset":7,"defaultAdultPrice":810000,"exceptions":[]}}`

Response, abbreviated: `{"deal":{"id":"deal-example","title":"Lagos to London via Paris","status":"Draft"}}`. Full request and response must conform to the agreed Deal contract; server-generated ID/timestamps and omitted draft fields are not shown.

**Update deal** — `PATCH /api/admin/deals/{dealId}`. Purpose: change deal details, validating affected journeys, schedule, inventory and active completeness.

Request: `{"description":"Updated description","displayOrder":3}`

Response, abbreviated: `{"deal":{"id":"deal-example","description":"Updated description","displayOrder":3,"status":"Draft"}}`

**Delete deal** — `DELETE /api/admin/deals/{dealId}`. Purpose: remove a deal subject to the agreed booking/history policy.

Request: `DELETE /api/admin/deals/deal-example`

Response: `{"deleted":true,"id":"deal-example"}`

**Duplicate deal** — `POST /api/admin/deals/{dealId}/duplicate`. Purpose: create a new unfeatured Draft copy, as in the demo.

Request: `{}`

Response, abbreviated: `{"deal":{"id":"deal-copy-example","title":"Lagos to London via Paris (Copy)","status":"Draft","featured":false}}`

**Pause or activate** — `PATCH /api/admin/deals/{dealId}/status`. Purpose: change publication state; activation must pass all validations.

Request: `{"status":"Paused"}` (or `{"status":"Active"}`).

Response, abbreviated: `{"deal":{"id":"deal-example","status":"Paused"}}`

**Upload deal image** — `POST /api/admin/deal-images`. Purpose: validate and store an image and return a durable reference.

Request: multipart form, `file` = `london.jpg` (image, at most 2 MB input).

Response: `{"imageUrl":"https://example.test/deals/london.jpg"}`. Image alt text is supplied on the deal separately.

**List deal bookings** — `GET /api/admin/deal-bookings`. Purpose: list bookings and filter by ticketing status.

Request: `GET /api/admin/deal-bookings?ticketingStatus=Pending%20ticketing`

Response, abbreviated: `{"items":[{"bookingId":"booking-example","dealId":"deal-demo-2","paymentStatus":"Paid","ticketingStatus":"Pending ticketing"}]}`

**Booking detail** — `GET /api/admin/deal-bookings/{bookingId}`. Purpose: show customer, passengers, payment, deadline, ticketing and activity.

Request: `GET /api/admin/deal-bookings/booking-example`

Response, abbreviated: `{"booking":{"bookingId":"booking-example","dealId":"deal-demo-2","passengers":[{"type":"adult","firstName":"Ada","lastName":"Okafor"}],"paymentStatus":"Paid","ticketingStatus":"Pending ticketing","ticketNumbers":[],"ticketingActivity":[]}}`

**Update ticketing** — `PATCH /api/admin/deal-bookings/{bookingId}/ticketing`. Purpose: save reference, one ticket number per passenger, protected e-ticket references and outcome, with an audit record. A separate protected upload mechanism for e-tickets is needed; its API is not yet agreed.

Request: `{"status":"Ticketed","bookingReference":"PNR123","ticketNumbers":["1234567890123"],"eTicketFiles":[{"name":"ticket.pdf","fileId":"file-example"}]}`

Response, abbreviated: `{"booking":{"bookingId":"booking-example","ticketingStatus":"Ticketed","bookingReference":"PNR123","ticketNumbers":["1234567890123"],"eTicketFiles":[{"name":"ticket.pdf","fileId":"file-example"}]}}`

For an unsuccessful outcome, example request: `{"status":"Cannot ticket","cannotTicketReason":"Airline could not issue the ticket"}`. Example response: `{"booking":{"bookingId":"booking-example","ticketingStatus":"Cannot ticket","cannotTicketReason":"Airline could not issue the ticket"}}`. `fileId` is a proposed protected-file reference, replacing the contract's demo `dataUrl`.

## 5. Business rules the server must enforce

- **Search eligibility:** only publish Active, complete deals within the inclusive sales dates and scheduled travel dates/weekdays, before the booking cut-off measured against the actual outbound departure instant, and with enough seats for the requested passengers on that departure. Check route, trip type and return date. The exact seat-count policy for infants and the sales-date time zone need agreement. Filter closed dates and incomplete fares. Apply the same rules to featured offers; never show an unavailable “from” price as guaranteed.
- **Journeys:** stops = segment count minus one. Convert every segment's local date/time and day offset using its airport's time zone, including daylight-saving changes. Total duration is last arrival instant minus first departure instant; each layover is the next departure instant minus the preceding arrival instant. Validate real airports/times and segment order, reject negative or too-short connections, and flag airport changes, overnight and over-24-hour connections. Calculate return journey offsets relative to the return departure date.
- **Schedule:** generate departures from the inclusive date range and chosen weekdays. Pick one matching exception in priority order: single date, date range, weekday range, then default. Overrides supply seats, adult total price or return-day offset; missing values inherit defaults. A closed exception removes that departure. Reject overlapping exceptions of the same type to avoid ambiguity; the editor currently only warns about them. The current model does not add departures outside the default schedule. Count sold seats and active holds against the selected departure; do not allow an edit that makes existing allocations invalid.
- **Price:** use the exception adult total if supplied, otherwise the schedule default; keep adult/child/infant base fares and taxes in the deal currency. Calculate a full passenger breakdown on the server. How an adult total override is split into fare/tax and how it affects other passenger fares need agreement. Do not assume missing baggage or fare rules.
- **Holds:** quote and hold are not payment. Create and consume holds atomically so concurrent buyers cannot oversell; expire and release unused holds after a server-controlled timeout. Recheck price, seats and eligibility before starting payment and again before committing the booking. Handle retries idempotently.
- **Ticketing:** payment and ticketing are separate. After verified payment, the deal is Pending ticketing. Marking Ticketed requires a non-empty airline PNR and one non-empty ticket number per passenger; marking Cannot ticket requires a reason. The demo logs status changes with actor/time and allows the buttons from any current state; it does **not** define a safe transition policy or automatically refund. The allowed reversals, corrections and deadline behavior must be decided, enforced server-side and audited. Ticketed actor/time and document access must be trustworthy.
- **Activation:** require image and alt text; a cabin and checked baggage choice on every segment (if included, positive pieces and/or weight; if not included, no allowance amounts); non-negative adult, child and infant base fares and taxes; refund and change choices and non-negative fees when “with fee”. Validate journey, schedule, dates, seat counts and connections too. Aircraft and terminals are optional. Incomplete drafts may omit activation-only details.
- **Hotel deals:** enforce inclusive sales/check-in dates, weekdays, length and advance booking rules; check each night's per-room capacity, occupancy and meal rate. Blank exception values inherit defaults, closed dates cannot sell, and the cheapest eligible nights are free under the configured stay/pay rule. Reprice and reserve every night atomically; preserve currency, tax treatment, guest allocation and terms in the booking.
- **Package deals:** enforce scheduled/open departures, booking cutoff, seats, room allocation, child age bands, exception precedence and early-bird book-by dates. The departure minimum is not a minimum individual party size. Snapshot price, deposit, balance due and cancellation scale; prevent overselling. Product decisions below must confirm the demo's age, occupancy, date and cancellation boundaries.
- **Unified bookings and fulfilment:** use a unique server reference and explicit deal ID/type; keep type-specific statuses and history rather than forcing unlike statuses together. Hotel confirmation needs a hotel reference and voucher, or a required refusal reason. Package confirmation needs an operator reference and document; cancellations need a reason, balance payments cannot exceed the amount due, and completion requires paid-in-full status after return. Record authenticated actor, time, actions and immutable quote/terms; the demo's cancellation amounts are informational, not refunds.
- **Coupons:** normalize codes case-insensitively; enforce active status, Lagos dates, applicable type/deals, minimum spend, maximum discount, total/customer limits, first-booking identity and deal/early-bird stacking. The demo rounds discounts to whole naira, respects a global minimum payable floor, defaults to flight pre-tax base and treats hotel/package quoted totals as the base because taxes are not separated. Percentage package deposits are recalculated from discounted total; fixed deposits are capped at that total. The server must decide actual tax/cost allocation, validate every use and redeem atomically and idempotently; never trust browser counts or discounts.
- **Blog:** publish only complete posts with unique reserved slugs, title, excerpt, visible body, cover and alt text; show Published posts newest first and redirect historical published slugs while appropriate. Sanitise bodies on save and output using an approved allowlist; validate uploads, authorize editing and define durable redirect/deletion policy.

## 6. Must-do security and reliability

- Confirm payment on the server using the payment provider's verified notification and/or server verification; the browser callback and demo button are never proof of payment. Validate amount, currency and payment reference against the booking, handle duplicate events idempotently and reconcile missed events.
- Recheck price and inventory on the server before payment and before booking; make holds and inventory updates atomic. Do not charge a changed price without an agreed customer confirmation.
- Protect admin endpoints with real login and role checks. Authorize customer and guest booking access; do not expose admin notes or other customers' information.
- Enforce image type and size limits on the server and store images in managed storage. The current browser rejects inputs over 2 MB and compresses accepted images to at most 1 MB; decide whether the server should preserve those exact limits. Store e-tickets privately with authorized access, not in browser data URLs; the demo accepts PDFs/images up to 2 MB per file.
- Keep a durable, server-authenticated audit log of ticketing actions, including actor, time, previous and new state and relevant changes, not just client-side state.
- Implement the agreed refund policy when ticketing fails or misses its deadline. Record, retry and reconcile refund outcomes and notify the appropriate people; the deadline, eligibility and whether refund initiation is automatic remain open.
- Handle payment succeeding after a hold expires or ticketing fails: do not claim a ticket was issued; preserve the payment record, prevent overselling and initiate the agreed refund/recovery process. Make payment, booking, ticketing and refund updates resilient to retries and partial failure.

## 7. Open questions

### Business decisions (product owner)

- What is the ticketing deadline in hours, when does its clock start, and what exact refund rule applies if ticketing fails or is late? Is the refund full, including fees, and what happens if it fails?
- Who supplies and approves the customer-facing baggage, refund and change wording for each deal?
- What minimum connection time applies, and does it vary by airport, airline or airport change? The admin demo defaults to 60 minutes; this is not a confirmed business rule.
- What currency or currencies may deals and payments use? How should NGN prices, decimals, conversion and rounding be displayed? The demo defaults to NGN and Paystack uses NGN.
- How long do quotes and seat holds last? Are infant passengers counted as seats? Confirm any exceptions to the chosen Africa/Lagos sales-date boundary and define behavior at an exact booking cut-off.
- Which ticketing status transitions and corrections are allowed, who may perform them, and what happens if a ticket is issued after the deadline or after refund starts?
- How should adult price overrides split between base fare and taxes, and should they change child or infant prices? Which price is used for a featured “from” price?
- How should city searches map to airports, and how should normal supplier results be merged, identified and ranked with deals? How are supplier failures shown?
- **Hotels:** confirm the earlier-of-24-hours-or-six-hours-before-check-in confirmation deadline and hotel time zone, overdue handling, reopening/correction, room reservation/release, price/tax treatment and refunds if the hotel cannot confirm. Decide whether and how to migrate catalog records.
- **Packages:** confirm the demo transitions, midnight departure and cancellation-tier boundaries; decide what happens when the departure minimum is not met, how customers are notified, moved or refunded, whether infants take departure seats, and whether roommate matching or a separate single supplement is offered.
- **Deposits, balances and refunds:** decide full payment when booking after the balance due date, payment and deposit verification, due/overdue notifications, reconciliation, refusal refunds and their timing. Should a coupon reduce the deposit or only the balance? Agree rounding and partial-payment/refund treatment.
- **Content and launch:** approve publication and deleted-post redirect policy, licensed photos and actual airline terms; decide Umrah scope and rules, and whether Jerusalem/Nazareth offers may be sold after current travel-advisory review.
- **Retention:** can deals with bookings be deleted, or must they be archived? Agree booking and content retention requirements.

### Technical decisions (back end developer)

- AirGateway: which airlines accept `contract_id`, `account_id` or `promo_code`? Does `AgencyPresets` show our deals? What do consumer and provider prices mean, including their currencies? How do we access and use the sandbox? What exact error is returned when a price changes?
- How will guests securely access bookings and documents? What is the e-ticket upload/download API, file policy and retention period?
- What are the final error formats, payment-provider verification flow and reconciliation rules? Implement the agreed deal archive and history policy.
- Should rows-per-page be shared across devices? Should the server retain the demo's 2 MB input and 1 MB compressed image limits? How should ambiguous/nonexistent local times at daylight-saving changes be handled?
- How will seat/room holds, idempotency, booking updates, coupon reservations/redemptions and usage limits remain atomic across concurrent clients and provider retries? Define abuse limits, ledger reversal and retention, notification delivery, payment/refund reconciliation and authoritative time.
- How will existing booking records, deal references, local post slug history and images be migrated without loss? Define secure upload, malware/type/size validation, private file access, retention, audit and data-deletion policies.
- Define server pricing and tax components for hotel/package quotes and authoritative per-deal cost prices for margin protection. Replace copied browser calculations and verify parity at boundaries before switching both clients.

## 8. Known issues

- Browser tests can time out on this machine's slow development server; rerun a failed browser test once before treating the failure as real.
- Split the admin bundle by page; the production build warns that the main bundle is very large.
- From the customer project, run `npm run test:browser` for the sequential browser tests. They default to installed Microsoft Edge and use a 90-second navigation timeout; set `HOTEL_TEST_BROWSER=chrome` to use installed Chrome instead. Both browsers have passed tests here, but browser runs have also hit development-server navigation timeouts; one page took about 31 seconds to load from the programmatic Vite dev server on this machine. This is a test/dev-server issue and does not affect the production build.
- This is a front-end design handover. Deal checkout payment is simulated where offered; ordinary checkout can open the Paystack SDK when configured, but its browser callback does not verify payment. In-memory deal bookings are lost on reload and the two apps do not share data. The back end must replace these limitations. Existing localStorage-based admin deal and booking screens are described separately above.
- The last-commit full-lint baseline has 29 admin errors and one warning, and no customer lint errors. Review any new diagnostic separately; do not treat existing issues as fixed.
- Admin `npm audit` on 2026-11-29 reports 22 vulnerable package entries (11 moderate, 11 high) after removing unused `xlsx`; it previously reported 23 (11 moderate, 12 high). Audit entries include affected dependants, not necessarily distinct advisories. No audit fix was run:
  - **Build/development only (18):** moderate: `@eslint/config-array`, `@typescript-eslint/eslint-plugin`, `@typescript-eslint/parser`, `@typescript-eslint/type-utils`, `@typescript-eslint/typescript-estree`, `@typescript-eslint/utils`, `baseline-browser-mapping`, `eslint`, `minimatch`, `postcss-selector-parser`, `typescript-eslint`; high: `brace-expansion`, `browserslist`, `nanoid`, `postcss`, `source-map-js`, `vite`, `zod`.
  - **Production dependencies (4 high):** `axios`, `react-router`, `react-router-dom`, `follow-redirects`. Axios and the router are imported by admin application code; assess individual advisories and affected browser paths before deciding exposure. `follow-redirects` is an Axios Node HTTP dependency, not its browser HTTP adapter.
- Customer `npm audit` on 2026-11-29 reports 6 high vulnerable package entries; no audit fix was run:
  - **Build/development only (4):** `nanoid`, `postcss`, `source-map-js`, `vite`; `source-map-js` also reaches the build through the production-declared `@tailwindcss/vite` plugin.
  - **Production dependencies (2):** `react-router`, `react-router-dom`, imported by the application. Review each advisory and affected browser paths rather than assuming all findings are exploitable.
- All booking windows and cut-offs use the Africa/Lagos business date; the back end must calculate and enforce it on the server, not use the browser's or server's local time zone. Customer flight search passes that date to the existing adapter; hotel and package checks use it as well.
- Customer search still has hardcoded display/search defaults and normal flight data; the deal adapter has the eligibility gaps and weekday issue listed above. The existing mismatch report contains conflicting older descriptions of the current ticketing and fare-condition fields.

### Pre-launch checklist

- [ ] Do not enter real customer data into browser storage before an authenticated back end exists.
- [ ] Add per-deal passenger age bands and infant-seat rules to the Airline Deals model/editor using actual airline rules. Admin and customer 0–1 infant, 2–11 child, 12+ adult and no-seat infant defaults are placeholders; airline rules vary.
- [ ] Re-run dependency audits in both projects, assess advisory applicability to deployed code and build infrastructure, and resolve or explicitly accept remaining risks before launch.
- [ ] Inventory and delete the approved seed deals by their internal `isSeed` flag, including the IDs/assets recorded below; preserve real deals, booking history and user data.
- [ ] Audit demo blog posts and seed coupons (`isSeed`) and remove or explicitly approve them before publishing real content or accepting coupon redemptions.
- [ ] Remove invented reviews, testimonials, review counts and star ratings or replace them with verified, authorized data. See [the seed plan](docs/SEED_PLAN.md) for the customer-source inventory.
- [ ] Replace the browser-local coupon demo with authoritative server validation and atomic usage accounting before real redemption; remove or approve the seeded coupons. The old hard-coded coupon boxes were removed.
- [ ] Inventory and replace remote/hotlinked images with locally saved or project-managed assets whose commercial rights are verified; record source, author and licence for each seed image in `ASSETS.md`.
- [ ] Review hard-coded flight/search defaults, ordinary flight and package fixtures, indicative prices, static customer booking data and other placeholder values; replace them with authorized, current data. The ordinary checkout hard-coded coupon boxes were removed; do not restore unvalidated discounts.
- [ ] Replace the identical browser copies of `flightPassengerPricing.ts`, `hotelStayPricing.ts`, `packageDealPricing.ts` and `couponPricing.ts` with authoritative server pricing/validation. Retain parity tests until both clients use server quotes; never trust browser calculations, coupon counts or inventory.
- [ ] Replace browser-only and in-memory bookings, blog posts, coupons, usage ledgers and admin edits with shared protected persistence, verified payment state and an auditable migration. Customer bookings currently do not reach admin and can disappear on reload.
- [ ] Confirm no payment secret keys are present in frontend source, build variables, release bundles or deployed configuration. The Paystack public key is intended for the browser; secret keys and payment verification belong on the server. Do not expose secret values in reports.
- [ ] Keep sanitising blog bodies, including on the back end both on save and on output; verify only approved published content is served.
- [ ] Seed airline deals use real airline names, but their fare conditions and 7 kg cabin baggage are invented; replace them with the relevant airline's actual terms. The return segments on `deal-lagos-london` and `deal-abuja-dubai` are invented and must be replaced with real schedules.
- [ ] Seed hotel star ratings are invented and required by the current admin activation validator; remove or replace them with verified ratings before launch.
- [ ] Rolling seed early-bird book-by dates never expire as long as the seed is reloaded; replace them with authoritative fixed offers before launch.
- [ ] Check current travel advisories and obtain the product owner's decision before offering Jerusalem or Nazareth packages.
- [ ] Keep the “No payment will be processed” notice until the corresponding payment flow is real and server-verified.

### Seed data and ID migration

Canonical recipes: `src/seeds/dealSeeds.ts` in admin. From the admin project run `node scripts/copy-deal-seeds.mjs` to copy the recipes, storage helper, shared parity tests and placeholder asset to the sibling customer project; rerun the parity tests in both repositories. `ASSETS.md` records the temporary project-created graphic; no seed photograph has been licensed yet. The date anchor is Africa/Lagos and is resolved once per module load; fixed dates are injected into tests. Stored records take precedence over seeds by ID, seed deletions are retained and only untouched seeds roll on reload. An internal `isSeed` flag, not a name or ID prefix, identifies seeds.

Blog seeds are canonical in admin `src/seeds/blogSeeds.ts`; the same copy script copies the shared model, store, sanitiser and parity test. The four converted article covers retain existing remote URLs and must be replaced with rights-verified local or managed images before launch. The admin and customer use independent localStorage (`aeropoint-blog-posts` and `aeropoint-blog-categories`); admin edits are not delivered to customers until a back end exists. Back up any needed data before resetting either key: removing it permanently deletes that origin's edits and, for posts, deletion markers. Reload restores default seeds/categories. Do not clear unrelated storage.

Run all tests from either project directory with `npm test`; `tsx` is an admin dev dependency as well as a customer dev dependency. Seed parity tests still require the sibling customer repository to compare records and asset bytes; the admin tests do not use its installed dependencies. The customer suite also tests the customer airline search adapter using the customer project's own dependencies.

**Reset local deal data (destructive):** Only after backing up any needed work and confirming the correct browser and app origin, open that app's developer console and remove the desired keys individually: `localStorage.removeItem('aeropoint-airline-deals-v1')`, `localStorage.removeItem('aeropoint-hotel-deals')`, or `localStorage.removeItem('aeropoint-package-deals')`. Reload the app to restore its untouched rolling seeds. This permanently deletes saved edits, user-created records and seed-deletion markers for the selected type in that browser origin. To also delete the new admin-created hotel/package bookings and their actions, remove `aeropoint-admin-created-deal-bookings`. Admin-created flight deals share the managed-bookings key: to delete only those, run `const k = 'aeropoint-managed-bookings'; const b = JSON.parse(localStorage.getItem(k) || '[]'); localStorage.setItem(k, JSON.stringify(b.filter(x => !(x.source === 'Admin' && x.dealType === 'flight'))));`. These operations do not reset other apps, origins or unrelated bookings. Never use `localStorage.clear()` for this reset.

**Reset local blog/coupon data (destructive):** After the same backup and origin checks, remove only the required key: `localStorage.removeItem('aeropoint-blog-posts')` or `localStorage.removeItem('aeropoint-blog-categories')` for posts/categories; `localStorage.removeItem('aeropoint-coupons')`, `localStorage.removeItem('aeropoint-coupon-floor')` or `localStorage.removeItem('aeropoint-coupon-bookings')` for coupon records, floor or usage ledger. This deletes the corresponding edits, deletion markers or counts from that origin; reload restores default seeds and floor where applicable. Customer in-memory booking confirmations and original in-memory fixtures are lost when that page/application reloads; this does not remove other persisted records.

Customer fixture IDs retained: hotel `hotel-london` and package `package-zanzibar`. Airline IDs `deal-demo-1`, `deal-demo-2`, `deal-demo-3` map respectively to `deal-london-direct-1`, `deal-london-paris-2`, `deal-london-return-3`; `findAirlineDeal` resolves both forms. Homepage airline cards link to `/flights/search` with `from`, `to`, `depart`, `adults`, optional `return`, and `deal` query parameters; search-result links may also carry `children` and `infants`. The selected deal is rechecked and opens the existing search details modal; an unavailable link shows a customer-safe message. Closing removes `deal` with history replacement. Cards use the first search-eligible departure outside the deal's hourly cutoff, calculated in the departure airport's time zone, and show adult base fare plus taxes; departure-specific prices can differ. The back end must independently validate availability, cutoff and the final fare. When a dedicated airline-deal details page exists, switch cards to it and redirect these query links. Existing ordinary package pages and package-deal pages use different stores: the existing ordinary Zanzibar slug is `zanzibar-white-sands`, while the package-deal ID is `package-zanzibar`. When retiring old pages, redirect the old Zanzibar URL to the deal page and preserve the other legacy routes as appropriate; no old page is removed in this step.

The seed IDs to review for deletion before launch are: airline `deal-london-direct-1`, `deal-london-paris-2`, `deal-london-return-3`, `deal-lagos-london`, `deal-abuja-dubai`, `deal-lagos-accra`, `deal-lagos-paris-expired`; hotel `hotel-london`, `seed-hotel-paddington`, `seed-hotel-strand`, `seed-hotel-dubai-coast`, `seed-hotel-paris`, `seed-hotel-maldives`, `seed-hotel-singapore`, `seed-hotel-new-york`, `seed-hotel-dubai-beach`, `seed-hotel-draft`; package `package-zanzibar`, `seed-package-maldives`, `seed-package-dubai`, `seed-package-paris`, `seed-package-bali`, `seed-package-jerusalem`, `seed-package-nazareth`, `seed-package-draft`. Confirm the flag and identity of each record before deletion; never delete user data by ID or title alone.

### Revised phase order

The approved direction is detailed in [the seed plan](docs/SEED_PLAN.md); each implementation step still needs separate confirmation. Selection fixes, seed infrastructure, static-hotel conversion, hotel search filters/sorting, hotel special requests, merged offers, deal dashboard actions, neutral preview wording, package deal search/checkout, unified Bookings structure, demo package fulfilment, browser-local blog publishing and browser-local coupons are complete. Licensed assets remain outstanding. Umrah remains a separate future phase. Finally, after an impact check, a Git commit and explicit approval, retire obsolete hotel catalog/pages, the old tour and Umrah editor/management pages, and customer AdminTours while preserving data and history.

### Blog publishing

The shared model and redirect rules are in [the contract](docs/deals-hotels-packages-contract.md). Browser storage is not a shared publishing system or an authorization boundary. The back end must enforce permissions, validate content, sanitise HTML both on save and on output, manage safe uploads, atomically enforce unique/reserved slugs and retain redirects. A post's old published URLs redirect only while it is published; deletion removes that post and its local redirect history. Decide a durable redirect policy for deletions before launch. The customer body is sanitised with DOMPurify and a URL allowlist; do not rely on client sanitisation as server protection.

### Coupons

The demo is limited to the three deal checkouts. Ordinary flight, hotel and package checkouts were checked and do not apply hard-coded coupon discounts. Canonical rolling seeds, pure validation, local storage and identity tests are copied by `node scripts/copy-deal-seeds.mjs`; admin and customer stores do not synchronize. Each origin keeps its own coupon records (`aeropoint-coupons`), global minimum payable setting (`aeropoint-coupon-floor`) and simulated completed-booking ledger (`aeropoint-coupon-bookings`); the latter stores normalized customer email and optional coupon ID. These counts are local-only, cannot see bookings in another browser, can be altered or cleared, and are not atomic across tabs. Back up needed data before deleting any key. Never enter real customer data into this demo.

The server must validate the code, dates in Africa/Lagos, basket, price, floor, tax basis, deal and early-bird compatibility, customer identity and all limits on every use; never trust browser discounts or usage counts. Reserve/redeem atomically with idempotent booking and payment, enforce abuse/rate limits and authenticated identity, and define release/reversal and refund treatment for cancellations, failures and partial payments. The current single NGN floor is merely a minimum payable total: real margin protection needs an authoritative cost price on each deal, to be added with the back end. Flight base and tax are separate, but hotel/package quotes have no separate tax components and their quoted totals are treated as the discountable base. Implement verified tax allocation on the server.

Package percentage deposits are recalculated from the discounted total and fixed deposits are capped at that total; the remaining balance is never negative. The unresolved deposit policy is grouped under [product-owner decisions](#business-decisions-product-owner).

Retirement candidates include customer `src/pages/HotelDetails.tsx`, `src/pages/HotelCheckout.tsx` and `src/components/HotelDetailsModal.tsx`: their old routes now redirect and no current imports of these files were found. Recheck routes, imports, external links and any other newly unreachable files before removal; preserve shared dependencies still in use. Redirect legacy package slugs to their approved deal replacements when the old package pages are retired: `zanzibar-white-sands` to `package-zanzibar`, `maldives-overwater-retreat` to `seed-package-maldives`, `dubai-luxury-escape` to `seed-package-dubai`, `paris-romantic-getaway` to `seed-package-paris`, `bali-tropics` to `seed-package-bali`, `footsteps-of-christ` to `seed-package-jerusalem`, and `holy-city-discovery` to `seed-package-nazareth`. Review Umrah slugs separately in the Umrah phase; do not silently map them to unrelated deals.

### Unified Bookings: structure

The admin `/bookings` list reads managed (including airline deal ticketing), legacy mock/override, hotel deal and fictional package deal bookings without moving or deleting records. References in the combined view are source-qualified, and duplicate references within one source are reported rather than silently merged. Flight deal ticketing, hotel confirmation and package fulfilment statuses remain distinct; ordinary booking status and payment status are separate. A Deal label needs an explicit deal ID and type; historical flight deal IDs derive their type from the existing flight booking type. Hotel and package records use `dealId` and `dealType`. Existing flight and hotel fulfilment panels remain in use. Original hotel/package fixtures are in memory; admin-created hotel/package records persist locally. Neither reaches customer bookings. The back end must assign globally unique references, migrate all records and histories safely, connect the apps, and provide atomic status updates and payment verification.

Old `/bookings/deals` and `/hotels/deal-bookings` list links redirect to the appropriate type filter; their `/:id` links redirect to the corresponding source-qualified detail. Old `/bookings/type/:moduleType` links redirect to the closest type filter. Other legacy booking details, edits and create forms remain available. Real payment handling is not implemented.

### Package fulfilment demo

The package booking detail records confirmation reference and PDF/image document (maximum 2 MB), operator refusal, customer cancellation, balance payments, and completion with an actor/time activity log. Pending may become Confirmed or Cancelled; Confirmed may become Balance due, Completed or Cancelled; Balance due may become Completed or Cancelled; terminal statuses cannot change. Confirmation requires a reference and document. Operator refusal cancels with a required reason, zero charge and the paid deposit fully refundable for information only. Customer cancellation requires a reason and snapshots the applicable cancellation-tier percentage of the total; no refund is processed. The demo tier selects the greatest threshold at or below whole Lagos calendar days before departure, with past departures clamped to zero. Confirm these boundaries with the product owner.

The countdown uses the earlier of 24 hours after booking and midnight at the start of departure day in Africa/Lagos, never before booking. The single `balanceDueWindowDays` setting defaults to seven; outstanding amounts become Balance due in that window and Balance overdue after the due date. Deposit unpaid is shown separately where applicable. A balance payment requires a recorded deposit, positive amount no greater than the balance, valid non-future date and method note. Completion requires Paid in full and a Lagos date after return. The original fictional fixtures are lost on reload; new admin-created package bookings and actions persist in this browser only. They do not process or verify money; customer bookings still do not reach the admin.

Unresolved package and payment decisions are grouped by owner in [section 7](#7-open-questions).

### Create booking from a deal

The create page offers active flight, hotel and package deals or the existing manual no-deal paths, including visa. Manual hotel details are typed directly and no longer read the hotel catalog. Admin deal bookings capture customer and manual payment information and a quote/terms snapshot, recheck current eligibility and price before saving, and open the appropriate existing fulfilment panel. Hotel/package records and their subsequent actions persist separately under `aeropoint-admin-created-deal-bookings`; original hotel/package fixtures remain in-memory. Admin-created flight deal bookings use the existing managed store. Browser storage is not shared, secure, authoritative or suitable for real customer data.

Flight group pricing uses the standalone passenger function with birth dates at first departure, adult/child/infant base fares and taxes, and the explicit placeholder rules listed in the checklist. The customer's airline selection and package/hotel selection/pricing utilities are copied into admin; keep both copies synchronized until replaced by a shared backend. Admin-created flights use the explicit top-level `dealId` instead of the legacy `details.airlineDealId`; the old admin airline inventory calculation therefore does not subtract them. Existing legacy calculations are unchanged. No new seat or room decrement/reservation is performed; a back end must quote, validate availability and terms, and reserve atomically. Partial package deposits cannot yet be topped up in the existing fulfilment panel; resolve deposit recording before integrating payments.

### Customer flight deal checkout

`/flights/checkout` uses `deal`, `depart`, optional `return`, `adults`, `children` and `infants` for deal selections; unrelated parameters are removed. Names, birth dates, contacts and prices never enter the URL. It reconstructs the deal and quote on refresh or in a new tab, checks sales/travel dates and the departure cutoff with the existing adapter and cutoff helper, and checks seats for adults and children, not infants. It displays each type's base fare and tax, using the departure-specific adult price from the adapter and the deal's child and infant fares. The quote uses representative ages for the selected categories; actual birth dates at the first departure must match those categories before simulated confirmation. Passenger pricing and its tests are identical copies in both apps until the back end replaces them.

The page re-reads browser deal storage before simulation and rejects changed or unavailable selections. Its confirmation and reference exist only in page memory; no payment is processed and no booking reaches admin. Browser checks do not reserve seats or protect against concurrent bookings. The back end must calculate authoritative fares, age rules, cutoff, availability and taxes, atomically recheck and reserve, validate passengers and contact details, and create a durable booking before handling verified payments. The old flight and ordinary-hotel hard-coded coupon boxes were removed; the deal checkout coupon is a local demo and needs server validation.

Banners, hero text, FAQs, visa pages, testimonials and informational pages belong to a later content tool, except for the explicit pre-launch safety cleanup. Real shared persistence, inventory and payments require back-end work.

## 9. How to test

After integration, create complete, eligible deals and test with controlled dates, airport time zones and real server responses:

- Direct flight: zero stops and correct elapsed duration.
- One stop: one stop, correct connection airport and layover.
- Overnight layover: correct local dates, time-zone/DST conversion and total duration.
- Return deal: correct return date, return segments and per-journey offsets.
- City search: all relevant airports match, without unrelated routes.
- Sold-out date and competing holds: no oversell; expiry releases seats.
- Closed date: not returned or bookable, even if defaults have seats.
- Expired deal and sales window: not returned outside the allowed dates.
- Booking cut-off passed: not returned or bookable, including the boundary.
- Incomplete deal: activation rejected and no customer result.
- Mixed results: eligible deals and normal flights use the submitted criteria and correct source and prices.
- Check price changes, duplicate booking/payment events, failed ticketing and deadline refund; verify status, audit, access controls and no browser-only payment confirmation.

## Hotel deals: demo and proposed back-end interface

The self-contained hotel deal shape and scheduling rules are in [the hotel/package contract](docs/deals-hotels-packages-contract.md). Admin deals live in browser localStorage; customer search and offers use their own seed copy and storage, not admin edits. Customer bookings are in memory and disappear on reload; admin fixtures and admin-created local records are independent. A customer request is **not** delivered to the admin queue. No payment is collected and no room is reserved. The hotel catalog and legacy page files remain in place.

The hotel landing, homepage hotel cards and search results use eligible deal records. Search filters by actual amenities and the selected stay's average price per room per night (total divided by rooms and nights), and sorts by that same price or name. When results have different currencies, all remain visible sorted by name; the user must select one currency to filter or sort by price, as no exchange rates are available. Search limits match the details flow: 1–30 nights, up to 5 rooms, 10 adults and 6 children. Result and offer links carry the selected dates, guests, room type and meal plan in the details URL, not prices or contact information. Hotel ratings and reviews are not displayed. Legacy `/hotels/details` and `/hotels/checkout` with no hotel ID redirect to search; numeric IDs 1, 2 and 3 map to `hotel-london`, `seed-hotel-paddington` and `seed-hotel-strand`, and unknown IDs redirect with a notice. A future back end must preserve these redirects and implement equivalent availability/filtering and pricing.

The standalone `hotelStayPricing.ts` and its tests are identical copies in both apps until the back end replaces them. Server pricing and availability must be authoritative: validate sales and stay dates, check-in weekday, min/max nights, lead time, room capacity and adult/child distribution, per-room nightly inventory, rate/meal-plan availability, exceptions and cheapest free nights. Blank exception values inherit the relevant room defaults; closed dates stop sales. Requote and atomically validate inventory at booking time, reject stale prices or unavailable rooms explicitly, and snapshot the deal, guests, nightly amounts and terms on the booking. Never trust router state or client prices. Decide how dates and check-in times map to the hotel's time zone.

Pricing now returns structured failure codes and readable messages: `invalid_input`, `room_unavailable`, `offer_unavailable`, `sales_window`, `book_ahead`, `check_in_dates`, `check_in_weekdays`, `minimum_nights`, `maximum_nights`, `blackout`, `no_rooms`, `availability_missing`, `capacity_missing`, `too_many_guests` and `rate_unavailable`. Include the relevant date, limit or weekdays where applicable. A room/meal-plan failure must be returned only after all valid guest allocations fail; an offer-level failure must consider all room types and meal plans. The server must make these decisions authoritatively and return equivalent actionable reasons, not infer an error from a single failed allocation. When multiple rules fail, provide the primary actionable reason and other independently applicable reasons; distinguish room-specific failures.

The details URL carries only `checkIn`, `checkOut` (both `YYYY-MM-DD`), `adults`, `children`, `rooms`, `roomType` (ID) and `mealPlan`; prices, names and contact information are excluded. On load the page checks dates are real and not past, checkout follows check-in, and stay length is 1–30 nights and within the deal minimum/maximum. It accepts 1–5 rooms, 1–10 adults, 0–6 children and at least one adult per room; invalid values are reset with a visible notice. Unknown room/meal options fall back to the first available option, or the first offered option if none is available. The details page reprices on every edit and restores selections from the URL on refresh, Back and new-tab links. Limits and input messages are in customer `src/utils/hotelDealSelection.ts` for reuse by checkout.

Checkout reconstructs the selection and quote from the same URL parameters, including in a new tab or after refresh, and its Change link returns to details with the selection. Missing, malformed, duplicate or unavailable parameters block booking rather than silently accepting a fallback. Prices and contact details are not read from the URL; unrecognized checkout query parameters are removed. Name, email, phone and optional special requests remain in component state and are cleared by refresh. Special requests are plain text, limited to 500 characters, and copied into the in-memory booking; the admin detail view renders the same field as escaped text for its own separate records. The back end must validate the length and treat this field as untrusted text, save it securely and expose it only to authorized fulfilment staff. If saved drafts are wanted, the back end must provide them securely.

Before creating an in-memory booking, checkout checks the URL selection has not changed, requotes using today's date, and rejects unavailable selections or changes to currency, tax-inclusion status, total or per-room nightly breakdown. It disables submission and uses a synchronous guard against double submission. This is not an inventory hold or a substitute for server idempotency: the back end must independently validate the selection, price and all nightly inventory atomically at booking time, reject changed prices explicitly, and use an idempotency key.

### Hotel pricing failure messages

The shared pricing module retains these exact detailed messages; `{...}` denotes a value supplied by the quote. Customer details/checkout use the multi-room quote. The customer message adapter replaces the configuration and invalid-input details as noted; raw reasons remain available for the admin preview and configuration logs.

| Code | Detailed pricing message(s) | Customer display |
| --- | --- | --- |
| `invalid_input` | “Choose a valid check-in date, 1–365 nights and number of rooms.”; “Check-in cannot be in the past.”; “Choose a valid number of adults and children.”; “Choose 1–8 rooms, at most 32 adults and 32 children, and at least one adult per room.” | Not displayed verbatim. Customer input validation uses “Choose valid dates, with check-in today or later and check-out after check-in.”, “Choose a stay of 1–30 nights.” or “Choose 1–5 rooms, 1–10 adults and 0–6 children, with at least one adult per room.” Any pricing-level `invalid_input` is mapped to “Choose valid dates (1–30 nights), 1–5 rooms, 1–10 adults and 0–6 children, with at least one adult per room.” |
| `room_unavailable` | “This room type is not available.” | Passed through if received; a missing customer option normally uses the no-options message below. |
| `offer_unavailable` | “This offer is not currently available.” | Displayed. |
| `sales_window` | “This offer is not available to book on this date.” | Displayed. |
| `book_ahead` | “Book at least {limit} day(s) before check-in.” | Displayed, with the correct singular or plural word. |
| `check_in_dates` | “Check-in must be between {start} and {end}.” | Displayed. |
| `check_in_weekdays` | “This offer only allows check-in on {weekdays}.”; “No check-in days are available for this offer.” | Displayed. |
| `minimum_nights` | “This offer requires at least {limit} night(s).” | Displayed, with the correct singular or plural word. |
| `maximum_nights` | “This offer allows at most {limit} night(s).” | Displayed, with the correct singular or plural word. |
| `blackout` | “No rooms available on {date}; this date is closed to bookings.” | Displayed. |
| `no_rooms` | “No rooms available on {date}.”; “Not enough rooms available on {date}.” | Displayed. |
| `availability_missing` | “Room availability is not set for {date}.” | Never displayed to customers; replaced by “This offer isn't available for your dates.” |
| `capacity_missing` | “The maximum number of guests for this room has not been set.” | Never displayed to customers; replaced by “This offer isn't available for your dates.” |
| `too_many_guests` | “Guests exceed this room’s maximum.”; “The selected rooms cannot accommodate {count} guests.” | The first is a single-room/admin-preview message; the second is shown by the customer multi-room quote. |
| `rate_unavailable` | “The {occupancy} rate is not offered with {meal plan} on {date}.”; “The selected guests cannot be accommodated with the available rates for this room and meal plan.” | The first is a single-room/admin-preview message; the second is shown by the customer multi-room quote. |

Other customer selection/checkout failures are “Some selection details were invalid or missing and have been reset.”, “No room and meal plan is available for this selection.”, “Your selection has changed. Please review it before booking.”, “The price has changed. Please review your selection before booking.” and “Enter your name, email and phone.” Unknown deal IDs show “This offer is unavailable.” Details can prefix room-specific messages with the room name and offer additional applicable reasons under Other availability details.

The shared multi-room pricing function permits 1–365 nights, 1–8 rooms, up to 32 adults and 32 children, with at least one adult per room. Customer search, details and checkout apply the narrower limits above. The admin single-room preview uses the pricing function's 365-night limit and room capacity, not the details-page guest/room caps. Per-room quotes are cached only inside one multi-room quote, keyed by adults and children; allocation results are keyed by rooms and remaining adults/children. Both caches are discarded when that quote returns, so changing a deal or dates starts a fresh cache.

The proposed hotel endpoints are included in [the consolidated endpoint list](#4-consolidated-proposed-endpoint-list).

Use real authentication and authorization for admin and customer access, private document storage, durable audit records and explicit validation/upload errors. The local actor role and voucher data URLs are demo-only. Handle notifications and concurrent updates on the server. Integrate real payment only under a separately agreed flow; demo amount paid is zero and is not evidence of payment.

Unresolved hotel decisions are grouped by owner in [section 7](#7-open-questions).

## Package deals: admin and proposed back-end interface

The self-contained package model and validation are in [the hotel/package contract](docs/deals-hotels-packages-contract.md). The admin list/editor persists only in this browser's localStorage. Customer package search, offers, details and in-memory booking are implemented separately; existing ordinary package management remains unchanged. The standalone `src/utils/packageDealPricing.ts` includes its own types and has no browser or React imports; its customer copy and tests must remain identical until the server replaces them.

The schedule uses fixed departure ranges and weekdays, default seats and sparse exceptions. Blank exception values inherit defaults; closed dates stop sales; single dates take precedence over ranges and weekday ranges, with the last matching exception winning within a kind. Sharing prices and early-bird prices are per adult and per option, with a deal-wide book-by date and exception overrides. Child bands have individual prices, never early-bird, and may be open-ended; non-occupying infants share a parent's bed but currently count against departure seats. A selected group specifies its room mix and per-room adults/child ages; every room is full and has at least one adult. The departure minimum is informational for each booking, not a minimum individual booking size. Deposit is fixed per traveller or a percentage of each traveller's price; balance and decision dates are offsets from departure.

Pricing returns structured codes `invalid_input`, `offer_unavailable`, `sales_window`, `departure_dates`, `departure_weekdays`, `closed`, `no_seats`, `group_size`, `booking_cutoff`, `room_unavailable`, `room_mix`, `child_age`, `children_per_adult` and `configuration`, with a readable message and date/limit where relevant. A configuration problem returns the customer-safe message “This offer is not available for your selection.”; its `detail` is for admin and server logs only. Server validation and quote calculation must reproduce these rules, apply exception precedence, enforce actual remaining seats and departure-wide group limits, reprice on booking, snapshot terms, and prevent concurrent overselling. The current quote checks only the selected group; it does not reserve or deduct seats.

The proposed package endpoints are included in [the consolidated endpoint list](#4-consolidated-proposed-endpoint-list); unresolved decisions are grouped by owner in [section 7](#7-open-questions). No current preview amount represents payment.

### Package deal search and checkout

Customer search uses `destination`, `departure` and `travellers` (1–10 adults) in `/packages`; legacy package cards remain unchanged. Deal cards require a valid quote for the date and group; without a date they use an available departure. Child ages and room allocation are chosen on the details page. The unified admin Bookings list includes fictional package bookings with demo fulfilment actions; the two apps do not share deal or booking data.

Selection URL parameters are `departure` (YYYY-MM-DD), `adults`, `childAges`, `rooms`, and `alloc`; never include prices, names or contact details. Adults are 1–10, children 0–6, ages 0–120, rooms 1–10 and only offered room types. The departure must be today or later, scheduled, open, have seats, and be within the sales window and booking cutoff. `rooms` groups counts, e.g. `twin-1,single-1`; `alloc` gives each room's adults (`a`), place-occupying children (`c`) and, if present, non-occupying children (`i`), e.g. `a2i1,a1c1`. Entries follow the encoded room order; `childAges` is in room order and is matched by occupancy category. A link omitting `i` places non-occupying children in the first room. Invalid or missing allocation is replaced by a suggested valid one when possible, with a visible message; if none fits, the customer must adjust the selection. Other invalid values fall back with a notice. The page strips unrelated parameters and reprices after refresh, Back and new-tab navigation.

The customer-facing quote messages (`{...}` denotes a substituted value) are:

| Code | Message |
| --- | --- |
| `invalid_input` | “Choose valid dates, rooms and traveller ages.”; age input also uses “Enter a valid age from 0 to 120 for each child.” |
| `offer_unavailable` | “This offer is not currently available.” |
| `sales_window` | “This offer is not available to book on this date.” |
| `departure_dates` | “This tour does not depart on the selected date.” |
| `departure_weekdays` | “This tour departs only on {weekdays}.” |
| `closed` | “This departure is not available.” |
| `no_seats` | “Not enough seats on {date}.” |
| `group_size` | “The maximum group size is {limit} travellers.” |
| `booking_cutoff` | “Booking closed for this departure.” |
| `room_unavailable` | “This room type is not offered.” |
| `room_mix` | “Every room must include at least one adult.”; “Choose rooms with places for everyone in your group.”; “Every {sharing} room needs {number} people. Choose a different room mix.” (or “one person”); “Assign all travellers to the selected rooms.” |
| `child_age` | “No child price is available for age {age}.” |
| `children_per_adult` | “A maximum of {limit} children per adult applies.” |
| `configuration` | “This offer is not available for your selection.” Detailed diagnostics must never be shown to customers. |

Additional selection messages are “Some selection details were invalid or missing and have been reset.”, “The room allocation was invalid or missing. A suitable allocation has been suggested.” and “These travellers do not fit the selected rooms. Change the room mix or allocation.” Unknown IDs show “This offer is unavailable.”

`/packages/deals/{id}/checkout` uses the same five selection parameters, requires a complete valid allocation, strips unrelated parameters and reconstructs its quote on load. Names, contact details and up to 500 characters of plain-text special requests stay out of the URL. Before an in-memory booking it re-reads local deal storage and rejects changed selections, unavailable departures or changed quote amounts. Confirmation is lost on reload and shows a simulated deposit; no payment is processed and no booking reaches admin.

The back end must reconstruct the selection without trusting the URL for price or contact data, obtain an authoritative server quote, recheck status, sales window, departure, cutoff, allocation, child bands, seats and all prices/deposit/balance atomically before booking, reject changed quotes, reserve inventory and use idempotency to prevent duplicate submissions. Decide how deposits and balances are actually collected, verified, reconciled, refunded and handled when overdue, including what happens if a departure does not reach its minimum. No current preview amount represents payment.
