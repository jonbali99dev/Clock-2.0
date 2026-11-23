# Clock 2.0 · Room Clock & Display

Turn a spare phone or tablet into a clock, photo frame, and bedside display. Edit it from a separate browser and refresh the display to apply saved changes.

## Start here in the next session

Last updated 23 November 2026. The latest verified feature release is the overhead-flight preview and display controls in PR #23, merged as `ba445e3`. Vercel production was verified serving that feature release before this handoff update. Check GitHub `main` and the current Vercel production deployment at the start of each session. Treat **Open work** as background and wait for the owner's next request before making product changes. [PR #23](https://github.com/jonbali99dev/Clock-2.0/pull/23) · [Verified feature deployment](https://vercel.com/slurps-up/clock-2.0/Hr1QwYAaQzZ5ESSvehV1NeMUKwv9)

- **GitHub** · Private repository `jonbali99dev/Clock-2.0`, production branch `main`. [Repository](https://github.com/jonbali99dev/Clock-2.0)
- **Vercel** · Project `clock-2.0` in the `slurps-up` team. Keep the default Vercel domain and Hobby hosting for this personal project. [Live controller](https://clock-20.vercel.app/control) · [Vercel project](https://vercel.com/slurps-up/clock-2.0)
- **Neon** · Existing project `Clock-2.0`, ID `delicate-paper-48783765`, in AWS Southeast Asia (Singapore). The production branch is `production` (`br-steep-tooth-azf0d1b6`). The isolated development branch is `clock-instances-dev` (`br-holy-sea-azr5xm08`). Both have been used for database, Auth, and private object storage. Confirm current access and settings before provisioning anything. [Neon project](https://console.neon.tech/app/projects/delicate-paper-48783765)
- Use the existing GitHub, Vercel, and Neon projects on their free plans. Keep the default Vercel domain and the current refresh-only settings flow. Leave the owner's separate Supabase projects `quiznight-platform` and `Overhead` alone. Clock 2.0 uses the same public ADS-B provider as Overhead.

## What is live

### Controller and saved displays

- Sign in or create an account at `/control` using Neon Managed Better Auth. Use the same account in the controller browser and on each display device. The site and sign-in page are publicly reachable. Access to a saved clock and its photos requires its owning account.
- Select a clock from the controller dropdown. Each account can create up to 10. Each clock gets a globally unique URL at `/display/<slug>`, derived from its original name. Renaming preserves the URL. Duplicate names within an account are rejected, and deleting a clock frees a slot.
- Save settings explicitly, then refresh or reopen the display. Settings load on refresh, with no settings polling or push. The display stays free of an edit link.
- To claim a clock made before accounts were added, use **From this browser** while signed in on the original controller browser. Moving it gives it an account-only named URL and retires the previous link. For a browser-only clock, use `/control?local=1` and `/display`.
- The editor has a live preview, enable switches, collapsible feature sections, and **Collapse all**. **Edit timing** opens a compact picker for start, end, and weekdays. Scheduling uses the display device's local time. Matching start and end times mean all day on the selected days. An overnight period uses the weekday on which it starts.
- Live Preview starts in locked 16:9 landscape and can switch to locked 9:16 portrait. **Developer mode** beside the live preview can force Weather, alarm Transit, or the Departure widget with the current configuration. Choose which transit setup to preview when multiple are configured. **Test alarm** plays a preview of a configured alarm and its sound. **Show flight preview** opens the aircraft alert with editable sample data in either preview orientation. Preview switches and sample values stay in the editor. Save actual feature settings to apply them on the display after refresh.
- **Widget appearance** controls the fill colour, opacity, blur, text colour, and text size shared by Weather and both transit views. An example card updates as you edit. Times and countdowns stay white.

### Display and gestures

- The clock uses the device's time. It supports 12/24-hour formats, optional date and seconds, three layouts, colour presets and custom colours, adjustable size and position, and text shadows. **Clock without photos** can use separate layout, size, and position settings whenever photos are absent.
- Use **Fullscreen** where Chrome supports it. The manifest supports opening from the Home Screen on compatible devices. The **Display gesture cheat sheet** is in the controller.
- The display uses matching left and right margins based on the larger device safe-area inset. Departure cards stack when space is too narrow for two columns, keeping the departure time and AM/PM together.
- While Weather is open, the clock scales down if needed to fit beside or above the forecast. It returns to the configured size when Weather closes.

| Gesture | What it does |
| --- | --- |
| Double-tap the clock | Enter OLED standby. A small dim clock moves clockwise to a different corner every 30 minutes on a black screen. Double-tap anywhere on the standby screen to return. If the browser exited fullscreen during standby, the display requests it again. |
| Double-tap the date or forecast | Open or close Weather when configured. The date stays visible. |
| Triple-tap the date | Refresh the display and load saved settings when the date is visible. |
| Triple-tap the clock | Toggle display dimming. The override clears on refresh or when the timed schedule changes state. |
| Triple-tap elsewhere | Show or hide the enabled photo carousel, including outside its scheduled hours. A hidden carousel returns at the next full rotation during active hours. Manual visibility resets when the schedule changes or on refresh. |

- **Timed dimmer** is an opt-in daily schedule with adjustable intensity. It starts with a 22:00–07:00 schedule and 30% intensity when enabled. This dims page content. Device hardware controls actual brightness.
- The visible display requests Screen Wake Lock, retries after refusal or release, and keeps requesting it in OLED standby. If the browser cannot grant it, **Tap to try keep awake** starts a tiny silent video as a best-effort fallback. Playback stops when native wake lock returns or the tab is hidden. Power saving and screen locking can still suspend the display. [Screen Wake Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API)

### Photos, alarms, weather, and flights

- **Photos** · Select multiple JPEG, PNG, or WebP files at once, up to 12 per clock. Configure order, rotation interval, fit, dimming, active hours, and instant, fade, slide, or zoom transitions. The motion option can enable transitions with Reduce Motion set. New uploads are resized to at most 1,600 pixels on the long edge and encoded as WebP. Images live in a private `clock-photos` bucket with time-limited signed reads. **Remove** deletes the stored object and its metadata. An open display picks up photo changes on refresh.
- **Alarms** · Up to 20 per clock, with individual switches, labels, weekdays or exact dates, and snooze from 0 to 60 minutes. The active alarm fills the display with a dimmed backdrop, animated time, and Snooze and Stop controls. The next enabled alarm appears below the date within eight hours. An active snooze shows its end time and a cancel control. Alarms still run while the page is open in OLED standby.
- **Alarm brightness** · A ringing alarm temporarily lifts dimming until 30 minutes have elapsed or the scheduled dim period ends, whichever comes first.
- **Alarm audio** · Select or preview Classic, Classic phone ring, High-intensity buzzer, Rapid buzzer, Chime, Bell, or Pulse in the editor. A tap on the display or Fullscreen primes audio quietly. **Play alarm** appears on the ringing screen if Chrome blocks playback. For a silent device, confirm site sound permission, tab mute, and the selected physical audio output. A speaker fault was confirmed on one device. Keep the display open and awake for web alarms.
- **Classic phone ring** uses knufds’s CC0 recording from the Ringtones – Classic phones pack. The app uses a trimmed, volume-adjusted WAV. [Freesound recording and license](https://freesound.org/people/knufds/sounds/345805/)
- **Weather** · Choose a city, units, and a left or right panel. Open it by gesture, on selected hours, when a linked alarm rings or stops, or in combination. Compact translucent cards sit in a landscape side column or at the bottom in portrait. Conditions, peak rain probability, and rain windows share one line. Highs, lows, peak UV, and optional clothing tips fill the other cards. Weather and Transit share the same card borders and widget appearance settings. Forecast data comes from Open-Meteo and its credit is in the controller. [Open-Meteo](https://open-meteo.com/)
- **Overhead flights** · Opt-in. Choose display-site coordinates, an active period, pass radius, and alert duration. The display checks fresh ADS-B data about every 15 seconds while visible and active, with backoff on failure. The fullscreen alert puts the airline above a large **To** or **From** headline when the display is near one route endpoint. It shows both endpoints when the local one is unclear and uses the flight identifier when the route is unavailable. A small plane crosses the top 10% of the screen during the alert. The flight code, aircraft model, altitude, and closest pass appear below the headline, and the airline logo appears when available. **Flight alert size** scales the alert and updates the editor preview. Routes are estimates from adsb.lol or the nearby-airport fallback from ADSBDB. Use **Show on the flight alert** to choose the visible details. The default is 90 seconds after the estimated pass. OLED standby pauses checks. Alarms take priority. In Controls, open **Developer mode → Show flight preview** next to Live Preview to try the same layout with editable callsign, aircraft code, route, direction, altitude, and distance. Coverage depends on the feed. [adsb.lol](https://adsb.lol/) · [Overhead reference project](https://github.com/jonbali99dev/Overhead)
- **Transit after alarm** · Create separate transit setups and link each to one or more alarms. Each setup has a NSW stop or station, up to four bus or rail codes, an optional destination filter, and a walk time and display duration. Select routes seen in the upcoming timetable or enter short codes such as `333, T1, M1`. A setup tied to a specific alarm takes priority over a fallback setup with no selected alarms. The display checks departures at alarm time and shows them under the date after dismissal, in simplified cards with a departure countdown, the route, walking time, and the estimated departure time. Route and walking time are on the top left, departure time is below, and a large white countdown is on the right. A filled red tag marks early or late changes. Both transit views show the next two departures across the selected codes, and optional prep time skips departures that are too soon. Departures refresh about once per minute while visible. [Transport for NSW Trip Planner APIs](https://opendata.transport.nsw.gov.au/data/dataset/trip-planner-apis)
- **Departure widget** · Show up to two bus or rail routes from one stop in side-by-side cards beneath the date or next alarm status. Cards use the same layout as alarm-triggered transit. Set an optional walking time to show beside the route. Choose **Always** or **Active hours**. Alarm-triggered transit replaces the widget while active.

## Development and releases

Use Node.js 24 or later. Run `npm ci`, `npm test`, and `npm run build`. Use `npm run dev` for the local React, TypeScript, and Vite app. Vite also mounts the TypeScript API handlers in development.

| Area | Entry points |
| --- | --- |
| Routes, sign-in, clock selection, and editor | `src/main.tsx`, `src/account.tsx`, `src/editor.tsx`, `src/schedule-controls.tsx` |
| Display, settings defaults, and gestures | `src/display-stage.tsx`, `src/clock-view.tsx`, `src/clock.ts`, `src/display-gestures.ts` |
| Alarms, standby, and keep-awake | `src/alarm-runtime.ts`, `src/standby.tsx`, `src/wake-lock.ts`, `public/sounds/`, `public/media/` |
| Weather cards and shared appearance | `api/weather.ts`, `src/weather-display.tsx`, `src/rain.ts`, `src/widget-appearance.ts`, `src/style.css` |
| Transit | `api/transit.ts`, `server/transit.ts`, `src/transit.ts`, `src/transit-controls.tsx`, `src/transit-display.tsx` |
| Overhead flights and preview | `api/flights.ts`, `src/flights.ts`, `src/flight-display.tsx`, `src/flight-controls.tsx`, `src/flight-preview-controls.tsx`, `src/clock-preview.tsx` |
| Account ownership, legacy migration, and photos | `api/auth.ts`, `api/clocks.ts`, `api/instances.ts`, `server/`, `migrations/` |

- For authenticated local development, copy `.env.example` to `.env.local` with development-branch values. Use a pooled `DATABASE_URL`, the development `NEON_AUTH_URL`, a matching `CLOCK_APP_ORIGIN`, and branch-scoped `CLOCK_S3_*` configuration. Keep credentials server-side and out of Git and previews. Apply the migrations in order when setting up a fresh branch. The existing development and production branches already have both migrations.
- Vercel Production already has the sensitive server-side `CLOCK_TFNSW_API_KEY` for the Transport for NSW Trip Planner APIs. Keep it in the existing project. For local live transit, use a key in `.env.local`. Changes to the production value take effect on redeploy.
- Branch from current `main`, test with synthetic clocks, images, and accounts on the development branch, then use a pull request. Apply compatible schema changes separately before builds that depend on them. Preserve per-clock ownership checks, input validation, settings revisions, and defaults for older saved settings.
- Verify the affected controller and display flows in Chromium, including touch when gestures change. Verify Vercel production serves the merged commit at the public URL. Git usually triggers the production build. For PR #8, the Git preview built but production needed an explicit Vercel deployment from the merged `main` commit.
## Recent releases and verification

- PRs #10–#17 added refresh and dimmer gestures, Sydney transit and alarm links, Developer mode, the scheduled Departure widget, fixed-aspect previews, fullscreen carousel reveal, and OLED fullscreen recovery. PRs #18–#23 refined transit readability, added prep time and alarm brightness, flattened Controls, added shared widget styling and its inline example, fixed notch padding and Weather overlap, and added the configurable aircraft preview. [Merged pull requests](https://github.com/jonbali99dev/Clock-2.0/pulls?q=is%3Apr+is%3Amerged)
- At `ba445e3`, 29 repository tests and the production build passed. Chromium verified both preview orientations, editable sample flights, and saved flight-field choices applied after refresh on the production build using synthetic accounts and flight responses. It also covered transit schedules and prep time, alarm brightness and test audio, widget appearance, touch gestures, and clock fitting with simulated iPhone 15 insets.
- Live Transport for NSW verification returned bus routes `304` and `352` and rail route `T8` using the production key. The owner reported that their overnight alarm, timings, and date worked. The latest notch, rotation, and fullscreen fixes were verified in Chromium with simulated phone geometry.

## Open work

The current account-based display flow serves the project today. Further work should follow the owner's next request. The original instructions remain available in Git history. [Original project scope](https://github.com/jonbali99dev/Clock-2.0/blob/765e86ee83d3c90a6e27829775b626119be7a2e1/README.md)

- Still to validate on target hardware · On the owner’s iPhone 15, rotate both ways with Weather and transit visible and a large **Clock without photos** layout. Check notch clearance, one-line departure times, and fullscreen recovery from OLED standby. Also check older Android and Apple devices, Home Screen behaviour, repeated overnight wake-lock and alarm reliability, and Wi-Fi recovery. The Home Screen manifest exists. A service-worker offline app shell is future work.
- Possible account and display work · One-time pairing codes, device-scoped credentials and revocation, last-seen and settings acknowledgments, per-account albums, and automated app refresh. Keep the current refresh-only settings flow unless the owner asks to change it.
- Possible information features · A read-only calendar with optional title privacy, additional widgets, and opt-in push notifications. [Apple Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
- Possible native work · Android exact alarms and lock-screen behavior, or AlarmKit on supported Apple hardware. Native work is the path for a locked or suspended device to ring reliably. [Android alarm scheduling](https://developer.android.com/develop/background-work/services/alarms) · [AlarmKit](https://developer.apple.com/videos/play/wwdc2025/230/)
