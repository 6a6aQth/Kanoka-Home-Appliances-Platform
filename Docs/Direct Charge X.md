# How Best to Setup Paychangu Direct Charge

How to add Paychangu mobile money and bank transfer payments to any website or system, using your own screens, with Paychangu moving the money and your server staying in charge of what counts as paid. The code is written for Next.js, TypeScript and a Neon (Postgres) database, and the logic carries over to any stack. Every amount is in Malawi Kwacha.

This is a guide, not a rulebook. **Your system's needs come first.** Anything that depends on what your system does is an option you tick off in the next section, and the code reads those choices from one config file.

A note on words. The **payable** is whatever your system is collecting payment for: an order, an invoice, a registration, a subscription period, a service session, whatever your system calls it. In real projects it is one of your own tables, not a table called "payables". The code below uses the name `payables` as a placeholder. Rename it to your table.

## The one idea worth understanding before writing any code

Direct Charge takes the browser out of the payment. Your server starts a charge. The customer finishes it somewhere else: on their phone for mobile money, in their banking app for a bank transfer. Nothing about the outcome ever travels through the customer's browser, so there is no redirect to break and no page that can show a wrong status.

The price is that **the only way you ever learn the outcome is by asking Paychangu**. That gives the whole design its rules:

1. **Only a status check that says `success` means paid.** Not the "accepted" response from starting the charge, not a message on a screen, not a webhook body.
2. **Your waiting window ends the customer's wait, not your checking.** You cannot recall a PIN prompt or a bank account number once it has been issued. A customer can still approve after your window closes, so expired payments keep being checked, and a late success is handled by your late-payment option.
3. **A failed status check changes nothing.** A timeout, a 5xx or a 429 means you learned nothing, so you try again later.
4. **Customers never see Paychangu's messages.** Anything that comes from Paychangu is logged for you and replaced by a generic message for them.

## Choose your options

Tick what applies to the system you are building, then set the same choices in `lib/payments-config.ts` (shown below). The section named in brackets explains each one.

**1. Payment methods** (Before you initiate)
- [ ] Airtel Money
- [ ] TNM Mpamba
- [ ] Bank transfer

**2. Amount** (Amounts)
- [ ] **Fixed:** every payment is the same price. Set it once in the config. No amount column is needed anywhere.
- [ ] **Custom:** each payable has its own amount, worked out by your system. The payable needs an amount column (name it whatever suits: `total`, `price`, `amount`).

**3. Customer contact details** (Before you initiate)
- [ ] Email: optional / required
- [ ] First and last name: optional / required

Paychangu accepts both as optional. Make them required when your system needs them, for example to send receipts or to identify bank-transfer customers.

**4. Windows** (Payment flow). Mobile money 5 minutes, bank transfer 10 minutes. Change them in the config if your system needs different times.

**5. Late payments: a success that arrives after the payable was closed** (Late payments)
- [ ] **Refund** (default)
- [ ] Accept if free: confirm if the limited resource is still available, otherwise refund (needs a database guard, see Late payments)
- [ ] Accept always: confirm and notify the customer
- [ ] Review: a person decides

**6. Failed payments** (Late payments)
- [ ] **Final:** a failed payment is closed for good (default)
- [ ] Reopen: keep checking failed payments for a while, in case one later succeeds

**7. Held rule** (Held rule). Only for systems where a payable holds something limited.
- [ ] None: nothing limited is held
- [ ] Read-time rule: an overdue `pending` payable no longer counts as holding the resource
- [ ] Lazy release: the next person who claims the resource also marks the overdue payable `expired`

**8. Finding payments nobody is watching** (Finding unwatched payments)
- [ ] Level 0: customer polling plus a manual comparison with the Paychangu dashboard
- [ ] Level 1: plus sweeps on your own traffic and an admin "Sweep now" button
- [ ] Level 2: plus one scheduled run a day
- [ ] Level 3: plus a scheduled run every few minutes
- [ ] A daily comparison with the Paychangu dashboard (recommended with any level)

**9. Webhooks** (Webhooks)
- [ ] None
- [ ] Nudge plus polling fallback (recommended once webhooks work)
- [ ] Nudge only, with a slow safety-net sweep

**10. Alerts** (Alerts)
- [ ] None: look things up in the database
- [ ] Server logs
- [ ] Real notifications (a message to Slack, Discord or similar)

**11. Customer messages** (The screens)
- [ ] The payable reference on every payment screen (recommended)
- [ ] Bank wrong-amount message: "a different amount will be refunded automatically"

**12. Extras**
- [ ] Double-submit protection
- [ ] Resume the same payable
- [ ] Staff dashboard: look up payments, see a day's transactions, check Paychangu on demand
- [ ] Auto-cleaning of old records

### Illustrative starting points

These are only examples of how the options can be combined. Your system decides.

| | Limited-availability items | Open-ended amounts | Unlimited items at one price |
|---|---|---|---|
| Amount | Custom | Custom, with a minimum you set | Fixed |
| Late payments | Accept if free | Accept always | Accept always |
| Held rule | Lazy release | None | None |
| Failed payments | Final | Final | Final |
| Scheduling | Level 2 or 3 | Level 1 or 2 | Level 1 or 2 |

## How a payment moves

**Mobile money (Airtel Money or TNM Mpamba)**

1. The customer enters a phone number. Your system works out the network from the number and checks any network choice matches.
2. Your server saves a payment row, then asks Paychangu to send a PIN prompt. A "success" here means the request was accepted. The prompt reaches the phone in about 10 to 15 seconds.
3. The customer has **5 minutes**. Your server checks the status every few seconds while they wait.
4. Paychangu reports `success` (confirmed), `failed` (wrong PIN, no funds, declined), or keeps saying `pending`.
5. If the window passes, or the customer cancels, the payment is marked `expired` and the payable is released. Checking continues in the background.

**Bank transfer**

1. Your server saves a payment row, then asks Paychangu for a one-off bank account for this charge. There is no phone number and no operator step.
2. Your screen shows the bank, account name, account number and the exact amount.
3. The customer has **10 minutes**, a **Verify Payment** button that triggers a check, and a Cancel button.
4. The customer sends the money from their banking app. Paychangu reports `success` when it arrives. If the amount is wrong, Paychangu refunds it by itself and the charge simply keeps saying `pending`.
5. After the window, or on cancel, the payment is `expired` and checking continues in the background.

### Payable statuses

Use your own wording for `confirmed` (paid, completed, active), but keep the meanings.

| Status | Meaning |
|---|---|
| `pending` | Waiting for payment. Anything limited is held |
| `confirmed` | Verified paid. Deliver |
| `cancelled` | The customer cancelled |
| `expired` | The waiting window ended |
| `failed` | Paychangu said the payment failed, or starting it failed |
| `refund` | Money arrived for a payable that was closed and you are not honouring it. You owe a refund |
| `refunded` | You returned the money |
| `review` | A person must decide (an amount problem, or a late payment under the review option) |

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> confirmed: success, on time
    pending --> failed: status says failed
    pending --> cancelled: customer cancels
    pending --> expired: window ends
    pending --> review: amount problem
    pending --> refund: success after the window, refused
    cancelled --> confirmed: late success, accepted
    expired --> confirmed: success, accepted
    cancelled --> refund: late success, refused
    expired --> refund: late success, refused
    failed --> refund: only if failed payments are reopened
    refund --> refunded: money returned
    confirmed --> [*]
```

### Payment statuses

| Status | Meaning | Still checked? |
|---|---|---|
| `pending` | Customer is inside the window | Yes |
| `expired` | You stopped waiting (window ended, cancel, or you do not know whether the charge exists). Money may still arrive | **Yes** |
| `success` | Verified paid. The money is received | No |
| `failed` | **No money can arrive.** Paychangu said failed, or rejected the request before creating anything | No, unless you chose "reopen" |
| `review` | Verified success, but the amount does not match | No (manual) |

`expired` must never mean "stopped checking". `failed` must only mean "no money can arrive".

## Which Paychangu endpoints this guide uses

| Purpose | Endpoint | Used for |
|---|---|---|
| Operator list | `GET /mobile-money` | Mobile money only, cached |
| Start a charge | `POST /mobile-money/payments/initialize` | Mobile money |
| Start a charge | `POST /direct-charge/payments/initialize` | Bank transfer |
| Status check | `GET /mobile-money/payments/{chargeId}/verify` | Mobile money |
| Status check | `GET /direct-charge/transactions/{chargeId}/details` | Bank transfer. This is the only status endpoint bank transfers have |
| Key check | The verify endpoint, with a made-up ID | Telling a good key from a bad one |

Mobile money also has a details endpoint, but it returns the same data as verify, so this guide does not use it.

## Environment variables and the config file

```env
# required
PAYCHANGU_SECRET_KEY=
DATABASE_URL=

# optional, only if you use the feature
CRON_SECRET=               # protects the sweep route that a scheduler calls
PAYCHANGU_WEBHOOK_SECRET=  # only if you add webhooks
ALERT_WEBHOOK_URL=         # only for "real notifications": a Slack or Discord webhook URL (or a relay you build) that your server posts alert messages to
PAYMENTS_DEBUG=            # set to 1 on staging only: the start route then includes the real error reason in its JSON, visible in the browser's Network tab. Never in production
```

`PAYCHANGU_SECRET_KEY` is the only Paychangu secret. Use a test or live key to match the environment, and keep it server-side only. `DATABASE_URL` is your Neon connection string (use the pooled one on serverless hosts).

```typescript
// lib/payments-config.ts  (the one file you edit per system)
type Options = {
  methods: { airtel_money: boolean; tnm_mpamba: boolean; bank_transfer: boolean };
  amount: { mode: "fixed" | "custom"; fixed: number; column: string };
  contact: { email: "optional" | "required"; names: "optional" | "required" };
  windowMinutes: { mobile: number; bank: number };
  trackHours: number;
  lateSuccess: "refund" | "accept_if_free" | "accept_always" | "review";
  failedPayments: "final" | "reopen";
  failedReopenMinutes: number;
  webhooks: "none" | "nudge_with_polling" | "nudge_only";
  alerts: { console: boolean; notify: boolean };
  bankWrongAmountMessage: boolean;
};

export const OPTIONS: Options = {
  methods: { airtel_money: true, tnm_mpamba: true, bank_transfer: true },   // 1
  amount: { mode: "custom", fixed: 10000, column: "amount" },               // 2 (column: the payable's price column)
  contact: { email: "optional", names: "optional" },                        // 3
  windowMinutes: { mobile: 5, bank: 10 },                                   // 4
  trackHours: 24,                                                           // 48 if one scheduled run a day is your only scheduler
  lateSuccess: "refund",                                                    // 5
  failedPayments: "final",                                                  // 6
  failedReopenMinutes: 120,
  webhooks: "none",                                                         // 9
  alerts: { console: true, notify: false },                                 // 10
  bankWrongAmountMessage: true,                                             // 11
};

// What to charge. Fixed mode: the fixed price. Custom mode: the payable's own amount.
export function amountFor(payable: { amount: number | null }): number | null {
  const a = OPTIONS.amount.mode === "fixed" ? OPTIONS.amount.fixed : payable.amount;
  return a && a > 0 ? a : null;
}

export const holdMinutes = (bank: boolean) => (bank ? OPTIONS.windowMinutes.bank : OPTIONS.windowMinutes.mobile);

// How often a customer's page may make your server call Paychangu for one charge.
// null = never (webhook-only mode: the page just reads your database).
export function pageCheckGapMs(): number | null {
  if (OPTIONS.webhooks === "nudge_only") return null;
  return OPTIONS.webhooks === "nudge_with_polling" ? 15_000 : 5_000;
}
```

Paychangu limits how many requests you can make in a window (about 100, and its responses show how many you have left). Polling is the main thing that uses it: one waiting customer checked every 5 seconds is 12 calls a minute. That is why the server never calls Paychangu more often than `pageCheckGapMs()` for one charge, however many browsers are polling your own route.

## The database

Two tables. Your own payable table gets a few extra columns, and `payments` is the same on every system.

### Your payable table

```sql
CREATE TABLE payables (               -- rename to your own table
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference     text NOT NULL UNIQUE,                  -- what the customer sees: ABC15181
  status        text NOT NULL DEFAULT 'pending',       -- values above
  expiretime    timestamptz,                           -- end of the customer's wait
  paidtime      timestamptz,
  customer_name   text,
  customer_mobile text,
  customer_email  text,
  -- ...your own columns
  createdtime   timestamptz NOT NULL DEFAULT now()
);
```

- `id` (UUID) goes in links and foreign keys.
- **`reference` is created by your system, when the payable is created.** It is random and unique, with the unique index as the guard: if an insert collides, generate another and try again (a database sequence avoids collisions entirely). Paychangu never sees it. The customer sees it on every screen, so a screenshot of an error leads you straight to the record. Never use it as a secret, because a short reference can be guessed.
- Email and names: see option 3.

### Amounts

**The amount column exists only in custom mode.** In fixed mode, a column holding the same number on every row adds nothing, so do not create one.

**Fixed.** Set `amount.fixed` in the config. Create no amount column on either table.

**Custom.** Add an amount column to your payable (call it what suits your system) and a snapshot column on `payments`:

```sql
ALTER TABLE payables ADD COLUMN amount integer NOT NULL;  -- your name here; put it in OPTIONS.amount.column
ALTER TABLE payments ADD COLUMN amount integer NOT NULL;  -- what was sent to Paychangu, copied when the payment starts
```

- Your system works the amount out **on the server** (a computed total, a quoted price, an amount the payer chose) and stores it as an integer number of kwacha. Never take it from the browser.
- Round to whole kwacha when you create the payable. Paychangu receives an integer.
- Validate limits yourself: more than zero, and a minimum or maximum if your system needs one.

**Where amounts go in, and where they are checked.**

| Step | Fixed | Custom |
|---|---|---|
| Starting a charge | `amountFor` returns `amount.fixed`. It goes into the POST body as `amount: String(amount)` (and `currency: "MWK"` for bank transfers) | `amountFor` returns the payable's amount. The same value goes into the POST body, and is copied into `payments.amount` |
| A status check says `success` | Paychangu's amount is compared with `amount.fixed` | Paychangu's amount is compared with `payments.amount` (what you sent), and the payable's current amount is compared with it too |
| What sends a payment to `review` | The fixed price was changed while a payment started under the old price was still unresolved | The payable's amount changed after the payment started, or Paychangu returned something other than what you sent |

"Unresolved" means a payment still `pending` or `expired` inside the tracking window (or a reopened failed one) that later turns out to be a success. A payment that is already `success` is final and is never compared again. A payment that never succeeds is never compared at all. So a price change only affects payments that were already started and that succeed later.

**Changing a fixed price.** Because fixed mode compares with the *current* price, a payment started at the old price that succeeds after you raise it goes to `review`. Either change the price when no payment is open (wait out the tracking window), or use custom mode, whose snapshot always remembers what was sent.

**Freezing the amount when payment starts.** In custom mode the amount is copied into `payments.amount` when the payment starts. "Frozen" means that from then on, nothing may change what the customer is paying for while that payment is open (`pending`, or `expired` and still tracked). If the amount could change (the customer edits their order, an admin changes the price), the payable's amount and the amount Paychangu was asked for would drift apart. So block edits to the payable while a payment is open, or cancel the open payment first. `settle` checks anyway: if the payable's amount no longer matches the snapshot, the payment goes to `review` instead of being confirmed.

### `payments`

```sql
CREATE TABLE payments (
  id                text PRIMARY KEY,           -- the charge ID, e.g. airtel-7k3q92xd4m
  payable_id        uuid NOT NULL UNIQUE REFERENCES payables(id),
  payable_reference text NOT NULL,              -- copy, for search
  customer_name     text,                       -- copy
  method            text NOT NULL CHECK (method IN ('airtel_money','tnm_mpamba','bank_transfer')),
  mobile            text,                       -- your normalised copy (mobile money only)
  status            text NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','expired','success','failed','review')),
  ids               jsonb,                      -- {"ref": ..., "trace": ..., "receipt": ...}
  bank_details      jsonb,                      -- see below
  note              text,                       -- the last problem, in plain words
  lastverified      timestamptz,
  finalizedtime     timestamptz,                -- optional
  createdtime       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX payments_open_idx ON payments (status, createdtime)
  WHERE status IN ('pending','expired','failed');
```

### `bank_details`

For bank transfers it carries both sides of the transfer. Yours is saved when the charge starts. The payer's is filled in when the payment succeeds.

```json
{
  "ours":  { "bank": "<bank holding the temporary account>", "name": "<account name>", "number": "<temporary account number>" },
  "payer": { "bank": "<payer's bank>", "name": "<payer's account name>", "number": "<payer's account number>" }
}
```

The customer is only ever shown `ours`. `payer` is useful for refunds (bank refunds go back to the payer's account) and for matching statements. Treat it as personal data: restrict who can see it, keep it out of logs, and include it in your cleaning policy.

### Where each value comes from

| Column | Holds | Comes from |
|---|---|---|
| `id` | The charge ID | Generated by your server |
| `payable_id`, `payable_reference`, `customer_name` | Link and copies for search | Your payable |
| `method` | `airtel_money`, `tnm_mpamba` or `bank_transfer` | Your form: the bank choice, or the number's prefix |
| `mobile` | The normalised number | Your form, after your phone helper |
| `amount` (custom mode only) | What was sent | The payable's amount when the payment starts |
| `status` | `pending`, `expired`, `success`, `failed`, `review` | Your `settle` logic |
| `ids.ref`, `ids.trace` | Paychangu's own reference and trace IDs, which Paychangu support asks for | Paychangu's response when the charge starts |
| `ids.receipt` | The operator's transaction ID, or the bank's receipt number | The status check on success |
| `bank_details.ours` | The temporary account shown to the customer | Paychangu's response when the bank charge starts |
| `bank_details.payer` | Who paid | The status check on success |
| `note` | The last problem: a start error, a failed call, the failure log line, an amount problem | Written by your code |
| `lastverified` | The last time a status check succeeded | Your server's clock |
| `finalizedtime` | When the payment actually ended | Paychangu's `completed_at` on success, or its last log time on failure (UTC, as received) |
| `createdtime` | When your row was inserted, just before Paychangu was called | The database clock |

**Paychangu's own identifiers.** Your system never creates `ids.ref` or `ids.trace`. Paychangu generates them and you store what comes back. What they look like today: `ref` is a number about 11 digits long, `trace` is `trx_` followed by about 20 letters and digits. For mobile money there is also a transaction UUID, which is empty for bank transfers. These formats are not documented guarantees, so treat all of them as plain text and never parse them.

`lastverified` changes with every good check and stops at the end. `finalizedtime` is set once. They differ whenever you find out late: a payment that ended at 10:00:20 and was found by a sweep the next day has `finalizedtime` 10:00:20 and `lastverified` the next day. Nothing in the logic reads `finalizedtime`, so it is optional.

### Time zones

Paychangu's timestamps are UTC (the trailing `Z`). Your own times (`createdtime`, `expiretime`, `paidtime`, `lastverified`) are written by your database or server with `now()`. Only `finalizedtime` copies a Paychangu value, exactly as received.

| Column | Written by | Zone |
|---|---|---|
| `createdtime`, `expiretime`, `paidtime`, `lastverified` | Your database or server (`now()`) | An exact moment (`timestamptz`) |
| `finalizedtime` | Copied from Paychangu | UTC, stored as the exact moment |

Every one of these is `timestamptz`: the database stores the exact moment, and the zone only affects how it is displayed. So they compare correctly with each other, and `settle` can compare Paychangu's `completed_at` with your `expiretime`. **Do not shift values to Malawi time before storing**, because that would break those comparisons. Convert only when displaying, such as in the staff dashboard:

```typescript
new Date(row.createdtime).toLocaleString("en-GB", { timeZone: "Africa/Blantyre" }); // Malawi, GMT+2, no daylight saving
```

```sql
SELECT createdtime AT TIME ZONE 'Africa/Blantyre' FROM payments;
```

### What is not stored, and why

- **The fee, the operator name, the operator's UUID, Paychangu's transaction UUID, the currency, the full response (with its log lines), and the bank account's own expiry.** None of these are stored, because Paychangu returns all of them on every status check. They all appear when a staff member presses "View Paychangu record" in the dashboard, which shows the complete raw response. The exception is bank account details, which Paychangu stops returning once a transfer is paid, which is why `bank_details.ours` is saved when the charge starts. How long Paychangu keeps old transactions is not something to depend on.
- **The fee** can also be worked out from Paychangu's published rates. Do not recompute old payments with a new rate.

### Naming

Tables and columns are `snake_case`, with the time columns named `createdtime`, `expiretime`, `paidtime`, `lastverified` and `finalizedtime`. Money is an integer number of kwacha, never a float. Method values are `airtel_money`, `tnm_mpamba` and `bank_transfer`.

### Neon notes

- Use the pooled connection string on serverless hosts.
- Each query through Neon's HTTP driver is its own request, so anything that must happen together is written as one SQL statement (the examples use a CTE for this). That also makes the status updates safe when two requests settle the same payment at once.
- `gen_random_uuid()`, `jsonb`, partial indexes and `make_interval` all work as written. JSON values are passed as `JSON.stringify(...)` with a `::jsonb` cast.
- The code reads amount columns with `to_jsonb(row)->>'column'`, which returns nothing when a column does not exist. That lets one set of queries work in both fixed and custom mode.

## How a payment moves through the database

| Step | What happens | What is written, and from where |
|---|---|---|
| 0 | The customer reaches the payment step | Your payable already exists: `status = pending`, a `reference`, and an amount (custom mode) |
| 1 | The customer chooses bank, or enters a number | Nothing is saved. Your code works out `method`: `bank_transfer`, or from the number's prefix (09 is `airtel_money`, 08 is `tnm_mpamba`) |
| 2 | Your server inserts the payment **before** calling Paychangu | `id` generated. Copies from the payable. `method`, `mobile`. `amount` (custom mode). `status = pending`. `createdtime`. The payable gets a provisional `expiretime` |
| 3 | Paychangu is asked to start the charge | Nothing is stored while waiting |
| 4a | Paychangu accepts | `ids.ref`, `ids.trace`, and `bank_details.ours` for bank. The payable's `expiretime` is reset to now plus the window |
| 4b | Paychangu rejects (400, 403, 429) | Payment `failed`, `note` = the error. Payable `failed`. Generic message |
| 4c | Timeout or 5xx, and the charge cannot be confirmed | Payment **`expired`** (money may still arrive), `note` = the error. Payable `failed`. Generic message |
| 5 | The page polls your server | If the last good check is older than the allowed gap, your server asks Paychangu and sets `lastverified`. Still pending: nothing else changes |
| 6a | Paychangu says `success`, on time | `status = success`, `ids.receipt`, `finalizedtime`, `bank_details.payer`. The payable becomes `confirmed` with `paidtime` |
| 6b | Paychangu says `success`, after the window | The payment is `success`. The payable follows your late-payment option |
| 6c | Paychangu says `failed` | `status = failed`, `note` = its last log line, `finalizedtime`. Payable `failed` |
| 6d | An amount problem | `status = review`, `note` = "Expected X, got Y". Payable `review` |
| 7 | The customer cancels, or the window passes | Payment `expired`, payable `cancelled` or `expired`. Still checked afterwards |
| 8 | A sweep or webhook runs | Picks payments that are open and due, and runs steps 5 and 6 |
| 9 | You return a refund | Payable `refunded` |

## Charge IDs

Your server generates the charge ID, and saves the payment row **before** calling Paychangu. Every attempt gets a new one, and a reused ID is rejected.

```
airtel-7k3q92xd4m
tnm-4h8wn2tq6c
bank-9d2fm5xr8b
```

A prefix for the method plus 10 random characters, all lowercase, from an alphabet with no look-alike characters. The prefix makes a charge recognisable in Paychangu's dashboard and in support conversations. Your code still reads the `method` column to decide which endpoint to call, never the prefix. The primary key is the unique index; on the rare collision, generate another ID and retry.

There are three kinds of identifier, and only one is created by Paychangu:

| Identifier | Created by | Seen by |
|---|---|---|
| `reference` (on the payable) | Your system | The customer, on every screen |
| Charge ID (`payments.id`) | Your system | Sent to Paychangu, and used in every status check |
| `ids.ref`, `ids.trace` | Paychangu | Staff and Paychangu support |

## Before you initiate

Do all of this before calling Paychangu. Almost every error on starting a charge is avoidable, and those that are not should never reach the customer as Paychangu's wording.

**All methods**

- The method is enabled in the config.
- The secret key is set and healthy (key check below).
- The amount is a positive integer from `amountFor` (never from the browser).
- The payable exists, is `pending`, and has no payment yet.
- Contact details meet option 3 (email and names required, or optional).
- A double submit cannot create two payables (see the optional extras).
- The charge ID is generated and the payment row is saved first.

**Mobile money: the phone number**

Enforce the same rules on the form and again on the server, because the server must never trust the form:

- Local format is **10 digits**: `0` followed by 9 digits.
- **`09…` is Airtel Money, `08…` is TNM Mpamba.** Anything else is rejected. (Confirm the prefix ranges if a network adds new ones.)
- Spaces, dashes and the `+265` or `265` prefix are accepted and removed. The number is stored and sent in the 10-digit local form.
- The number's network must match any network the customer chose. Paychangu accepts a request where the number belongs to a different network, then the operator refuses it. Nothing tells you at the time, and the customer waits for a prompt that never comes.

On the form, a hint such as `<input type="tel" inputmode="numeric" pattern="0[89][0-9]{8}" maxlength="10" required>` stops most mistakes before they are sent.

**Bank transfer**

- Nothing about the phone. Decide how you will identify the customer (the reference on screen, plus name or email if you have them).

**Key check.** A bad secret key is the most embarrassing failure, because every payment on the system fails. Check it at deploy time and on an admin page: ask for the status of a charge that does not exist. A good key answers "not found" (404), a bad key answers "forbidden" (403).

## `lib/paychangu-direct.ts`

Everything that talks to Paychangu lives in one file, so nothing else needs to know its response shapes.

```typescript
// lib/paychangu-direct.ts
import { randomInt } from "crypto";

const BASE_URL = "https://api.paychangu.com";

export type Method = "airtel_money" | "tnm_mpamba" | "bank_transfer";
export const isBank = (m: Method) => m === "bank_transfer";

const CHARGE_PREFIX: Record<Method, string> = { airtel_money: "airtel", tnm_mpamba: "tnm", bank_transfer: "bank" };

// ---------- one fetch wrapper: timeout, never throws on HTTP errors ----------
type ApiResponse = { http: number; body: any }; // http 0 = network error or timeout

async function call(path: string, init: { method?: string; json?: unknown } = {}): Promise<ApiResponse> {
  const key = process.env.PAYCHANGU_SECRET_KEY;
  if (!key) throw new Error("PAYCHANGU_SECRET_KEY is not set");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(BASE_URL + path, {
      method: init.method ?? "GET",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: init.json ? JSON.stringify(init.json) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
    const body = await res.json().catch(() => null);
    return { http: res.status, body };
  } catch {
    return { http: 0, body: null };
  } finally {
    clearTimeout(timer);
  }
}

export type ErrorKind = "auth" | "rate_limited" | "server" | "network" | "not_found" | "rejected";

function errorKind(http: number): ErrorKind {
  if (http === 0) return "network";
  if (http === 401 || http === 403) return "auth";
  if (http === 404) return "not_found";
  if (http === 429) return "rate_limited";
  if (http >= 500) return "server";
  return "rejected"; // 400 and anything unexpected
}

// Paychangu's "message" is sometimes a string, sometimes an object keyed by field.
function flatten(message: unknown): string {
  return typeof message === "string" ? message : JSON.stringify(message ?? "");
}

// ---------- key check ----------
export async function checkSecretKey(): Promise<"ok" | "bad_key" | "unreachable"> {
  const r = await call("/mobile-money/payments/key-check-0000/verify");
  if (r.http === 404) return "ok"; // a good key says "no such charge"
  if (r.http === 401 || r.http === 403) return "bad_key";
  return "unreachable";
}

// ---------- operators (mobile money only) ----------
export interface Operator { name: string; ref_id: string; short_code: string }
let operatorCache: { at: number; list: Operator[] } | null = null;

export async function getOperatorRefId(shortCode: "airtel" | "tnm"): Promise<string | null> {
  if (!operatorCache || Date.now() - operatorCache.at > 6 * 3_600_000) {
    const r = await call("/mobile-money");
    if (r.http === 200 && Array.isArray(r.body?.data)) {
      operatorCache = { at: Date.now(), list: r.body.data };
    } // on failure keep serving the old list
  }
  return operatorCache?.list.find((o) => o.short_code === shortCode)?.ref_id ?? null;
}

// ---------- phone numbers ----------
// Accepts 0991234567, 991234567, +265991234567, 265991234567 (spaces and dashes allowed).
// Returns the 10-digit local form, or null if it is not an Airtel (09...) or TNM (08...) number.
export function parseMalawiNumber(input: string) {
  let d = input.replace(/[\s()-]/g, "");
  if (d.startsWith("+265")) d = d.slice(4);
  else if (d.startsWith("265") && d.length === 12) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  if (!/^[89]\d{8}$/.test(d)) return null;
  const network = d.startsWith("9") ? ("airtel" as const) : ("tnm" as const);
  const method: Method = network === "airtel" ? "airtel_money" : "tnm_mpamba";
  return { local: "0" + d, network, method };
}

// ---------- charge IDs ----------
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz"; // no 0 o 1 l i
export function newChargeId(method: Method): string {
  let s = "";
  for (let i = 0; i < 10; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${CHARGE_PREFIX[method]}-${s}`;
}

// ---------- starting a charge ----------
export type Account = { bank: string; name: string; number: string };

export type InitiateOutcome =
  | { outcome: "accepted"; refId: string | null; traceId: string | null; account?: Account } // account: bank transfer only
  // "unknown" = timeout or 5xx: the request may or may not have got through
  | { outcome: "rejected" | "auth" | "rate_limited" | "unknown"; message: string };

function initiateFailure(r: ApiResponse): InitiateOutcome {
  const kind = errorKind(r.http);
  const message = flatten(r.body?.message) || `HTTP ${r.http}`;
  if (kind === "auth") return { outcome: "auth", message };
  if (kind === "rate_limited") return { outcome: "rate_limited", message };
  if (kind === "network" || kind === "server") return { outcome: "unknown", message };
  return { outcome: "rejected", message };
}

interface Customer { email?: string; firstName?: string; lastName?: string }

export async function initiateMobileMoney(p: Customer & {
  chargeId: string; mobileLocal: string; operatorRefId: string; amount: number;
}): Promise<InitiateOutcome> {
  const r = await call("/mobile-money/payments/initialize", {
    method: "POST",
    json: {
      mobile: p.mobileLocal,
      mobile_money_operator_ref_id: p.operatorRefId,
      amount: String(p.amount), // YOUR amount goes in here, sent as a string
      charge_id: p.chargeId,
      email: p.email,
      first_name: p.firstName,
      last_name: p.lastName,
    },
  });
  const d = r.body?.data;
  if (r.http === 200 && d?.charge_id) {
    return { outcome: "accepted", refId: d.ref_id ?? null, traceId: d.trace_id ?? null };
  }
  return initiateFailure(r);
}

export async function initiateBankTransfer(p: Customer & {
  chargeId: string; amount: number; mobile?: string;
}): Promise<InitiateOutcome> {
  const r = await call("/direct-charge/payments/initialize", {
    method: "POST",
    json: {
      amount: String(p.amount), // YOUR amount goes in here, sent as a string
      currency: "MWK",
      payment_method: "mobile_bank_transfer",
      charge_id: p.chargeId,
      email: p.email,
      first_name: p.firstName,
      last_name: p.lastName,
      mobile: p.mobile,
    },
  });
  const t = r.body?.data?.transaction;          // bank responses nest the charge under "transaction"
  const a = r.body?.data?.payment_account_details;
  if (r.http === 200 && t && a?.account_number) {
    return {
      outcome: "accepted",
      refId: t.ref_id ?? null,
      traceId: t.trace_id ?? null,
      account: { bank: a.bank_name, name: a.account_name, number: a.account_number },
    };
  }
  return initiateFailure(r);
}

// ---------- checking a charge ----------
export type ChargeState = "success" | "failed" | "pending" | "unknown";

export type StatusResult =
  | {
      ok: true;
      state: ChargeState;
      amount: number | null;     // the amount Paychangu reports: compared with what you sent
      completedAt: string | null;
      lastLog: string | null;
      lastLogAt: string | null;
      receipt: string | null;    // the operator's transaction ID or the bank's receipt number
      payer: Account | null;     // bank transfer, on success: who paid
      raw: unknown;              // the whole response, for the staff dashboard
    }
  | { ok: false; http: number; kind: ErrorKind; message: string };

const FAILED = new Set(["failed", "declined", "timed_out", "cancelled", "expired", "insufficient_funds"]);

function classify(status: unknown): ChargeState {
  const v = String(status ?? "").toLowerCase();
  if (v === "success") return "success";
  if (v === "pending") return "pending";
  return FAILED.has(v) ? "failed" : "unknown"; // anything else is unknown, never assumed
}

export async function getChargeStatus(method: Method, chargeId: string): Promise<StatusResult> {
  const id = encodeURIComponent(chargeId);
  // Mobile money and bank transfer use different endpoints. Mixing them up returns errors.
  const r = await call(
    isBank(method)
      ? `/direct-charge/transactions/${id}/details`
      : `/mobile-money/payments/${id}/verify`,
  );
  const t = isBank(method) ? r.body?.data?.transaction : r.body?.data;

  // Read the HTTP status first. The "status" word at the top of an error body can say
  // "failed" or "pending" and means nothing about the payment.
  if (r.http !== 200 || !t) {
    return { ok: false, http: r.http, kind: errorKind(r.http), message: flatten(r.body?.message) };
  }

  const logs: Array<{ message: string; created_at: string }> = Array.isArray(t.logs) ? t.logs : [];
  const last = logs[logs.length - 1];
  const auth = t.authorization ?? {};
  return {
    ok: true,
    state: classify(t.status),                  // the payment's own status, never the top-level one
    amount: t.amount != null ? Number(t.amount) : null,
    completedAt: t.completed_at ?? null,        // empty on failures; use lastLogAt for those
    lastLog: last?.message ?? null,             // for staff, never for customers or code
    lastLogAt: last?.created_at ?? null,
    receipt: auth.mobile_money_trans_id ?? auth.payer_bank_receipt_number ?? null,
    payer: auth.payer_account_number
      ? { bank: auth.payer_bank, name: auth.payer_account_name, number: auth.payer_account_number }
      : null,
    raw: r.body,
  };
}
```

## `lib/payments-hooks.ts`

`settle` is the only place that knows a payment has been confirmed, but it does not send emails itself. It calls these hooks, and the business logic of your system lives in them (sending a receipt or ticket, updating stock, activating an account, emailing a late payer). A hook fires **once**, only for the call that actually changed the payment, so a duplicate webhook or two overlapping checks never send two emails.

```typescript
// lib/payments-hooks.ts  (written per system)
export const hooks = {
  // The payable is now confirmed. late = true if it was confirmed after the customer's window.
  async onConfirmed(payableId: string, info: { late: boolean }) {
    // send the receipt, release the goods, activate the account, ...
    // if (info.late) email the customer that their late payment was accepted
  },
  // Money arrived for a payable you are not honouring. A refund is due.
  async onRefundDue(payableId: string) {
    // optional: email the customer that a refund is on its way
  },
  // A person must decide.
  async onReview(payableId: string) {},
};
```

## `lib/payments.ts`

This is the payment logic: starting, settling, cancelling and the background sweep. Replace `payables` with your own table, and make sure `OPTIONS.amount.column` names its price column (custom mode). Every choice from the options section is read from `OPTIONS`.

```typescript
// lib/payments.ts
import { neon } from "@neondatabase/serverless";
import { OPTIONS, amountFor, holdMinutes, pageCheckGapMs } from "./payments-config";
import { hooks } from "./payments-hooks";
import {
  Account, InitiateOutcome, Method, getChargeStatus, getOperatorRefId, initiateBankTransfer,
  initiateMobileMoney, isBank, newChargeId, parseMalawiNumber,
} from "./paychangu-direct";

const sql = neon(process.env.DATABASE_URL!);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ======================= ALERTS (option 10) =======================
// none: set both flags to false and use the database queries. console: server logs.
// notify: a message to ALERT_WEBHOOK_URL (a Slack or Discord webhook, or a relay you own).

const lastAlert = new Map<string, number>();

export async function alertOps(kind: string, message: string) {
  if (OPTIONS.alerts.console) console.error(`[payments:${kind}]`, message);
  if (!OPTIONS.alerts.notify || !process.env.ALERT_WEBHOOK_URL) return;
  const now = Date.now();
  if ((lastAlert.get(kind) ?? 0) > now - 3_600_000) return; // at most one per kind per hour, per server instance
  lastAlert.set(kind, now);
  await fetch(process.env.ALERT_WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: `[payments:${kind}] ${message}` }),
  }).catch(() => {});
}

export const GENERIC_START_ERROR = "We couldn't start your payment. Please try again in a moment.";

// ======================= START =======================

export interface StartInput {
  payableId: string;
  channel: "mobile" | "bank";
  mobile?: string;                  // mobile money only
  network?: "airtel" | "tnm";       // optional: if your form asks, it must match the number
  email?: string; firstName?: string; lastName?: string;
}

export type StartResult =
  | { ok: true; chargeId: string; reference: string; method: Method; expiresAt: string; account?: Account }
  | { ok: false; message: string; reference?: string; debug?: string }; // message is safe to show

// "debug" carries the real reason, and only exists when PAYMENTS_DEBUG=1 (staging only).
function fail(message: string, reference?: string, debug?: string): StartResult {
  return { ok: false, message, reference, ...(process.env.PAYMENTS_DEBUG === "1" && debug ? { debug } : {}) };
}

export async function startPayment(input: StartInput): Promise<StartResult> {
  // The amount column may not exist (fixed mode), so it is read with to_jsonb, which returns null if absent.
  const [payable] = await sql`
    SELECT b.id, b.reference, b.status, b.customer_name,
           round((to_jsonb(b)->>${OPTIONS.amount.column})::numeric)::integer AS amount
      FROM payables b WHERE b.id = ${input.payableId}`;
  if (!payable || payable.status !== "pending") return fail("This order is no longer open.");
  const reference: string = payable.reference;

  const amount = amountFor(payable);
  if (amount == null) {
    await alertOps("config", "No amount: set the payable's amount (custom mode) or amount.fixed (fixed mode)");
    return fail(GENERIC_START_ERROR, reference, "no amount");
  }

  // ---- 1. Pre-flight. These messages are yours, so they can be specific. ----
  if (OPTIONS.contact.email === "required" && !input.email) return fail("Enter your email address.", reference);
  if (OPTIONS.contact.names === "required" && !(input.firstName && input.lastName)) {
    return fail("Enter your first and last name.", reference);
  }

  let method: Method = "bank_transfer";
  let local: string | null = null;
  let operatorRefId: string | null = null;
  if (input.channel === "mobile") {
    const phone = input.mobile ? parseMalawiNumber(input.mobile) : null;
    if (!phone) return fail("Enter a valid Airtel (09...) or TNM (08...) number with 10 digits.", reference);
    if (input.network && input.network !== phone.network) {
      return fail(`That number does not look like a ${input.network === "airtel" ? "Airtel" : "TNM"} number.`, reference);
    }
    method = phone.method;
    local = phone.local;
    operatorRefId = await getOperatorRefId(phone.network);
    if (!operatorRefId) {
      await alertOps("operators", "Mobile money operator list unavailable");
      return fail(GENERIC_START_ERROR, reference, "operator list unavailable");
    }
  }
  if (!OPTIONS.methods[method]) return fail("That payment method is not available.", reference);

  // ---- 2. Save the payment BEFORE calling Paychangu ----
  const holdSeconds = holdMinutes(isBank(method)) * 60;
  let chargeId = "";
  for (let attempt = 0; attempt < 3 && !chargeId; attempt++) {
    const id = newChargeId(method);
    const rows = OPTIONS.amount.mode === "custom"
      ? await sql`
          INSERT INTO payments (id, payable_id, payable_reference, customer_name, method, mobile, amount)
          VALUES (${id}, ${payable.id}, ${reference}, ${payable.customer_name}, ${method}, ${local}, ${amount})
          ON CONFLICT DO NOTHING RETURNING id`
      : await sql`
          INSERT INTO payments (id, payable_id, payable_reference, customer_name, method, mobile)
          VALUES (${id}, ${payable.id}, ${reference}, ${payable.customer_name}, ${method}, ${local})
          ON CONFLICT DO NOTHING RETURNING id`;
    if (rows.length) { chargeId = id; break; }
    const [existing] = await sql`SELECT id FROM payments WHERE payable_id = ${payable.id}`;
    if (existing) return fail("A payment is already in progress for this order.", reference);
    // otherwise the random ID collided: loop and generate another
  }
  if (!chargeId) return fail(GENERIC_START_ERROR, reference, "could not create a charge ID");

  // Provisional deadline, reset when Paychangu accepts the charge
  await sql`UPDATE payables SET expiretime = now() + make_interval(secs => ${holdSeconds + 30}) WHERE id = ${payable.id}`;

  // ---- 3. Start the charge: `amount` is injected into the POST body here ----
  const customer = { email: input.email, firstName: input.firstName, lastName: input.lastName };
  const initiate = (): Promise<InitiateOutcome> =>
    isBank(method)
      ? initiateBankTransfer({ chargeId, amount, mobile: input.mobile, ...customer })
      : initiateMobileMoney({ chargeId, mobileLocal: local!, operatorRefId: operatorRefId!, amount, ...customer });

  let res = await initiate();
  if (res.outcome === "rate_limited") { await sleep(3000); res = await initiate(); } // retry once

  // A timeout or 5xx does not prove nothing was sent. Mobile money: ask whether the charge exists.
  let neverCreated = false;
  if (res.outcome === "unknown" && !isBank(method)) {
    for (let i = 0; i < 2; i++) {
      await sleep(4000);
      const s = await getChargeStatus(method, chargeId);
      if (s.ok) { res = { outcome: "accepted", refId: null, traceId: null }; break; }
      if (s.kind === "not_found") { neverCreated = true; break; }
    }
  }
  // (Bank: if the response was lost, the account number was lost with it, so the customer cannot pay.)

  // ---- 4. Apply the result ----
  if (res.outcome === "accepted") {
    const ids = JSON.stringify({ ref: res.refId, trace: res.traceId });
    const bank = res.account ? JSON.stringify({ ours: res.account }) : null;
    await sql`UPDATE payments SET ids = ${ids}::jsonb, bank_details = ${bank}::jsonb WHERE id = ${chargeId}`;
    // the customer's clock starts now
    await sql`UPDATE payables SET expiretime = now() + make_interval(secs => ${holdSeconds}) WHERE id = ${payable.id}`;
    const [b] = await sql`SELECT expiretime FROM payables WHERE id = ${payable.id}`;
    return { ok: true, chargeId, reference, method, expiresAt: new Date(b.expiretime).toISOString(), account: res.account };
  }

  // Definitely nothing created (400, 403, 429, or confirmed missing): no money can arrive -> failed.
  // Unknown (a timeout or 5xx we could not resolve): money might still arrive -> expired, so it keeps being checked.
  const paymentStatus = res.outcome === "unknown" && !neverCreated ? "expired" : "failed";
  await sql`
    WITH hit AS (UPDATE payments SET status = ${paymentStatus}, note = ${res.message} WHERE id = ${chargeId} RETURNING payable_id)
    UPDATE payables SET status = 'failed' FROM hit WHERE payables.id = hit.payable_id AND payables.status = 'pending'`;
  await alertOps(res.outcome, `Could not start ${chargeId} (${res.outcome}): ${res.message}`);
  return fail(GENERIC_START_ERROR, reference, res.message);
}

// ======================= SETTLE =======================
// settle() does two things: it ASKS Paychangu (the status check), then it decides and writes.
// It is the only place that decides a payment is paid, failed or mismatched. The customer's polling,
// the background sweep, a staff "Refresh" and any webhook all call it. A webhook body is never used
// to update anything; it only says "check charge X again".

export async function settle(paymentId: string, opts: { reopenFailed?: boolean } = {}): Promise<void> {
  const [p] = await sql`
    SELECT p.id, p.method, p.status AS pay_status,
           round((to_jsonb(p)->>'amount')::numeric)::integer AS payment_amount,
           b.status AS payable_status, b.expiretime,
           round((to_jsonb(b)->>${OPTIONS.amount.column})::numeric)::integer AS payable_amount
      FROM payments p JOIN payables b ON b.id = p.payable_id
     WHERE p.id = ${paymentId}`;
  if (!p) return;
  const open = p.pay_status === "pending" || p.pay_status === "expired";
  const reopened = p.pay_status === "failed" && (opts.reopenFailed || OPTIONS.failedPayments === "reopen");
  if (!open && !reopened) return; // final

  const s = await getChargeStatus(p.method, p.id);

  // A failed check changes nothing about the payment or the payable. It only leaves a note.
  if (!s.ok) {
    if (open) await sql`UPDATE payments SET note = ${`HTTP ${s.http}: ${s.message || s.kind}`} WHERE id = ${p.id}`;
    if (s.kind === "auth") await alertOps("key", "Paychangu rejected the secret key. Every payment looks unpaid until this is fixed.");
    return;
  }
  if (open) await sql`UPDATE payments SET lastverified = now(), note = NULL WHERE id = ${p.id}`;
  else await sql`UPDATE payments SET lastverified = now() WHERE id = ${p.id}`;

  if (s.state === "unknown") {
    await alertOps("status", `Unrecognised status for ${p.id}: ${JSON.stringify(s.raw)}`);
    return; // treated as pending
  }

  if (s.state === "pending") {
    // A successful check that says "pending" is what lets the payable be marked expired.
    if (p.pay_status === "pending") {
      if (p.payable_status === "pending" && new Date(p.expiretime) <= new Date()) await expire(p.id);
      else if (p.payable_status !== "pending") {
        await sql`UPDATE payments SET status = 'expired' WHERE id = ${p.id} AND status = 'pending'`; // payable already released
      }
    }
    return;
  }

  if (s.state === "failed") {
    if (!open) return; // a reopened failed payment that is still failed: nothing to do
    await sql`
      WITH hit AS (
        UPDATE payments SET status = 'failed', note = ${s.lastLog}, finalizedtime = ${s.lastLogAt}
         WHERE id = ${p.id} AND status IN ('pending','expired') RETURNING payable_id)
      UPDATE payables SET status = 'failed' FROM hit WHERE payables.id = hit.payable_id AND payables.status = 'pending'`;
    return;
  }

  // ---- success: first the amount checks ----
  const expected: number | null = p.payment_amount ?? amountFor({ amount: p.payable_amount });
  const payableChanged = OPTIONS.amount.mode === "custom" && p.payable_amount != null && p.payable_amount !== p.payment_amount;
  if (expected == null || s.amount !== expected || payableChanged) {
    const detail = payableChanged
      ? `Payable amount ${p.payable_amount} no longer matches the amount sent ${p.payment_amount}`
      : `Expected ${expected}, got ${s.amount}`;
    await sql`
      WITH hit AS (
        UPDATE payments SET status = 'review', note = ${detail}, finalizedtime = ${s.completedAt}
         WHERE id = ${p.id} AND status IN ('pending','expired','failed') RETURNING payable_id)
      UPDATE payables SET status = 'review' FROM hit WHERE payables.id = hit.payable_id`;
    await alertOps("amount", `Amount problem on ${p.id}: ${detail}`);
    return;
  }

  // ---- success: on time or late? ----
  // "On time" means the payment COMPLETED inside the customer's window (plus 30 seconds), and the payable is
  // still pending or expired. The label does not matter: a payable that was marked expired only because nobody
  // checked in time still counts as on time. Anything else (cancelled, failed, completed after the window)
  // is a late payment, and your option decides.
  const payer = s.payer ? JSON.stringify(s.payer) : null;
  const apply = (lateTarget: "confirmed" | "refund" | "review", force: "refund" | null = null) => sql`
    WITH won AS (
      UPDATE payments SET status = 'success', finalizedtime = ${s.completedAt},
             ids = COALESCE(ids, '{}'::jsonb) || jsonb_build_object('receipt', ${s.receipt}::text),
             bank_details = CASE WHEN ${payer}::jsonb IS NULL THEN bank_details
                                 ELSE COALESCE(bank_details, '{}'::jsonb) || jsonb_build_object('payer', ${payer}::jsonb) END
       WHERE id = ${p.id} AND status IN ('pending','expired','failed') RETURNING payable_id),
    decided AS (
      SELECT b.id,
             CASE WHEN ${force}::text IS NOT NULL THEN ${force}::text
                  WHEN b.status IN ('pending','expired')
                   AND COALESCE(${s.completedAt}::timestamptz, now()) <= b.expiretime + interval '30 seconds'
                  THEN 'confirmed'
                  ELSE ${lateTarget}::text END AS new_status
        FROM payables b JOIN won ON b.id = won.payable_id
         FOR UPDATE OF b)
    UPDATE payables b
       SET status   = decided.new_status,
           paidtime = CASE WHEN decided.new_status = 'confirmed' THEN now() ELSE b.paidtime END
      FROM decided WHERE b.id = decided.id
    RETURNING b.id, b.status`;

  const lateTarget = OPTIONS.lateSuccess === "review" ? "review"
                   : OPTIONS.lateSuccess === "refund" ? "refund"
                   : "confirmed"; // accept_if_free and accept_always
  let done;
  try {
    done = await apply(lateTarget);
  } catch (e: any) {
    // Your database refused to confirm (for example a unique index: one confirmed payable per resource).
    // The whole statement is rolled back, so record the payment as success and refund instead.
    if (String(e?.code) !== "23505") throw e;
    done = await apply(lateTarget, "refund");
  }

  const row = done[0];
  if (!row) return; // another caller already settled this payment: nothing more to do, and no second email

  const doneAt = s.completedAt ? new Date(s.completedAt).getTime() : Date.now();
  const onTime = ["pending", "expired"].includes(p.payable_status) && doneAt <= new Date(p.expiretime).getTime() + 30_000;

  if (row.status === "confirmed") await hooks.onConfirmed(row.id, { late: !onTime });
  else if (row.status === "refund") {
    await alertOps("refund", `Payment ${p.id} arrived after the session ended. A refund is due.`);
    await hooks.onRefundDue(row.id);
  } else if (row.status === "review") {
    await alertOps("review", `Payment ${p.id} needs a decision.`);
    await hooks.onReview(row.id);
  }
}

async function expire(paymentId: string) {
  await sql`
    WITH hit AS (UPDATE payments SET status = 'expired' WHERE id = ${paymentId} AND status = 'pending' RETURNING payable_id)
    UPDATE payables SET status = 'expired' FROM hit WHERE payables.id = hit.payable_id AND payables.status = 'pending'`;
}

// ======================= CANCEL =======================
// Cancel cannot recall a PIN prompt or a bank account number. It closes your side only.
// Works the same for mobile money and bank transfer.

export async function cancelPayment(payableId: string): Promise<"cancelled" | "already_paid" | "not_open"> {
  const [p] = await sql`SELECT id FROM payments WHERE payable_id = ${payableId} AND status = 'pending'`;
  if (!p) return "not_open";

  await settle(p.id); // one last check: the customer may have paid a moment ago

  const rows = await sql`
    WITH hit AS (UPDATE payments SET status = 'expired' WHERE payable_id = ${payableId} AND status = 'pending' RETURNING payable_id)
    UPDATE payables SET status = 'cancelled' FROM hit WHERE payables.id = hit.payable_id AND payables.status = 'pending'
    RETURNING payables.id`;
  if (rows.length) return "cancelled";

  const [b] = await sql`SELECT status FROM payables WHERE id = ${payableId}`;
  return b?.status === "confirmed" ? "already_paid" : "not_open";
}

// ======================= WHAT THE SCREEN NEEDS =======================

export async function getPaymentView(payableId: string) {
  const load = async () => (await sql`
    SELECT p.id, p.method, p.status AS payment_status, p.lastverified, p.bank_details,
           b.status AS payable_status, b.expiretime, b.reference
      FROM payments p JOIN payables b ON b.id = p.payable_id WHERE p.payable_id = ${payableId}`)[0];

  let v = await load();
  if (!v) return null;

  // Never ask Paychangu about one charge more often than the allowed gap, however many browsers poll.
  // In webhook-only mode the gap is null: the page only reads your database.
  const gap = pageCheckGapMs();
  const stale = gap !== null && (!v.lastverified || Date.now() - new Date(v.lastverified).getTime() > gap);
  if (stale && ["pending", "expired"].includes(v.payment_status)) {
    await settle(v.id);
    v = await load();
  }
  return {
    status: v.payable_status as string,
    method: v.method as Method,
    reference: v.reference as string,          // show it on every screen
    expiresAt: v.expiretime,
    message: customerMessage(v.payable_status, v.method),
    account: isBank(v.method) && v.payable_status === "pending" ? (v.bank_details?.ours as Account | undefined) : undefined,
  };
}

export function customerMessage(status: string, method: Method): string | null {
  switch (status) {
    case "failed":
      return isBank(method)
        ? "The transfer wasn't completed. Please try again."
        : "The payment wasn't completed. Check your PIN and balance, then try again.";
    case "expired":
      return isBank(method) && OPTIONS.bankWrongAmountMessage
        ? "This payment session has ended. If you sent a different amount, it will be refunded automatically."
        : "This payment session has ended. Please start again.";
    case "cancelled": return "Payment cancelled.";
    case "review":    return "We received your payment and need to check it. Please contact us and quote your reference.";
    case "refund":    return "We received your payment after the session ended and will refund it. Please quote your reference.";
    default:          return null; // pending and confirmed have their own screens
  }
}

// ======================= BACKGROUND SWEEP =======================
// Checks payments nobody is watching: closed tabs, expired windows, ignored prompts.
// Optional: see "Finding unwatched payments".

export async function reconcile(limit = 10): Promise<number> {
  const reopenMinutes = OPTIONS.failedPayments === "reopen" ? OPTIONS.failedReopenMinutes : 0;
  const due = await sql`
    SELECT id FROM payments
     WHERE ( (status IN ('pending','expired') AND createdtime > now() - make_interval(hours => ${OPTIONS.trackHours}))
          OR (status = 'failed' AND createdtime > now() - make_interval(mins => ${reopenMinutes})) )
       AND (lastverified IS NULL OR lastverified < now() -
            CASE WHEN createdtime > now() - interval '35 minutes' THEN interval '60 seconds'
                 ELSE interval '15 minutes' END)
     ORDER BY lastverified NULLS FIRST
     LIMIT ${limit}`;
  for (let i = 0; i < due.length; i += 5) {
    await Promise.all(due.slice(i, i + 5).map((row) => settle(row.id))); // small batches, inside the rate limit
  }
  return due.length;
}
```

## The routes

These are the server routes (files) your pages and your scheduler call. In Next.js App Router each is a `route.ts` file under `app/api/...`. The first three are required. The rest are optional.

```typescript
// app/api/pay/start/route.ts   (required)
import { NextResponse } from "next/server";
import { startPayment } from "@/lib/payments";

export async function POST(req: Request) {
  const body = await req.json();
  const result = await startPayment(body); // payableId, channel, mobile, network, email, names
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
```

```typescript
// app/api/pay/status/route.ts   (required: the waiting screen polls this)
import { NextResponse } from "next/server";
import { getPaymentView } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const payableId = new URL(req.url).searchParams.get("payable");
  const view = payableId ? await getPaymentView(payableId) : null;
  return view ? NextResponse.json(view) : NextResponse.json({ error: "not found" }, { status: 404 });
}
```

```typescript
// app/api/pay/cancel/route.ts   (required)
import { NextResponse } from "next/server";
import { cancelPayment } from "@/lib/payments";

export async function POST(req: Request) {
  const { payableId } = await req.json();
  return NextResponse.json({ result: await cancelPayment(payableId) }); // "cancelled" | "already_paid" | "not_open"
}
```

The payable's UUID is what keeps these routes private: it is only in the customer's own payment page URL. Never expose the short `reference` as the key.

If the start request fails in a way your server did not answer with JSON (a platform timeout, a crashed route), the page must not say "failed". A charge may already exist. Ask the status route about that payable instead.

The optional routes are the scheduled sweep (`app/api/cron/reconcile`), the webhook (`app/api/webhooks/paychangu`) and the staff dashboard routes. Each appears in its own section below.

## Handling errors

The rule for every status check: **a failed check changes nothing.** The rule for starting a charge: **the customer sees one generic message, you see the real reason.**

| Situation | What it means | Customer sees | The system does |
|---|---|---|---|
| 403 on any call | Your secret key is wrong. Not the customer's fault | Starting: the generic message. Waiting: nothing changes | Alert, do not retry. Until fixed every payment looks unpaid, and checking resumes on its own once it is fixed |
| 400 when starting | The request was rejected: a reused charge ID, an invalid number that got past your checks | The generic message | Payment `failed`, the message in `note`, alert, payable released |
| Timeout or 5xx when starting | Paychangu or the network had trouble. Unknown whether the prompt went out | "Starting your payment…" | Mobile money: check the status twice, 4 seconds apart. Found: carry on. Confirmed missing: `failed`. Still unknown: payment **`expired`**, so it keeps being checked. Bank: the account number is lost with the response, so generic message, payment `expired` |
| 429 when starting | You are sending too fast | A short wait | Wait a few seconds and retry once, then the generic message |
| 5xx, 429 or timeout on a status check | Learned nothing | Nothing changes on screen | Nothing changes in the database (only a note). Retry on the next cycle |
| 404 on a status check | No such charge | Nothing | If starting never succeeded: never created. Otherwise something is wrong (often the wrong endpoint for the method). Alert |
| Unrecognised status word | Something new from Paychangu | Nothing changes | Treated as pending. Logged and alerted |

**What "a failed check changes nothing" means.** If the call to Paychangu itself fails, `settle` ends without moving the payment or the payable. They stay exactly as they were: a `pending` payment stays `pending`, an `expired` one stays `expired`, and a payable whose window has passed stays labelled `pending` until a check succeeds. It does not become `failed` or `expired` just because you could not ask. This is safe because the money side never depends on the label: a payment is judged on time or late by when it **completed**, not by what the payable was called (see Late payments). If you use the held rule, an overdue `pending` payable is already treated as released.

**Starting a charge is a different case.** There the payment is saved first. If the start request times out and you cannot find out whether the charge exists, the payment is set to **`expired`** (not `failed`), because money might still arrive and `failed` payments are not checked again. The payable is set to `failed` because the customer was told the payment did not start.

Whether the customer has already entered their PIN changes nothing about how you handle these. If a status check fails after a customer has paid, confirmation is only delayed.

Where a 5xx comes from, on any host: Paychangu's servers (500, 502, 503, 504), the network between you (no HTTP code at all, treated as "no response"), or **your own server**: a platform timeout, an uncaught error, or the database being unreachable. That last one goes to the browser and Paychangu never sees it. A top-level `status` word on an error body (a 404 says `failed`, a mismatched endpoint says `pending`) means nothing about the payment. Read the HTTP status first.

### Alerts (option 10)

An alert is a message to you, or a note you can look up, when something needs a human. It can only fire when your code actually runs and sees the condition. Pick any of:

- **None.** The database already holds the facts:

  ```sql
  SELECT id, status, note, createdtime FROM payments WHERE status IN ('failed','expired','review') ORDER BY createdtime DESC;
  SELECT reference, status FROM payables WHERE status IN ('refund','review');
  ```

- **Server logs.** `console.error` runs on the server, so it appears in your host's runtime logs (your hosting dashboard, or your terminal), **not** in the browser's F12 console. Some hosts keep logs only briefly, so test quickly when customers report the generic message.
- **Real notifications.** A message to a Slack or Discord webhook (or a small relay you build for email or Telegram) set in `ALERT_WEBHOOK_URL`, at most one per kind per hour. The two that matter most are a bad key and a refund due.

To see the real reason in the browser while testing, set `PAYMENTS_DEBUG=1` on staging only: the start route then includes a `debug` field in its JSON, visible in the Network tab of the browser's developer tools. Never turn it on in production.

## The screens

Paychangu never shows the customer anything, so every screen is yours. Build them with your usual checkout component. The screens below are the states it needs.

**Show the payable reference on every payment screen** (waiting, confirmed, failed, expired, cancelled, and the generic start error): a small "Reference: ABC15181". Customers screenshot errors, and the reference takes you straight to the record.

**Mobile money**

1. **Form:** phone number and, if you ask, the network. Specific, helpful validation messages here (these are yours).
2. **Waiting:** "Approve the payment on your phone", the amount, a countdown from the server's `expiresAt` (not a browser timer), and a Cancel button. Poll your status route about every 3 seconds. The server decides how often it really asks Paychangu.
3. **Confirmed:** the receipt or confirmation, from your own record.
4. **Failed:** "The payment wasn't completed. Check your PIN and balance, then try again."
5. **Expired or cancelled:** a fresh, blank form. Trying again starts a new payable.

**Bank transfer**

1. **Details:** bank name, account name, account number with a copy button, the **exact amount** (customers type it themselves), and a countdown for the window.
2. **Verify Payment:** a button that triggers a check and never confirms anything by itself. A pending result says "We haven't received your payment yet. This can take a few minutes. Try again shortly." Rate limit the button.
3. **Cancel:** closes your side only. The account number cannot be switched off, so money sent to it later is a late payment, handled by your late-payment option. Show "Payment cancelled" and a fresh form.
4. Also check automatically (poll your status route about every 5 seconds), and immediately when the tab becomes visible again.
5. Make the page re-openable from the payable's UUID, rebuilt from the saved `bank_details.ours`, and send the details by SMS or email if you have a contact.
6. **Wrong amount (option 11):** Paychangu refunds a transfer of the wrong amount by itself and the charge keeps saying `pending`, so nothing tells you. When the window ends, the screen can say: "If you sent a different amount, it will be refunded automatically."
7. The account stays valid for about an hour, longer than your window. A transfer after your window is a late payment. Say clearly on the page how long the customer has.

**Cancel (both methods).** The cancel route first runs one last status check. A customer who paid a moment ago is confirmed instead of cancelled, and the route answers `already_paid`: show the confirmed screen. Otherwise it answers `cancelled`, the payable is released, and the payment becomes `expired` and keeps being checked. `not_open` means the payment had already finished: show whatever the status route says.

**Messages.** Show Paychangu's wording nowhere. The logs Paychangu returns are for staff and are not consistent between identical failures, so they never drive code or customer text. Wrong PIN, insufficient funds and a declined payment all become the same failed message.

### Why windows exist

The windows are mostly your own limits, not Paychangu's:

1. **Release limited things in good time,** so they are not held for hours.
2. **Cap polling.** Without webhooks you cannot poll for hours per customer.
3. **A clear end for the customer,** who needs to know how long they have.
4. **The provider's limits:** the operator's own prompt lifetime, and the bank account's validity (about an hour).

With webhooks, reason 2 mostly disappears. If a payable holds nothing limited, your window can be long, or you can wait for Paychangu's own final answer.

## Late payments, failed payments and refunds

A payment is **on time** if it *completed* inside the customer's window (plus 30 seconds) and the payable is still `pending` or `expired`. It is **late** if it completed after the window, or if the payable was cancelled or failed. You cannot recall a prompt or an account number, so late payments will happen. Three commitments:

1. **Keep checking** every `pending` and `expired` payment until it is final or the tracking window has passed since `createdtime`.
2. **Never lose a success.** Record it on the payment whatever the payable looks like.
3. **On-time payments are always honoured. Late ones follow your late-payment option (option 5).**

On time or late is judged by when the payment completed, **not** by what the payable is currently labelled. A payable that was marked `expired` only because nobody checked in time, or that someone else's lazy release marked `expired`, is still honoured if the payment completed on time.

| Option | Late success → payable | Payment | Fits |
|---|---|---|---|
| `refund` | `refund` | `success` | Simplicity |
| `accept_if_free` | `confirmed` if the limited resource is still free, otherwise `refund` | `success` | Systems that hold something limited |
| `accept_always` | `confirmed`, and your hook notifies the customer | `success` | Systems with nothing limited |
| `review` | `review` | `success` | High-value payments |

The payment is `success` in every case, because the money was received. `refund` means "paid but not honoured", and it is your refund list. When you return the money, the payable becomes `refunded`; the payment stays `success`.

**Accept if free, done safely.** Do not read availability and then confirm, because two requests can both read "free". Let the database decide, with a unique index on whatever is limited:

```sql
CREATE UNIQUE INDEX one_confirmed_per_resource ON payables (resource_id) WHERE status = 'confirmed';
```

`settle` tries to confirm the payable. If the index rejects it because another payable already holds the resource, the whole statement is rolled back and `settle` records the payment as `success` and the payable as `refund`. With no such index, nothing can conflict, which is why `accept_always` needs no guard.

### What happens to a payable left `pending` after the customer closed the page

Nothing was polling, so the payable stayed `pending` past its window. Later something runs a check (a scheduled sweep, a webhook, a staff Refresh, or someone claiming the resource). This table shows what happens, for the payable and the payment:

| What Paychangu says when the check finally runs | Payable | Payment |
|---|---|---|
| Still `pending` | `pending` → `expired` (the check marks it) | `pending` → `expired` |
| `failed` | `pending` → `failed` | `pending` → `failed` |
| `success`, completed inside the window | `pending` → `confirmed` | `pending` → `success` |
| `success`, completed after the window | `pending` → `refund` (or `confirmed` / `review`, by your option) | `pending` → `success` |

So yes, a payable can go straight from `pending` to `refund`: nobody ever marked it `expired`, and the late success arrives. The held rule is not what does this. The held rule only affects whether the limited resource counts as free in the meantime. The **check** is what discovers the result.

### Failed payments: close or reopen (option 6)

- **Final (default).** A `failed` payment is never checked again.
- **Reopen.** Keep checking `failed` payments for `failedReopenMinutes` after they were created, through the sweep, or whenever a webhook names them. If one turns out to be a success, the payable follows your late-payment option. This catches a failed charge that later succeeds, which has not been observed but costs only a few extra checks.

### Refunds

A manual task until you decide otherwise: list every payable in `refund`, return the money from Paychangu's dashboard or to the payer's account (`bank_details.payer` has it for bank transfers), then set `refunded`. Track how many reach `refund`. If it is more than a few per hundred payments, the windows are too short.

### Held rule (option 7)

Only for systems where a payable holds something limited (a slot, a seat, a room, a unit of stock). It has two independent parts.

**Part 1, read-time.** Do not count a `pending` payable as holding the resource once its `expiretime` has passed. This needs no job at all, because the clock does it:

```sql
SELECT 1 FROM payables
WHERE resource_id = $1
  AND (status = 'confirmed' OR (status = 'pending' AND expiretime > now()));
```

**Part 2, lazy release.** "Lazy" means doing the clean-up at the moment someone needs it, instead of on a timer. Suppose customer A started paying and closed the tab. Nothing will flip A's payable from `pending`, because no browser is polling. When customer B tries to take the same resource, B's claim first marks A's overdue payable `expired`, in the same statement, then claims it:

```sql
WITH gone AS (
  UPDATE payables SET status = 'expired'
   WHERE resource_id = $1 AND status = 'pending' AND expiretime < now()
  RETURNING id)
UPDATE payments SET status = 'expired'
 WHERE payable_id IN (SELECT id FROM gone) AND status = 'pending';
```

A's payment stays checked. If A turns out to have paid inside the window, A is honoured; if A pays late, your late-payment option applies. Use part 1 alone if you only need correct availability. Add part 2 if you also want accurate statuses on the resources people actually contend for. Skip both when nothing is limited.

## Finding unwatched payments (option 8)

A sweep only matters for payments **nobody is watching**: customers who closed the tab, or who paid after your window. Everything else works without it: customer polling, expiry of watched payments, cancel, and the held rule. Choose how fast you want to notice:

| Level | What runs | What you get |
|---|---|---|
| 0 | Customer polling only, plus a manual comparison with the Paychangu dashboard | Late payments can go unnoticed until you compare |
| 1 | Level 0, plus sweeps on your own traffic and an admin "Sweep now" button | A busy system sweeps itself |
| 2 | Level 1, plus one scheduled run a day | Every open payment is checked at least once a day |
| 3 | Level 2, plus a scheduled run every few minutes | Late payments noticed within minutes |

**How the scheduled run works.** A scheduler is anything that can call a URL at set times. It calls your sweep route, the route calls `reconcile`, `reconcile` calls `settle` for each due payment, and `settle` asks Paychangu. The scheduler only starts the work. It does not check anything itself. Because it is just an HTTP call with a secret header, **any scheduler works**, and you can mix them: your host's own scheduler (Vercel Cron or Schedules, Cloudflare Cron Triggers), a GitHub Actions scheduled workflow, a free external service such as cron-job.org, a message-queue scheduler, or a plain `crontab` entry on a server you run (`curl -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/cron/reconcile`). Check each service's current free limits. Some free tiers limit how often a job may run (for example, Vercel's Hobby cron plan allows one run a day), so use whichever suits your system.

**If you remove scheduling entirely** (level 0 or 1), you delete the sweep route and `CRON_SECRET`. `reconcile()` and `settle()` stay as they are, because the traffic sweep, the admin button and any webhook call them too. Without a scheduler you notice an unwatched late payment only through the dashboard comparison.

Setting each level up:

- **Sweeps on your own traffic.** After a payment request or a status poll, check a few overdue payments once the response has been sent:

  ```typescript
  import { after } from "next/server";   // recent Next.js versions
  // inside the status or start route, before returning:
  after(() => reconcile(3));
  ```

- **Admin "Sweep now".** A staff-only route that runs the same loop as the sweep route below.
- **Scheduled runs.** Point your scheduler at this route:

```typescript
// app/api/cron/reconcile/route.ts   (optional)
import { NextResponse } from "next/server";
import { reconcile } from "@/lib/payments";

export const maxDuration = 60; // serverless hosts limit request time: check your plan's limit

export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  // Keep sweeping until nothing is due, within a time budget.
  const started = Date.now();
  let checked = 0;
  while (Date.now() - started < 40_000) {
    const n = await reconcile(10);
    checked += n;
    if (n < 10) break;
  }
  return NextResponse.json({ checked });
}
```

If one scheduled run a day is your only scheduler, set `trackHours` to 48. Some schedulers fire at an imprecise time within their hour, so with a 24-hour window a payment could fall between two runs unchecked. A customer who approves a few minutes after the window then waits up to a day for you to notice, which delays the refund but loses no money. Note that "checked once" is not "every late payment caught": a payment approved after your last check for it is missed, which is what webhooks and the daily comparison cover.

**Expiry has two layers, and only one needs a schedule.** *Releasing* what a payable holds is clock-based (held rule part 1). *Marking* it `expired` happens the next time anything checks the charge: the customer's polling, lazy release, a sweep or a webhook.

**Request limits.** Serverless hosts limit how long a request may run. The start route can run for several tens of seconds in a bad case (a slow Paychangu, two confirmation checks and a retry), so set the route's `maxDuration`, check your plan's current limit, and lower the 15-second fetch timeout in `lib/paychangu-direct.ts` if the limit is tight.

**The daily comparison.** Recommended with any level. It is a short routine that a **named person** does every day (put it in their calendar as a recurring reminder, so it actually happens): open the staff dashboard's list for today, press **Refresh open payments** so every unresolved payment is re-checked with Paychangu, then glance at Paychangu's own dashboard for today's successful transactions. Any success at Paychangu whose charge ID is missing from your list, or not `success` in your database, is a payment you did not see: find the payable, press Refresh, and apply your late-payment option. While your system is new, do it daily. Once webhooks have proven reliable, weekly may be enough.

## Webhooks (option 9)

A webhook is Paychangu calling your server to say something happened. The safe design treats it as a **nudge** only: "check charge X again". The handler never uses the webhook body to change anything.

1. Read the charge ID from the webhook.
2. Find the payment in your database. If it is not there, ignore it and answer 200.
3. Call `settle`. That asks Paychangu for the status itself, then writes.
4. Answer 200 **quickly**, and be **safe to run more than once**.

```typescript
// app/api/webhooks/paychangu/route.ts   (optional)
import { NextResponse } from "next/server";
import { after } from "next/server";   // recent Next.js versions; otherwise await settle() but keep it fast
import { settle } from "@/lib/payments";
import { OPTIONS } from "@/lib/payments-config";

export async function POST(req: Request) {
  const raw = await req.text();
  // 1. Verify the signature on `raw` with PAYCHANGU_WEBHOOK_SECRET (confirm the header name when you wire this up).
  let chargeId: string | undefined;
  try { chargeId = JSON.parse(raw)?.charge_id; } catch { /* not JSON: ignore */ } // confirm the field name when you test webhooks
  if (chargeId) after(() => settle(chargeId!, { reopenFailed: OPTIONS.failedPayments === "reopen" }));
  return NextResponse.json({ ok: true }); // answered first, the checking happens after
}
```

**Answer 200 quickly.** Paychangu's webhook is an HTTP request that waits for your reply. If your server is slow, or does not answer 200, Paychangu may treat the delivery as failed and send it again. `settle` makes its own call to Paychangu, which can take seconds, so the handler answers first and does the checking afterwards.

**Be safe to run more than once.** Webhooks can arrive twice, late, or in a retry. Your handler must give the same result no matter how many times it runs. `settle` is built for this: it only moves a payment out of `pending`, `expired` or `failed` once, using a conditional update, and its hooks fire only for the call that actually changed something. So if the same webhook arrives twice, or arrives while your own sweep is checking the same payment, one call confirms the payment and sends the receipt, and the other finds it already `success`, does nothing, and sends nothing. Without that, the customer would get two receipts.

Because the handler re-checks with Paychangu, a forged webhook can only cause an extra check, never a fake payment. Webhooks can be missed, delayed or duplicated, so choose how much to rely on them:

| Mode (`OPTIONS.webhooks`) | What the customer's page does | Safety net |
|---|---|---|
| `none` | Your server asks Paychangu about the charge at most every 5 seconds while the page polls | The sweep levels |
| `nudge_with_polling` (recommended) | The page polls **your database** every few seconds, which the webhook keeps current. If nothing has arrived, your server also asks Paychangu itself, at most every 15 seconds | A slow sweep, the daily comparison |
| `nudge_only` | The page only reads your database. It never asks Paychangu | A slow sweep (a scheduled run a day is enough), the daily comparison |

With webhooks proven reliable, one scheduled run a day plus the daily comparison is a reasonable safety net. The customer's own page still needs polling of your database, and unpaid holds still need releasing (held rule or that daily run).

**What webhooks solve:** unwatched payments (closed tab, late approval), slow detection when only a daily run exists, the unknown start outcome, a failed payment that later succeeds (with `reopenFailed`), and most of the polling load on Paychangu. **What they do not solve:** start errors such as a bad key, expiry itself, the held rule, alerts, refunds and your late-payment option.

**A smoother waiting screen.** With webhooks the page can read your own database every 2 to 3 seconds, which is cheap. You can go further and **push** the update to the browser: instead of the page repeatedly asking "is it paid yet?", the server sends a message the moment the status changes, using Server-Sent Events, WebSockets or a hosted realtime service. It is instant, but long-lived connections are awkward on serverless hosts, so cheap polling of your own database is simpler for most systems.

## Staff dashboard (optional extra)

Staff look people up by name, phone or reference, not by charge ID, and compare a day's payments with Paychangu. An admin area, behind your own staff login:

1. **Search** your own tables. Any of these finds a payment: the payable `reference` (customers quote it from their screenshots), the charge ID, Paychangu's `ids.ref` or `ids.trace`, a name, an email or a phone number.
2. **Browse by date.** List payments for any date range, defaulting to **today** in Malawi time, with counts per status.
3. **Check Paychangu on demand.** **Refresh** runs `settle` for one payment (it may change the database, which is what you want). **Refresh open payments** does the same for every unresolved payment in the list. **View Paychangu record** fetches the full status read-only, with its log lines, and changes nothing.
4. **Show times in Malawi time.** The database keeps exact moments.

Your own list can't show payments you never recorded, but you save every payment before calling Paychangu, so for the comparison you mostly only need Paychangu's own dashboard to spot a success you do not have.

```typescript
// lib/admin-payments.ts
import { neon } from "@neondatabase/serverless";
import { getChargeStatus, parseMalawiNumber } from "./paychangu-direct";
import { settle } from "./payments";

const sql = neon(process.env.DATABASE_URL!);

// A day in Malawi time (GMT+2, no daylight saving) as exact moments. Default: today.
export function malawiDayRange(ymd?: string) {
  const day = ymd ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Blantyre" }).format(new Date()); // YYYY-MM-DD
  const from = new Date(`${day}T00:00:00+02:00`);
  return { from, to: new Date(from.getTime() + 24 * 3_600_000) };
}

export async function searchPayments(q: string) {
  const term = q.trim();
  const like = `%${term}%`;
  const phone = parseMalawiNumber(term)?.local ?? null; // normalise before comparing
  return sql`
    SELECT p.id, p.method, p.status AS payment_status, p.createdtime, p.lastverified, p.note, p.ids,
           b.reference, b.status AS payable_status, b.customer_name, b.customer_mobile, b.customer_email
      FROM payments p JOIN payables b ON b.id = p.payable_id
     WHERE b.reference ILIKE ${term} OR p.id = ${term}
        OR p.ids->>'ref' = ${term} OR p.ids->>'trace' = ${term}
        OR b.customer_name ILIKE ${like} OR b.customer_email ILIKE ${like}
        OR b.customer_mobile ILIKE ${like} OR p.mobile = ${phone}
     ORDER BY p.createdtime DESC LIMIT 50`;
}

export async function listPayments(from: Date, to: Date) {
  return sql`
    SELECT p.id, p.method, p.status AS payment_status, p.createdtime, p.finalizedtime, p.note,
           b.reference, b.status AS payable_status, b.customer_name
      FROM payments p JOIN payables b ON b.id = p.payable_id
     WHERE p.createdtime >= ${from.toISOString()}::timestamptz AND p.createdtime < ${to.toISOString()}::timestamptz
     ORDER BY p.createdtime DESC`;
}

export async function countsByStatus(from: Date, to: Date) {
  return sql`
    SELECT status, count(*)::int AS n FROM payments
     WHERE createdtime >= ${from.toISOString()}::timestamptz AND createdtime < ${to.toISOString()}::timestamptz
     GROUP BY status`;
}

// "Refresh": may change the database
export async function refreshPayment(paymentId: string) {
  await settle(paymentId, { reopenFailed: true });
}

// "Refresh open payments": every unresolved payment created in the range
export async function refreshOpen(from: Date, to: Date) {
  const open = await sql`
    SELECT id FROM payments WHERE status IN ('pending','expired')
       AND createdtime >= ${from.toISOString()}::timestamptz AND createdtime < ${to.toISOString()}::timestamptz`;
  for (let i = 0; i < open.length; i += 5) {
    await Promise.all(open.slice(i, i + 5).map((r) => settle(r.id)));
  }
  return open.length;
}

// "View Paychangu record": read-only. Show `.raw`: it holds the fee, operator, currency, logs, everything.
export async function viewPaychanguRecord(paymentId: string) {
  const [p] = await sql`SELECT id, method FROM payments WHERE id = ${paymentId}`;
  return p ? getChargeStatus(p.method, p.id) : null; // check the caller is staff before calling this
}
```

Protect every admin route with your staff login. The Paychangu record of a bank transfer includes the payer's name and account number, so it is for staff eyes only.

## Optional extras

### Double-submit protection

Disabling the button in the browser stops most double clicks. It does not stop a double tap before the script loads, two open tabs, a flaky connection resending a request, or the back button. Two requests make two payables and two PIN prompts, and the second prompt replaces the first on the customer's phone, orphaning the first charge.

- If the payable already exists before the Pay button (created at "continue to payment"), `UNIQUE (payable_id)` on `payments` already blocks a second payment. The button only needs disabling.
- If the Pay click creates the payable and the payment together, add a token: a random value placed in the form when it loads, saved on the payable with a unique constraint.

```sql
ALTER TABLE payables ADD COLUMN submit_token text UNIQUE;
```

```typescript
// when creating the payable: a repeat of the same form returns the first payable
const [payable] = await sql`
  INSERT INTO payables (reference, customer_name, submit_token)   -- plus your own columns
  VALUES (${reference}, ${name}, ${token})
  ON CONFLICT (submit_token) DO UPDATE SET submit_token = EXCLUDED.submit_token
  RETURNING id`;
```

### Resume the same payable

The default is that "try again" starts a new payable and a fresh form. Some systems prefer sending the customer back to the same one. If you choose that, rebuild the payment page from the payable's UUID, drop `UNIQUE (payable_id)` on `payments`, and allow only one open payment per payable before starting another.

### Auto-cleaning old records

Optional, and your system's needs take precedence. A payment row is small, so a busy system takes years to feel it, but it matters on small database plans and for privacy. Guidance by status:

| Records | Advice |
|---|---|
| `success` payments and their payables | **Keep.** Accounting and tax records, for as long as your accountant says (commonly several years) |
| `refund`, `refunded`, `review` | **Keep** until resolved, then for the same retention period |
| `failed`, `expired`, `cancelled` where no money moved | Safe to purge or anonymise after a safety period (90 days is a sensible default). That is far longer than the tracking window, so a late payment cannot be missed |
| `pending` older than the tracking window | Investigate first. It should have become `expired` |

The payer details in `bank_details` are personal data. If you keep a record for statistics, **anonymise it instead of deleting it**:

```sql
-- delete payments that never moved money, then their payables
DELETE FROM payments p USING payables b
 WHERE p.payable_id = b.id
   AND p.status IN ('failed','expired')
   AND b.status IN ('failed','expired','cancelled')
   AND p.createdtime < now() - interval '90 days';

DELETE FROM payables b
 WHERE b.status IN ('failed','expired','cancelled')
   AND b.createdtime < now() - interval '90 days'
   AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.payable_id = b.id);

-- or keep the rows and clear the personal data
UPDATE payments SET customer_name = NULL, mobile = NULL, bank_details = NULL
 WHERE status IN ('failed','expired') AND createdtime < now() - interval '90 days';
```

Run it from a scheduled run, in batches, or by hand. Check your own tables for anything else that points at a payable before deleting one, since other tables of yours may reference it.

## Things that will probably come up

A 400 when starting is nearly always a charge ID that was reused or a number that slipped past validation. Fix the check, not the customer's input. A customer who says they paid but sees no confirmation is almost always a late payment or a closed tab: search by their reference, check the payment's `status` and `note`, and press Refresh. A payment that stays `pending` for a long time is normal when a prompt is ignored or dismissed. It is exactly what expiry and the sweep are for. A customer who started twice has two charges on one number, and the second prompt replaced the first, so check both. If every payment suddenly fails, check the key first. A bank transfer of the wrong amount just keeps saying `pending` until your window ends, because Paychangu refunds it on its own. And if a payment shows `review`, compare the amount received with the amount due.

## Getting a new project to this point

Add the environment variables. Tick your options and set them in `lib/payments-config.ts`. Create the `payments` table and add the extra columns to your own payable table (rename `payables` everywhere in the code to your table). Add `lib/paychangu-direct.ts`, `lib/payments.ts` and `lib/payments-hooks.ts`, and write your hooks. Add the three required API routes (`start`, `status` and `cancel` under `app/api/pay/`) and any optional ones you chose. Build the screens, driving them from the status route and showing the reference on each. Choose a scheduling level. Run the key check. Then work through the checklist.

## Go-live checklist

- [ ] Secret key in an environment variable, never in code or shared text. Test key on staging, live key in production
- [ ] Key check passes at deploy
- [ ] Options chosen and set in `lib/payments-config.ts`
- [ ] Payable table has `reference`, `status`, `expiretime`, `paidtime`. Custom mode: the amount column exists on both tables. Fixed mode: no amount column, and `amount.fixed` is set. `payments` table created with its index
- [ ] Amounts come from the server as integer kwacha, and are not editable while a payment is open
- [ ] Phone numbers: 10 digits, `09…` Airtel or `08…` TNM, enforced on the form and on the server, and matched to the network
- [ ] Email and name rules (option 3) enforced
- [ ] Charge ID saved before Paychangu is called, with the method prefix and a collision retry
- [ ] Every status decision goes through `settle`. Nothing else compares status words, and no webhook body is used to update anything
- [ ] A failed status check changes nothing in the database except a note
- [ ] The customer sees only your own messages, never Paychangu's, and the payable reference is on every payment screen
- [ ] Windows set (5 minutes mobile money, 10 minutes bank), and the countdown uses the server's `expiresAt`
- [ ] Bank screen has a **Verify Payment** button and a Cancel button
- [ ] Cancel and expiry close the payable, set the payment to `expired`, and keep it being checked
- [ ] Cancel runs one last check first, so a customer who already paid is confirmed, not cancelled
- [ ] A start timeout leaves the payment `expired`, not `failed`
- [ ] Hooks written (`onConfirmed`, `onRefundDue`, `onReview`)
- [ ] Late-payment option chosen, and its unique index created if you use accept-if-free
- [ ] Held rule applied wherever limited resources are counted (if you have any)
- [ ] An alert option chosen. `PAYMENTS_DEBUG` is off in production
- [ ] A scheduling level chosen (and `trackHours` set to 48 if one run a day is the only scheduler), and a named person does the daily comparison
- [ ] Rate limit respected
- [ ] Bank: separate endpoint, `bank_details.ours` saved at start, `payer` saved on success
- [ ] Double-submit protection suits this system's flow
- [ ] Staff dashboard routes protected by staff login (if you build it)
- [ ] Cleaning policy decided, and personal data in `bank_details` covered by it
- [ ] Before launch, on the live key: one small real payment per method with your own number and account, one wrong PIN, one ignored prompt left until expiry, and one bank transfer

## Appendix: response shapes

These are the shapes the code above reads. Personal data is removed.

### Mobile money: status check, paid

```json
{
  "status": "success",
  "data": {
    "charge_id": "airtel-7k3q92xd4m", "ref_id": "<11 digits>", "trans_id": "<uuid>", "trace_id": "trx_<id>",
    "status": "success", "amount": 100, "currency": "MK",
    "created_at": "2026-10-07T08:46:37.000000Z", "completed_at": "2026-10-07T08:47:07.000000Z",
    "mobile_money": { "name": "Airtel Money", "ref_id": "<operator uuid>", "country": "Malawi" },
    "transaction_charges": { "amount": "3", "currency": "MK" },
    "authorization": { "channel": "Mobile Money", "mobile_money_trans_id": "<operator id>", "completed_at": "2026-10-07T08:47:07.000000Z" },
    "logs": [ { "type": "log", "message": "...", "created_at": "..." } ]
  }
}
```

### Mobile money: status check, failed

```json
{
  "status": "failed",
  "data": {
    "status": "failed", "completed_at": null,
    "transaction_charges": { "amount": "3", "currency": "MK" },
    "logs": [ { "type": "...", "message": "Customer's wallet had insufficient funds to cover the transaction amount.", "created_at": "..." } ]
  }
}
```

The fee appears on failed charges too. It is a calculated figure, not money taken, and this guide does not store it.

### Errors

```json
// 400 when starting: message can be an object keyed by field
{"data":null,"status":"failed","message":{"charge_id":["Charge ID has already been used."]}}
{"data":null,"status":"failed","message":{"mobile":["Enter a valid mobile number of nine (9) digits."]}}

// 404 on a status check: no such charge (or the wrong endpoint for its method)
{"status":"failed","message":"Transaction record not found."}

// 403 on any call: bad secret key
{"data":null,"status":"failed","message":"Invalid secret key."}
```

### Bank transfer: starting a charge

```json
{
  "status": "success",
  "data": {
    "transaction": {
      "charge_id": "bank-9d2fm5xr8b", "ref_id": "<11 digits>", "trans_id": null, "trace_id": "trx_<id>",
      "status": "pending", "amount": 10000, "currency": "MK", "payment_method": "mobile_bank_transfer",
      "completed_at": null, "transaction_charges": { "amount": "200", "currency": "MK" }
    },
    "payment_account_details": {
      "bank_name": "<bank>", "account_name": "<name>", "account_number": "<digits>",
      "account_expiration_timestamp": 1791568260
    }
  }
}
```

`account_expiration_timestamp` is Unix seconds, about an hour after the charge starts. This guide does not use it. `trans_id` is always empty for bank transfers, so use `ref_id` and `trace_id`.

### Bank transfer: status check, paid

```json
{
  "status": "success",
  "data": {
    "transaction": {
      "status": "success", "completed_at": "2026-10-09T17:18:24.000000Z",
      "authorization": {
        "payer_bank": "<bank>", "payer_account_name": "<redacted>", "payer_account_number": "<redacted>",
        "payer_bank_receipt_number": "<receipt>",
        "virtual_bank_account_credited": { "bank_name": "<bank>", "account_name": "<name>", "account_number": "<digits>" }
      },
      "logs": [ { "type": "log", "message": "...", "created_at": "..." } ]
    }
  }
}
```

Once a bank transfer is paid, `payment_account_details` no longer appears in the response. That is why `bank_details.ours` is saved when the charge starts, and why `bank_details.payer` is filled from this response on success.
