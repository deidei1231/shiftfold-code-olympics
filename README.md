# ShiftFold

**Code Olympics Winter Championship 2026 · Precision**  
A local browser tool for reconstructing event order when daylight saving moves local clocks. No dependencies or API credentials.

## Run

Requires Node.js 20+ and a modern browser.

    node serve.mjs

Open <http://127.0.0.1:4173/>. The sample runs automatically. Edit the JSON or IANA display zone and select **Compare clocks**. **Load Sydney example** resets both fields. Alternatively, deploy the static files as-is; the app does not need the local server code in production.

## Test

    node --test

No install or build command. Input is never sent to a server; the loopback server merely delivers allowlisted static routes.

## The demonstration

The sample is deliberately in reverse input order. In Sydney, 2027-04-03 at 15:50 UTC is April 4 at **02:50 UTC+11:00**; at 16:05 UTC it is **02:05 UTC+10:00**. The second event happens **15 minutes later** despite the local clock reading **45 minutes earlier**. The comparison shows both numbers, with the offset attached to each observation.

Paste a JSON array, for example:

    [
      {"id":"handoff","at":"2027-04-04T02:50:00+11:00","label":"Handoff started"},
      {"id":"ack","at":"2027-04-04T02:05:00+10:00","label":"Handoff acknowledged"}
    ]

## How it works

1. Validate format, calendar date, and explicit offset. A time without a zone is never guessed. Offsets describe the input instant, not necessarily the zone selected for display.
2. Convert to epoch milliseconds, then sort numerically. Equal instants retain original order; repeated IDs are rejected, not silently merged.
3. Project the instant using Intl.DateTimeFormat and the selected IANA zone. Reassemble local components as if UTC to obtain a wall-clock coordinate. Subtract two wall coordinates to see apparent movement; subtract the actual instants for elapsed time. The difference between those two deltas is the endpoint offset change.
4. Render data as text, never HTML. Invalid input clears previous results and produces event-indexed errors. The app has no persistence or external requests.

## Scope

The browser/Node time-zone database supplies transition rules. The view compares offsets at event endpoints; it does not enumerate intervening transitions. The strict input accepts years 1900–2099, offsets through ±14:00, and up to three fractional-second digits. Leap seconds and unknown offsets are rejected. The demo uses synthetic data only.

## AI use

OpenAI's coding assistant wrote the initial implementation, interface, tests, and documentation from an original concept, and executed the test suite. At runtime the app is deterministic JavaScript and does not call AI. The four-step diagram in prose above is a guide to the implementation; the synthetic fixture fixes both elapsed and apparent times as test expectations.
