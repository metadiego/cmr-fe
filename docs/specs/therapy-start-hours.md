# Therapy starts every 5 minutes: hours that open into their starts

App half of cmr-be `docs/specs/therapy-real-minutes.md` (be#997). Owner approved the design 29-dec-2026.

- A service with a start every few minutes has over a hundred times a day. The booking calendar's day, the
  boards' «Citar» grid and the time menu of a row show its hours; the hour opens into its starts.
- With one or two starts an hour (today's step 60, or half hours) every picker stays as it was.
- Sessions that fit = Σ free over the starts × step ÷ max(step, session minutes), one at least while
  something is free. The step is `startStepMinutes` (null = every 5; missing = 30, an older BE).
- Closing is the BE's `closesAt`; without it, the end of the last start, as before.
- Grouping: `lib/agenda/booking/start-hours.ts`. Row menu: `components/appointments-booking/start-time-select.tsx`.
