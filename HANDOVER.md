# Airline deals: back-end handover

## 1. What this is

There are two React apps: the customer website (`aeropoint-express`) and the admin dashboard (`aeropoint-admin`). This handover covers airline deals and the flight-booking flow, not every demo feature in either app.

The admin can create, edit, duplicate, pause and activate deals, preview journeys and manage locally stored deal-booking ticketing details. The customer app can show its own sample deals mixed with sample normal flights, display deal segments and show a simulated “Pending ticketing” confirmation. These are separate demos: a deal created in the admin does not appear on the customer site, and a customer demo booking does not appear in the admin.

There is no shared back end for this flow: no shared deals or bookings, real inventory, seat holds, server price checks, verified payment, ticket issuance or refunds. The homepage flight-offers slider is static, not connected to admin featured deals. Some other parts of the apps have API clients; do not assume those are a working airline-deals back end.

## 2. What the back end must replace

Paths below are relative to the named app. Ordinary temporary UI state, such as an open panel, need not be stored on the server.

| App and file | Current demo source | Replacement |
| --- | --- | --- |
| Admin `src/services/airlineDealsService.ts` | `aeropoint-airline-deals-v1` in localStorage; falls back to `mockDeals`. The service also calculates departures and local seats sold. | Shared deal database and admin API; authoritative departure inventory and server calculations. |
| Admin `src/pages/Flights/AirlineDeals.tsx` | Deal list, search and pagination in memory; `aeropoint-deals-page-size` in localStorage. Form images are compressed and stored as data URLs within deals. | Server-filtered/paginated deal list, CRUD and protected image upload/storage. If the rows-per-page preference must follow a user across devices, store it in that user's server preferences; otherwise agree to keep it browser-local. |
| Admin `src/utils/bookingStorage.ts`, `src/types/booking.ts`, `src/pages/Bookings/DealBookings.tsx` | Managed bookings and ticketing changes in localStorage; e-ticket files as data URLs; ticketing activity and deadline display are local. | Shared booking, payment and ticketing records; protected documents; server-authenticated actor and durable audit log. |
| Admin `src/pages/Bookings/BookingCreate.tsx` | Creates local managed bookings and local booking customers; reads a local currency setting. | Booking/customer APIs and authoritative currency configuration. |
| Admin `src/data/mockBookings.ts`, `src/pages/Bookings/BookingList.tsx`, `BookingDetails.tsx`, `BookingEdit.tsx`, `InvoiceView.tsx` | Sample bookings, with some localStorage overrides. | Shared booking list/detail/update and invoice data. |
| Admin `src/data/airports.ts`, `src/data/airlines.ts`, `src/pages/Flights/AirportsList.tsx`, `AirlinesList.tsx` | Static and locally imported airport/airline options used by the deal editor. | Authoritative airport, time-zone and airline reference data available to server validation and search. |
| Admin `src/utils/accountAccess.ts` | Role and actor ID come from localStorage; the default role is `super_admin`. | Real server-verified login, user identity and role permissions; never trust these browser values. |
| Customer `src/data/airlineDeals.ts`, `src/utils/dealFlightAdapter.ts`, `src/pages/FlightSearchResults.tsx` | Local deal fixtures and client-side filtering/formatting; hardcoded normal flights, default route, date carousel and other display values. | Search API using the submitted criteria, joining eligible shared deals with actual supplier flight results; authoritative prices and availability. Keep any UI-only formatting at the display boundary. |
| Customer `src/components/home/TrendingPackages.tsx` | Static `flightOffers`, images and indicative prices, unrelated to admin featured flags. | Featured-deals API and hosted images, ordered by `displayOrder`. Keep unrelated package/hotel offers separate. |
| Customer `src/components/BookingWidget/AirportInput.tsx`, `FlightsForm.tsx`, `src/components/FlightDetailsModal.tsx`, `src/pages/FlightCheckout.tsx` | Airport choices are static; search and selected-flight details are passed in React Router state; checkout has demo price defaults, a fixed coupon discount and a simulated payment reference held in component memory. Traveler inputs are not submitted as a booking. | Use authoritative airport/city lookup, retrieve the selected deal and current quote, submit validated passengers/contact details, and use server-managed holds, payment and persistent booking status. Do not treat router state or the demo coupon as authority. |
| Customer `src/components/PaystackPayment.tsx` | Browser Paystack callback shows a reference pending verification; it does not create or verify a booking. | Server-created payment and verified provider notification/status; show the server's booking and payment state. |
| Customer `src/data/customerBookings.ts`, `src/pages/CustomerDashboard.tsx`, `BookingDetails.tsx`, `BalancePayment.tsx` | Static customer booking fixtures, selected using an email from sessionStorage. | Authenticated customer booking list/detail and payment status from the server, with an agreed secure guest-access flow. |
| Customer `src/pages/Auth.tsx`, `src/components/Navbar.tsx` | Demo sign-in identity kept in sessionStorage. | Real authentication and server-side authorization for customer records. |

Other unrelated admin and customer modules also use localStorage, sessionStorage and fixtures. They are outside this airline-deals handover and still need their own integration review.

## 3. Data model

The full proposed shared shapes are in [`airline-deals-contract.md`](../aeropoint-admin/docs/airline-deals-contract.md) in the admin repository; the companion [`airline-deals-mismatch-report.md`](../aeropoint-admin/docs/airline-deals-mismatch-report.md) describes the integration gaps. These links assume the two repositories are sibling folders.

- **Deal:** ID, title, description, status, currency, fares for adult/child/infant, image and alt text, baggage and fare conditions, sales dates and booking cut-off, featured/order, journeys made of ordered segments, and schedule defaults plus exceptions. Segment times are local to the airports; offsets are relative to each journey's departure date. Legacy top-level route, flight and stops fields are summaries; use the journeys as the detailed source. `internalNotes` is admin-only.
- **DealBooking:** proposed shared booking identity, customer/contact and passengers, selected dates and journey snapshots, amount/currency, separate booking/payment/ticketing states, airline reference, ticket numbers, e-ticket files, ticketing deadline and activity. The real admin `ManagedBooking` in `src/types/booking.ts` is less complete: most deal fields are optional, passengers are abbreviated, and it has a `details` map but no typed journey snapshots, departure dates, amount paid or updated timestamp. The customer demo does not create a `DealBooking`.
- **NormalizedFlightResult:** numeric card ID, airline/flight, local departure and arrival, airports, formatted duration, stops and price; optional baggage, layovers and cheapest marker. The customer `AdaptedDealResult` in `src/types/airlineDeal.ts` carries the string deal ID, selected dates, numeric adult price and fare/tax, segments and optional condition summaries separately. A live API needs stable IDs and numeric amounts in addition to the display string.

**Current code versus the documents:** The admin has typed ticketing fields and a local status-change log, contrary to older paragraphs in the mismatch report saying none are first-class fields. The customer fixtures still have legacy baggage text but no structured baggage, image alt text or fare conditions; the adapter only checks adult base fare and tax, not full activation completeness, and does not check the booking cut-off or live sold seats. Thus existing fixture “Active” labels are not proof that the current activation rules are met. The adapter's weekday calculation uses a one-based month in `Date.UTC`; its weekday matching can be wrong. Treat the contract as a proposed integration shape, not proof of implemented server validation. The contract requires a ticketing status on every booking; the examples below use `null` before confirmed payment, which needs agreement when finalizing the contract.

## 4. Endpoints

**Proposed interface only:** none of these airline-deal endpoints is implemented by these apps. Paths, response envelopes, IDs and timestamps below are examples for discussion, not existing API guarantees. Dates, availability and amounts are illustrative. A `deal` or `booking` object shown with selected fields is abbreviated; use the full contract above for the complete object. The examples add quote/hold/payment fields not yet defined in the contract.

All GET request examples are the method and URL shown; they have no body. Admin requests require an authenticated, authorized admin. Customer booking access needs authorization, including a secure guest option. Errors must be explicit, including unavailable seats, changed price, expired hold, invalid transitions and failed uploads; the final error schema is open.

### Customer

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

### Admin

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

## 6. Must-do security and reliability

- Confirm payment on the server using the payment provider's verified notification and/or server verification; the browser callback and demo button are never proof of payment. Validate amount, currency and payment reference against the booking, handle duplicate events idempotently and reconcile missed events.
- Recheck price and inventory on the server before payment and before booking; make holds and inventory updates atomic. Do not charge a changed price without an agreed customer confirmation.
- Protect admin endpoints with real login and role checks. Authorize customer and guest booking access; do not expose admin notes or other customers' information.
- Enforce image type and size limits on the server and store images in managed storage. The current browser rejects inputs over 2 MB and compresses accepted images to at most 1 MB; decide whether the server should preserve those exact limits. Store e-tickets privately with authorized access, not in browser data URLs; the demo accepts PDFs/images up to 2 MB per file.
- Keep a durable, server-authenticated audit log of ticketing actions, including actor, time, previous and new state and relevant changes, not just client-side state.
- Automatically initiate a refund when a paid booking is not ticketed by the agreed deadline. Record, retry and reconcile refund outcomes; notify the appropriate people. Deadline and refund terms are still open.
- Handle payment succeeding after a hold expires or ticketing fails: do not claim a ticket was issued; preserve the payment record, prevent overselling and initiate the agreed refund/recovery process. Make payment, booking, ticketing and refund updates resilient to retries and partial failure.

## 7. Open questions

### Business decisions (product owner)

- What is the ticketing deadline in hours, when does its clock start, and what exact refund rule applies if ticketing fails or is late? Is the refund full, including fees, and what happens if it fails?
- Who supplies and approves the customer-facing baggage, refund and change wording for each deal?
- What minimum connection time applies, and does it vary by airport, airline or airport change? The admin demo defaults to 60 minutes; this is not a confirmed business rule.
- What currency or currencies may deals and payments use? How should NGN prices, decimals, conversion and rounding be displayed? The demo defaults to NGN and Paystack uses NGN.
- How long do quotes and seat holds last? Are infant passengers counted as seats? Which time zone defines the sales-date boundaries, and what happens at an exact booking cut-off?
- Which ticketing status transitions and corrections are allowed, who may perform them, and what happens if a ticket is issued after the deadline or after refund starts?
- How should adult price overrides split between base fare and taxes, and should they change child or infant prices? Which price is used for a featured “from” price?
- How should city searches map to airports, and how should normal supplier results be merged, identified and ranked with deals? How are supplier failures shown?

### Technical decisions (back end developer)

- AirGateway: which airlines accept `contract_id`, `account_id` or `promo_code`? Does `AgencyPresets` show our deals? What do consumer and provider prices mean, including their currencies? How do we access and use the sandbox? What exact error is returned when a price changes?
- How will guests securely access bookings and documents? What is the e-ticket upload/download API, file policy and retention period?
- Can deals with bookings be deleted, or must they be archived? What are the final error formats, payment-provider verification flow and reconciliation rules?
- Should rows-per-page be shared across devices? Should the server retain the demo's 2 MB input and 1 MB compressed image limits? How should ambiguous/nonexistent local times at daylight-saving changes be handled?

## 8. Known issues

- The project status records unrelated lint issues in the sidebar and `HotelMarkupRules.tsx`, and six npm audit warnings. They were not fixed or independently rechecked in this documentation step.
- Customer search still has hardcoded display/search defaults and normal flight data; the deal adapter has the eligibility gaps and weekday issue listed above. The existing mismatch report contains conflicting older descriptions of the current ticketing and fare-condition fields.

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

## Planned next

Hotel Deals and Tour Package Deals are planned. They will follow the same pattern as Airline Deals, but with their own rules. This document will be extended when their contract file is written.
