# Clock-2.0
Re use old devices as headsup display &amp; multifunctional clocks
# Room Clock & Display

**Working name.** Room Clock & Display · `room-clock-display`

**One-line description.** Turn spare phones and tablets into clocks, photo frames, and information displays you control from another device.

## Run the clock locally

Use Node.js 24 or later. Run `npm ci`, then `npm run dev`.

- Sign in at `/control` to create and edit up to ten saved clocks. Each clock
  has a unique `/display/<slug>` URL generated from its original name. Renaming
  the clock keeps its URL. Sign in with the same account on a display device,
  and use the controller from a separate browser to edit it.
- To move a clock saved under the previous browser-session system, sign in
  from the original browser and choose it under **From this browser**.
  Moving it generates a new account-only link. The previous link stops
  retrieving its saved configuration.
- Enable the clock or photo carousel to see each feature’s daily active
  period and other settings. The periods use the display device’s local
  time. Use **Edit timing** to choose times and weekdays. Matching start
  and end times mean all day on those days. The standalone
  `/control?local=1` and `/display` routes still support a local clock.
- Enable photos on a saved clock and select up to 12 JPEG, PNG or WebP
  images in one batch. The carousel rotates automatically on the display.
  Triple-tap outside the clock to hide or restore photos for the current rotation.
  An active period ending or a reload also clears that override. In **Clock**,
  enable **Use a separate layout** to set the clock style, size and position
  independently when there are no photos on screen.
  Uploaded, resized images live in a private Neon Object Storage
  bucket. The account’s display reloads settings on open or refresh.
  Rotating already loaded photos and applying daily periods happen in
  the browser.
- Open a display and tap **Fullscreen**. If the browser offers no fullscreen
  API, try opening the page from your Home Screen. Double-tap the clock to
  enter or leave OLED standby. Standby shows only a small, dim clock on
  black and moves it to a new corner every 30 minutes. Alarms still ring.
  Browser alarms depend on an open page, permitted audio, and OS wake-lock
  support. The display automatically requests screen wake lock and retries
  if Chrome releases it or temporarily refuses it. A tap also allows a
  silent video fallback when the browser cannot grant the native lock.
  Device power saving, screen locking, or hiding the tab can still interrupt it.
- Enable **Timed dimmer** to lower the whole display's intensity during a
  schedule. It defaults to 22:00–07:00. Triple-tap the clock to turn dimming
  on or off until the schedule changes or the page reloads.
- Add multiple alarms with repeat days or specific dates and a per-alarm snooze.
  Set a weather city and choose an active period, an alarm trigger, or both.
  The forecast shows the local high, low, conditions, peak UV, and the
  peak rain chance with its likeliest time windows from
  [Open-Meteo](https://open-meteo.com/). With Weather enabled, double-tap
  the date to open the forecast and double-tap the forecast to close it. The date stays visible.
- Use **Preview sound** in the alarm editor to audition sounds. Tapping the
  display or entering fullscreen prepares the display’s audio quietly. If
  Chrome blocks autoplay, the ringing screen includes **Play alarm**.
- **Overhead flights** is opt-in. Set coordinates at the display site (or
  use the forecast city centre), a pass radius, and how long the overlay
  stays after the pass. It checks [adsb.lol](https://adsb.lol/) data every
  15 seconds while visible and in its active period. Coverage varies.
  Estimated routes appear when available. Clock settings still load on
  refresh, and alarms take priority over the flight overlay.
- New carousel uploads are resized to at most 1600 pixels on the long
  edge and stored as WebP. **Remove** deletes the object from storage.

For local account features, copy `.env.example` to `.env.local`, apply the
SQL migrations in order to an isolated Neon branch, and configure Neon Auth
with that branch’s app origin and a private `clock-photos` bucket. Use separate
storage credentials and a pooled database connection for each environment.
Run `npm test` and `npm run build` before merging.

## Start here in the next session

The owner selected **Neon, GitHub, and Vercel** and wants to stay on free plans without adding payment details. Start with a web app for personal use and a few friends. The owner plans to create the GitHub repository and will provide its URL. This handoff does not record any app implementation, repository creation, or cloud provisioning.

Identify the intended repository and any existing Neon or Vercel project before creating resources. The Neon, GitHub, and Vercel integrations are expected to be available. Verify access in the new session and use the providers’ CLI or documented APIs when a connector lacks a capability. Use a dedicated project for this app. The owner’s existing Supabase projects, `quiznight-platform` and `Overhead`, are unrelated and should remain running. Use free plans and the default Vercel URL. If a step requires billing or risks changing an existing app, surface that before proceeding.

## Product goals

- Use old Android phones, iPhones, and tablets as dedicated, glanceable displays. After pairing, ordinary changes should happen from another device, including across different Wi-Fi networks.
- Give each display its own name, mode, theme, layout, assigned photo album, and eventually schedule and widgets. The controller should make the target display obvious.
- Keep the display readable from across a room. Support portrait and landscape, dark or true-black backgrounds, comfortable night styles, and configurable time. Start with a small set of presets.
- Keep the clock and last applied layout usable through brief network interruptions. Show the controller whether a device was recently seen and whether it applied the latest settings.

## Stack and release workflow

| Layer | Decision |
| --- | --- |
| Frontend | React, TypeScript, Vite, and plain CSS. One app with `/control` and `/display`. Add installable PWA support after testing ordinary browser use on the oldest target devices. |
| Source | One private GitHub repo under the owner’s personal account for the web app, API, migrations, and docs. Commit the lockfile and an `.env.example` with placeholders. |
| Web hosting and API | Vercel Hobby for the website and a small TypeScript API for pairing and protected operations. Verify personal-use and repository eligibility before linking. |
| Data | Neon Free with Lakebase Postgres for display ownership, pairing state, settings, and album metadata. Keep migrations in Git. Use an isolated development branch and keep production credentials out of previews. |
| Authentication | Neon Managed Better Auth for controllers. Start with owner access, then allow invited friends and test account isolation. Paired displays get a separate device-scoped credential. |
| Photo storage | Neon Object Storage when the upload milestone starts. Use a private bucket and time-limited signed access. Start with a few bundled demo images. |
| Live settings | Keep a normal authenticated settings endpoint as the source of truth. Test Neon Realtime behind the display’s sync client as an optional beta feature. Start with a foreground refresh path and use measured, bounded polling if needed. Avoid tight polling that keeps Neon compute awake all day. |

Choose a Neon region that supports Auth and Object Storage, plus Realtime if testing it, and check latency from Australia. Verify current free limits and regional availability before provisioning. Free-tier quotas can affect availability, particularly compute and repeated downloads of photos. Keep the clock local, resize uploads and reuse cached display-sized images where supported. Firebase and Supabase are unnecessary for this stack. [Neon Free](https://neon.com/blog/neon-free-plan-1-gb-per-project) · [Neon Realtime beta](https://neon.com/blog/neon-now-has-realtime) · [Vercel Hobby](https://vercel.com/docs/plans/hobby)

- Use GitHub branches and pull requests. Vercel supplies preview URLs and deploys `main` to the stable production URL. Use separate credentials and synthetic data for preview environments. [Vercel Git deployment](https://vercel.com/docs/git)
- Treat schema changes as a separate release step. Apply compatible migrations before a build that depends on them and keep older display builds working during a rollout. Test migrations on a development branch first.
- Settings edits apply independently of app releases. After a new build ships, an open display should eventually pick it up without losing pairing. Start by supporting refresh and reopen. Add a low-frequency check of an uncached build identifier on open displays, or on resume and reconnect. Reload once when idle and preserve the last usable display if the device is offline. Keep app code freshness separate from photo caching.

## First release

1. **Clock and controller.** Scaffold the two routes. Build the clock from the device’s time with 12/24-hour formats, a few selectable layouts, adjustable text and background colours, and a dim true-black OLED preset. Include subtle clock position shifts in night mode where practical. Keep the screen awake while the page is visible when the browser permits it.
2. **Pair and control individual displays.** The spare device opens `/display` and shows a short-lived, single-use pairing code. A signed-in controller enters the code and names the display. Use rate limits and redeem the code atomically. After pairing, store a revocable device session, give it access only to that display and its assigned assets, and let the owner unpair it. The controller can change settings remotely. Track the last applied settings revision and last seen time, with a modest heartbeat rate. Stale status should read as stale rather than confirmed offline.
3. **Photo carousel.** Add photo-only and photos-with-clock modes, rotation interval, and orientation-aware image fit. Prove the flow with demo photos. Then add owner uploads, album assignment, and private delivery. Validate image type and size, avoid storing image bytes in Postgres, and keep credentials and signing code server-side. Cache resized images so the carousel can continue displaying available photos if Wi-Fi drops. Clear device-scoped cached content when revocation is detected or the display is reset.
4. **Test real devices and add home-screen support.** Use a phone as controller and two separate browser sessions as displays. Test across two networks, after reconnect and reload, and on an older Android and Apple device if available. Add the manifest and offline app-shell support once the browser path works. Treat wake lock and background behavior as device-dependent.

### First milestone acceptance

- Pair two displays without entering the controller’s account credentials on either display. Change one display’s clock style from a phone on a different network. Only the selected screen updates. Record observed update latency and show when the change is actually applied.
- Retry a pairing code after use or expiration. Confirm another account cannot read settings or photos, write changes, or unpair the display. Confirm a revoked device can no longer fetch fresh data.
- Disconnect a paired display. Its clock continues and its last layout remains visible. Reconnect and fetch the latest configuration. Refresh or deploy a new app build and verify the device stays paired.
- Verify photo-only and clock-overlay modes separately once the carousel is in scope. Verify private uploads on two accounts before inviting friends.

## Later milestones

| Milestone | What it should do |
| --- | --- |
| Schedules and dashboard | Add per-display day/night and content schedules in the display’s configured time zone. Show weather and a read-only calendar as built-in cards. Keep calendar event titles optional on shared screens. Allow cards to be enabled per display. Add third-party embeds and custom layouts only if the built-in cards prove limiting. |
| NSW transport and countdowns | Start with one saved stop, route, direction, walk time, and buffer. Show the next relevant departure and compute **leave by = departure time − walk time − buffer**. Revise the countdown when fresh data changes the departure. Distinguish live, timetable-only, and stale data. Keep provider credentials server-side. [Transport for NSW Trip Planner APIs](https://opendata.transport.nsw.gov.au/data/dataset/trip-planner-apis) |
| Notifications | Offer opt-in push for departure reminders or alerts on an everyday phone. Keep ordinary display settings sync independent of push. Test supported browser and home-screen install requirements. [Apple Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) |
| Overhead aircraft | Add an opt-in card or overlay per display. Use a configured location and radius, cache provider lookups, and verify usage rights, attribution, and coverage before enabling it. Evaluate whether the existing Overhead project has reusable code only if the owner asks. |
| Native Android bedside alarm | Prototype Kotlin with a WebView for the existing visuals. Use an on-device alarm and check exact-alarm and full-screen permissions on the target hardware. Test locked, offline, overnight, and after reboot. After dismissing the app’s own alarm, show the morning briefing and optionally read it aloud. Include hourly weather for deciding what to wear, next bus, and a leave-by countdown. Show an alarm as armed only when the device confirms it. [Android alarm scheduling](https://developer.android.com/develop/background-work/services/alarms) · [Android full-screen notifications](https://developer.android.com/about/versions/14/behavior-changes-14) |
| Apple bedside support | Foreground display mode first. Guided Access may help dedicate an Apple device to the display. Revisit native AlarmKit on iOS or iPadOS 26+ if the actual hardware supports it and there’s interest. [Guided Access](https://support.apple.com/en-us/111795) · [AlarmKit](https://developer.apple.com/videos/play/wwdc2025/230/) |

A web page can keep an open display awake where supported and switch content on a schedule while it is running. A browser or installed PWA cannot be relied on to turn on a locked screen, launch the dashboard at an exact time, replace the system lock screen, or take over dismissal of the built-in Clock alarm. Native Android alarm UI can appear over the lock screen under supported conditions. Check this on the intended hardware before promising the morning routine. [Screen Wake Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API) · [Android Activity](https://developer.android.com/reference/android/app/Activity)

## Project guidelines

- Keep the first usable release small. Pairing, selective remote control, and reliable clock rendering come before a widget editor, multiple integrations, or native builds.
- Authorize access to each display, album, or file on the server. A display may acknowledge changes for itself. Ownership and controller settings changes require the owner’s session. Never ship database, storage-signing, or provider secrets in browser code or commit them to Git.
- Use a typed settings contract with safe defaults for older records. Include a settings revision. Prefer loading the latest settings after a reconnect over trying to replay every update. Use server-side timestamps for status and avoid claiming delivery before acknowledgment.
- Keep clock rendering, remote settings, and optional data integrations independent so one failed API can’t blank the display. Keep private calendar details and location out of the first release.
- Verify changes through the controller and display in browsers, and run the project’s type checks and build before merging. Cover risky boundaries such as pairing redemption and cross-account access with focused tests.
- Keep development reproducible with environment placeholders, migrations, and short setup instructions. Store SQL changes alongside the app. Use synthetic photos and configuration in preview environments.

## Name options

| Name | GitHub slug | Why it fits |
| --- | --- | --- |
| **Room Clock & Display** | `room-clock-display` | Leads with the clock and leaves room for photos and information. Recommended. |
| **Home Display Remote** | `home-display-remote` | Leads with controlling displays from a phone. |
| **Spare Device Display** | `spare-device-display` | Says what happens to the old device. |
| **Clock & Photo Display** | `clock-photo-display` | Makes the first two modes explicit. |
| **Room Info Display** | `room-info-display` | Fits if widgets and transport become the main draw. |

These are working names. Check the chosen slug under the owner’s GitHub account and check public naming if the project later needs a published brand.

## Open decisions for the next session

- Confirm the name and repository URL, if created, and identify the oldest target phone or tablet and its OS version.
- Once authenticated reads and writes work, measure live update latency and compute usage with one or two screens before adopting Neon Realtime or setting a polling interval.
- Choose the weather provider, calendar integration, aircraft provider, and native target hardware when those milestones start.
