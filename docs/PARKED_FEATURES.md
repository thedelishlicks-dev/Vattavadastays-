# Channel sync (iCal with Booking.com / Airbnb / Agoda / MakeMyTrip)

**Status:** built, tested, deployed and **switched on per property** (default OFF for every property).
Nobody sees the button until the platform admin ticks it for that property.

**Why it is off by default (Oct 2026):** current owners get bookings from Instagram and phone enquiries,
not from booking sites, so the button would only confuse them.

**Turn it on for a property when** its owner also sells on other sites — expected for Munnar, Alleppey, Varkala.

## Pilot status (updated 7 Dec 2026)

**Platform setup — done and checked on 6 Dec 2026**

- Database: the four channel-sync triggers are installed (`trg_room_ical_feeds_room_matches_property`,
  `trg_protect_channel_sync_switch`, `trg_room_ical_feeds_require_switch`, `trg_room_ical_feeds_refuse_own_link`).
- `pg_net` is enabled. Vercel (Production) has `ICAL_CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY`, redeployed.
- A manual `net.http_post` to `/api/ical-sync` returned `200 {"results":[]}`.
- Cron job `ical-sync-all` (`*/15 * * * *`) is active. Its 07:00 and 07:15 UTC runs `succeeded` and returned `200`.

**Property: Sisal Natural Resort** — "Sync with other sites" ticked in Superadmin; the owner's Calendar shows the button
and the pop-up (no feed errors, export link generated).

**Room-to-room test on Sisal (Waterfall view → Waterfall view 2), 6 Dec 2026**

| Check                                                                                   | Result                                                            |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| A night blocked on Waterfall view, its link pasted into Waterfall view 2 → _Add & sync_ | Night blocked on view 2                                           |
| Night reopened on view 1, _Sync now_ on view 2                                          | Night freed on view 2                                             |
| Cron picked the feed up **with nobody in the app** (07:30 UTC run)                      | `ok: true`, `nights: 1`, `conflicts: 1`, `added: 0`, `removed: 0` |

The conflict is expected here: both rooms had a confirmed booking on 26 Dec, and the export carries a room's own
bookings, so view 2 saw its own booked night as "Reserved". The sync reported it and changed nothing. When testing,
use a date that no room has booked.

**Not yet checked** (do these before telling the owner it is ready)

- Pasting a room's **own** link into its own step 2 is refused on the live site.
- A synced-blocked night cannot be booked on the **guest page** (private tab).
- **Automatic release by cron:** unblock the source night and wait for the next :00/:15/:30/:45 mark without opening
  the app; the cron response should show `"removed": 1` and the night should be free.
- A **real** Booking.com / Airbnb / Agoda / MakeMyTrip feed, and the owner pasting our per-site link into that site.
- Delete the test link and any test blocks when done.

## How it is made hard to get wrong

| Safeguard                                                                                                                                                                                                                                        | Where                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Per-property switch `properties.channel_sync_enabled` (default false). Only the platform admin can change it; owners cannot.                                                                                                                     | DB trigger `protect_channel_sync_switch`, Superadmin → property details                                          |
| Master kill switch `CHANNEL_SYNC_ENABLED` in `src/lib/features.ts` (`false` hides it everywhere).                                                                                                                                                | App                                                                                                              |
| A switched-off property cannot save links, and the sync endpoint refuses it (owner gets 403; the scheduler skips it).                                                                                                                            | DB trigger `room_ical_feeds_require_switch`, `api/ical-sync.ts`                                                  |
| A room cannot import its **own** export link (it would block itself forever). A different room's link is allowed. Existing nights from such a link are released.                                                                                 | `isOwnExportUrl` in `api/_lib/ical.ts` → modal, `api/ical-sync.ts`, DB trigger `room_ical_feeds_refuse_own_link` |
| No echo loops: the plain export link carries only nights **we** own (our bookings + manual blocks), never nights imported from other sites. The per-site link `…&for=<feed id>` adds the room's _other_ sites' nights but never that site's own. | `exportNights` in `api/_lib/ical.ts`, `api/ical.ts`                                                              |
| A flaky response never frees nights: broken link, HTML page, timeout → error, nothing changes. A calendar that suddenly comes back **empty** keeps the blocks once; the next empty read (15 min later with cron) releases them.                  | `api/ical-sync.ts`                                                                                               |
| Bookings and manual blocks are never overwritten; overlaps with our own bookings are reported to the owner.                                                                                                                                      | `api/ical-sync.ts`                                                                                               |

## What stays in place

- Tables `room_ical_feeds` and `room_rates` — do not drop.
- Public feed `/api/ical?room=<room id>` — only "Reserved" dates, no guest data.
- `/api/ical-sync` (owner sign-in, or the scheduler secret), the pop-up (`ChannelSyncModal`), and the tests
  (`tests/api/ical*.test.ts`, `supabase/tests/channel_sync.test.sql`).

## One-time setup (do once, before the first property)

1. **Database first:** run `supabase/migrations/20261122000000_channel_sync_per_property.sql` in the Supabase SQL editor
   (safe to run twice). Then deploy the app. (If the app is deployed first, the sync endpoint answers
   "Could not check your property settings" until the migration is run; nothing breaks for owners.)
2. **Background sync** (otherwise other sites' bookings only reach the guest site when an owner opens the app or taps
   _Sync now_). Done in this order, as on 6 Dec 2026:
   1. **Enable `pg_net` first** (Supabase → Database → Extensions). Until then the `net` schema does not exist and
      `net._http_response` errors with "relation does not exist".
   2. **Make a secret** in the SQL editor: `select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');`
      Keep it in a password manager, not in chat or in the repo.
   3. **Vercel → Settings → Environment Variables** (Production, mark Sensitive), then **Redeploy** (variables only reach
      new deployments):
      - `ICAL_CRON_SECRET` = the secret.
      - `SUPABASE_SERVICE_ROLE_KEY` = the `service_role` key from Supabase → Project Settings → API (legacy keys tab,
        which is what was tested; the newer `sb_secret_…` keys were not tried).
      - **Never add a `VITE_` copy.** `VITE_*` values are built for the browser, and this key bypasses all row-level
        security. The code reads only `SUPABASE_SERVICE_ROLE_KEY`; a `VITE_` copy does nothing useful and is a leak risk.
        Delete it if it exists.
   4. **Test by hand** before scheduling. `net.http_post` only _queues_ the call and returns a request id; the answer is
      in `net._http_response` a few seconds later:
      ```sql
      select net.http_post(
        url     := 'https://www.stayidom.in/api/ical-sync',
        headers := jsonb_build_object('Authorization', 'Bearer <ICAL_CRON_SECRET>', 'Content-Type', 'application/json'),
        body    := '{"all": true}'::jsonb);
      -- then:
      select id, status_code, content, error_msg, created from net._http_response order by created desc limit 3;
      ```
      Expect `200` and `{"results":[]}` (no feeds yet) or a per-feed list. `403 Not allowed` = secret or key missing or
      not redeployed. `301/307/308` = the host redirects; use the host that answers directly.
   5. **Schedule it** with the same call inside `cron.schedule('ical-sync-all', '*/15 * * * *', $$ … $$)` (snippet in
      `supabase/migrations/20261015000200_room_ical_feeds.sql`). **Production uses `https://www.stayidom.in/api/ical-sync`**
      (tested, 200). The snippet in that migration comment says `https://stayidom.in/…`; that host was not tested, and
      `pg_net` may not follow a redirect, so test before using it.
   6. **Verify** (`docs/DB_CHECKS.sql` queries 15–17): the job is active, `cron.job_run_details` shows `succeeded`, and
      `net._http_response` shows `200`.
   - The secret is stored in plain text in `cron.job.command` and in the SQL editor's saved history. Only people with
     database access can read it; clear the saved queries and rotate the secret if in doubt (update Vercel and the cron
     job together).
   - Stop with `select cron.unschedule('ical-sync-all');`

## Per property: turning it on

1. **Superadmin → Properties → click the “Setup n/m” bar under the property name (it opens the details panel; NOT the Manage button, which opens the owner’s dashboard) → tick "Sync with other sites (Booking.com, Airbnb…)".**
   The owner now sees **Calendar → Sync with other sites** (after a refresh).
2. **Pilot on one room first.** With the property switched on:
   - Open the pop-up, pick a room; the step 1 link opens as a calendar in a browser and shows only "Reserved".
   - Paste that room's _own_ link into step 2 → it must be **refused** ("that is this room's own link").
   - Paste room A's link into a test room B's step 2 → A's booked nights block on B. Reopen them on A, tap _Sync now_ → B frees them.
3. **Owner set-up on each site** (teach them, 5 minutes per room):
   1. In the pop-up, pick the room and copy the step 2 calendar link from **Booking.com / Airbnb / Agoda / MakeMyTrip**
      (_Calendar → Export / Sync calendar_) into _Add & sync_.
   2. Then give **that site** the link shown **under it** ("Give Booking.com this link…") into its _Import calendar_.
      Use the per-site link, not the one in step 1: it also closes nights sold on the owner's other sites.
   3. Repeat for every room that is also listed there.
4. Check **Calendar**: nights from other sites show "Synced from <site>". A red/amber line in the pop-up means a link needs attention.

## Switching off

- One property: untick it in Superadmin. Its links and blocked nights stay; nothing syncs; the button disappears.
- Everything: set `CHANNEL_SYNC_ENABLED = false` in `src/lib/features.ts`, deploy; and `select cron.unschedule('ical-sync-all');`.
- Removing the database objects: `supabase/rollbacks/20261122000000_channel_sync_per_property_rollback.sql` (roll the app back first).

## Known limits

- Other sites poll every few hours; same-day bookings need a manual block on the other site too.
- After a cancellation, a night can stay blocked for a few polling cycles while the sites catch up with each other.
  It frees by itself; the plain link never echoes imported nights, which is what prevents a permanent block.
- Repeating events in a feed are skipped (the owner sees a count).
- iCal carries dates only: no guest names, prices or payments come across.

## Open gaps (found 7 Dec 2026 by reading the code and the pilot results; fix before onboarding many properties)

| #   | Gap                                                                                                                                                                                                                                 | Where                                    | Impact                                                                                                                                                                                                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Cron only reaches the first 60 feeds, always the same 60.** The scheduler loads feeds `order=created_at.asc&limit=60` and drops switched-off properties _afterwards_; feeds are then synced one after another (8 s timeout each). | `api/ical-sync.ts`                       | Harmless with a few feeds. Past 60 feeds the newest never sync by cron, and a slow run can hit the Edge time limit. Fix: filter on `channel_sync_enabled` in the query, order by `last_synced_at ASC NULLS FIRST`, sync with a small concurrency pool. Not load tested. |
| 2   | **No alerts.** A failing feed or a conflict shows only inside the pop-up. Nothing on Home, nothing in Superadmin.                                                                                                                   | `ChannelSyncModal`, Home attention list  | The owner finds out late, or never. Add "link failing", "not synced in 24 h" and "night sold on two sites" warnings.                                                                                                                                                    |
| 3   | **Superadmin cannot add links for an owner.** The only policy on `room_ical_feeds` in the migrations is `owner_all`.                                                                                                                | `20261015000200_room_ical_feeds.sql`     | Done-for-you setup through _Manage_ may be refused. Read from the migrations; not tested live (`select * from pg_policies where tablename = 'room_ical_feeds'`).                                                                                                        |
| 4   | **Our own export can be about 15 minutes stale.** `/api/ical` sends `s-maxage=300` plus `stale-while-revalidate=600`.                                                                                                               | `api/ical.ts`                            | Small next to the hours other sites take to poll, but easy to shorten.                                                                                                                                                                                                  |
| 5   | **Imported nights are not bookings.** They live in `availability`, so occupancy, ADR and RevPAR in the Monthly report probably leave them out.                                                                                      | `monthlyReport.ts`, `businessMetrics.ts` | Occupancy may read too low for owners who sell elsewhere. Unverified: not read in depth, not tested.                                                                                                                                                                    |
| 6   | **Reserved and blocked look the same.** Some sites include the owner's own blocks in the feed; every night shows as "Synced from <site>".                                                                                           | `api/_lib/ical.ts`                       | Cosmetic, but can confuse owners.                                                                                                                                                                                                                                       |
| 7   | **No end-to-end test of the cron path.** Unit and database tests exist; the live scheduler call was checked by hand only.                                                                                                           | `tests/api/ical*.test.ts`                | Regressions in the scheduler branch would be found in production.                                                                                                                                                                                                       |
