# Punchly release notes

See the [developer changelog](docs/developer-changelog/README.md) for implementation history, commit diffs, and code references from v0 onward.

## v45

- Work half of a half-day leave. Choose Half day, then set the other half as leave. Balances, Statistics, History, and exports count both halves.
- Search and select text in PDF timesheets.
- Undo a History deletion for 12 seconds, delete leftover drafts, and page through long histories 100 records at a time.
- Change the folder-backup password without reconnecting the folder. A failed folder backup no longer leaves an empty file.
- Turn off website traffic measurement in About & help.
- Keep an open shift going past midnight until 5:00 AM, even when the overtime was not planned.
- Show days off as Day off in Dates and leave them out of Unpunched dates. Days before your first record no longer count as missed.
- Stop Alt with the number pad, or Alt with a number while typing, from recording a punch. Now is refused on past dates.
- Refresh Today when another tab changes the same day, and show errors immediately while Undo is available.
- Limit dates to 2000 onward so a mistyped year cannot freeze History or Statistics.
- Send punch-out reminders for overnight shifts that end on a day off, and count leave on a holiday as a holiday in Statistics and PDFs.
- Store saved days once by removing drafts that only repeat them.
- Keep the Holidays list below the day and leave controls in Dates, and correct the 2027 dates for Bakrid and Krishna Jayanti.

## v44

- Show setup on a clean installation and after Reset. Wait for folder disconnection and erase pending recovery data during Reset.
- Protect in-progress punches when merging backups. Check compact backups against the restore size limit before saving.
- Keep Undo available for its original 12 seconds when a status message arrives. Detect same-version updates by build ID.

- Keep punch Undo available when switching app tabs during the 12-second undo window, including on mobile.
- Produce sharper A4 PDF timesheets with a dedicated profile and filter summary page, an employee ID header on every page, numbered footers, and leave category codes.
- Show saved data and site storage estimates in Data & backups. About & help shows the device and foreground session estimates for memory and main-thread activity.
- Add Times New Roman and Calibri to Appearance. Use Fredoka at regular width and weight 300, lighten its headings and controls on mobile and desktop, and use Sora at weight 200 for body text.
- Group AMOLED Lavender, formerly AMOLED Black, with the new blue, teal, rose, amber, and silver AMOLED themes.
- Use Times New Roman for Excel and as the preferred font for PDF and PNG reports. Open the export dialog directly from filtered History.
- Start new years with six days each of casual and sick leave. Carry forward unused earned leave and retain prior years’ quotas and records.
- Use the original clock-only artwork for the installed app and show last week’s time card below the current week.
- Display the morning punch time in the Android mini timer notification.
- Give the desktop mini timer the Punchly clock icon in its panel and floating page.
- Remove Zodiak from Appearance and switch saved selections to the packaged default font.
- Version the Excel worker and its dependencies by content, and bundle release highlights for the five most recent versions.

## v43

- Choose a report format in an animated export dialog, then download the finished file or send it to the system share sheet on supported devices.
- Show a themed progress bar with a percentage while files are prepared. Keep larger reports responsive by processing records in batches and building Excel workbooks in a worker when available.
- Include unpunched workdays in PDF timesheets and color-code leave, target met, incomplete shifts, late entries, overtime, long lunches, and holidays.
- Offer password protection from **Export backup**. Backup reminders and reset use the same export flow.
- Add Itim, Mali, Delius, Handlee, Fredoka, Sora, and Zodiak. Move saved selections for retired fonts to the packaged default.
- Animate Material Symbols on mouse, keyboard, and touch interactions, and show Coming soon in Settings → What’s New.
- Match the floating and in-app mini timer to the app font, theme, and reduced-motion-aware animations.
- Add New Year’s Day Punch artwork that changes with the time of day.
- Add a Windows 11 tester launcher for local previews, configuration, and npm checks.

## v42

- Apply late-entry cutoff changes to History and its exports, and keep the current History date range when the cutoff changes.
- Add Geist as an offline app font in Settings → Appearance.
- Give Inter more compact desktop typography.
- Preview packaged app defaults and sounds together before a release.
- Keep the mobile More menu tappable after a punch and dismiss the punch toast when switching tabs.
- Use a dark Android launch background and open the cached app without waiting for an update check.
- Apply the saved theme from Punchly’s first frame and start checking for app updates after the screen opens.
- Use the glowing Momo Signature logo on the startup, welcome, and About screens, with a static version for Android’s launch splash.
- Preview theme choices live during setup, animate setup steps with reduced-motion support, and use the signature logo in the main header.
- Rename the sound control to SFX volume.
- Replace the browser’s mobile tap flash with Punchly’s own control states, animate the More menu icon and checkboxes, and add a speaker icon beside SFX volume.
- Match the in-app neon logo and clock to the selected theme, remove the setup heading’s focus outline, and animate the Default workdays tiles.
- Show a theme-colored Cloud Loader during page startup, with a static version for reduced motion.

## v41

- Highlight the update-ready notice in neon green above the mobile navigation and on desktop.
- Enter optional casual, sick, and earned leave quotas for the current year during setup. Dates and Stats point to the Settings controls for future edits.
- Filter full-day records in History by a configurable Late entry cutoff. The default is 9:30 AM.
- Use seasonal UI sounds on Christmas Day and New Year’s Day. Add a folder for New Year artwork.
- Centralize UI sound choices in a maintainer-editable config with per-event and seasonal overrides.

## v40

- Allow quarter-day earned-leave quotas, including 1.25 days.
- Run local previews on a fresh port and let successful non-Punchly pages load on localhost when a port is reused.

## v39

- Ask before reloading into an update, check a small version file every 15 minutes while open, and show only the new version’s highlights.
- Animate desktop Settings panels and add six themes inspired by Sanzō Wada’s color studies. Add birthday greetings and time-of-day birthday artwork support for the Punch screen.
- Request persistent storage from Data & backups. Add password-encrypted backups and weekly backups to a folder in supported desktop browsers.
- Keep the Work this holiday choice when reopening a past shift without any punches.
- Add full-day and half-day leave, quota overage labels, and comp-off credits that use work targets and carry forward with optional expiry.
- Export named holidays and reserved leave by default, with recurring weekend holidays as an optional addition.
- Encrypt scheduled folder backups on request and retain the eight newest managed files. Recognize leap-day birthdays on February 28 in non-leap years.
- Reuse scenery in empty History and Statistics views, and show the upcoming features list in Help.
- Check drafts and attendance records before saving. Include leave type and duration in CSV and Excel and track edits to both in the change log. Give half-day leave its own attendance category.
- Warn when the approved calendar for the upcoming year is missing or a movable festival date needs review. Retry incomplete public analytics sooner.

## v38

- Show the previous and new release highlights after updating, with options to read the full notes on GitHub or continue to Punchly.
- Use a round logo for browser tabs and installed desktop shortcuts.
- Add time-of-day holiday backgrounds and named asset folders. Includes Christmas and weekend scenes.
- Treat selected Sundays as workdays across Punch, Today, Dates, Statistics, and exports while keeping named holidays and explicit leave.
- Document every Settings section in the GitHub wiki and show aggregate Cloudflare traffic on the repository.
- Expand the community traffic card with daily and hourly trends and device, browser, OS, country, and referrer groups.
- Add desktop Settings navigation, request persistent browser storage, and show file details and conflicts before a backup import.
- Recalculate timers and reminders from the current clock when Punchly returns from the background.

## v37

- Show named holidays and regular Sunday and first/third Saturday holidays in Today and Punch. Starting a shift on those days requires choosing to work.
- Add the selected year's holiday and optional-leave lists to Dates, with the PNG download below the lists.
- Start the Android timer from Punch and display it in system notifications. Tapping the notification opens Punch.
- Animate views, dialogs, and controls while respecting reduced-motion preferences.
- Use day-month-year dates in the holiday file and show weekdays in Dates and the holiday PNG.
- Show only the displayed month's attendance colors in Compact mode and add a local date preview command.

## v36

- Verify backup and settings imports before clearing recovery data, resolve record ID collisions during merges, and recalculate completed daily totals from saved punches.
- Protect Today from stale edits in another tab, use local dates for legacy records, and speed up repeated History lookups.
- Store profile photos as small JPEG thumbnails and move existing Satoshi preferences to the bundled Inter font.
- Keep a bundled holiday calendar available offline, isolate the hosted traffic beacon, and pin GitHub Actions to commit SHAs.
- Limit JSON imports to 10 MB, give browser downloads more time to start, and label timesheets as self-reported records.

## v35

- Added inclusive custom dates to record exports and a PNG holiday calendar for the year shown in Dates.
- Added a year-specific holiday feed with optional leave, approval details, and offline fallback.
- Added a mobile mini timer and opt-in Android timer, target-out and overtime notifications.
- Added the Cloudflare page-view beacon on GitHub Pages and a public traffic panel backed by an aggregate-only Worker.

## v34

- Added custom start and end dates to Statistics. Both dates count, and the comparison uses the preceding period of the same length.
- Repaired the Project checks workflow so GitHub can run it after the Dependabot merges.

## v33

- Added immediate punch undo, including reopening an accidental checkout, and a short guard against double taps.
- Redesigned Statistics around full calendar periods with comparisons, an attendance breakdown, and work insights based on completed shifts. PNG charts use the same period aggregation. Dates marks unscheduled Sundays as holidays when they have no punches and shows a compact selected date on mobile.
- Added mini timer settings for always-on-top and opacity, shift status, an overtime counter, and a shortcut back to Punch. Always on top moves the open timer immediately.
- Kept desktop tabs visible while scrolling and limited mini timer controls to the desktop layout.
- Put profile and export details in the Excel Timesheet header and kept the optional Change log as its own sheet. Added a weekly backup reminder and typed and final confirmations before resetting Punchly.
- Limited What’s New to the latest five versions.

## v32

- Added a setup completion screen, safer profile-image limits, and more efficient history and calendar updates.
- Added reproducible release assets, dependency integrity checks, link checks, and a retained previous offline cache.

## v31

- Added backup validation, duplicate-date warnings, recovery diagnostics, quota handling, and the last backup export time.
- Added report round-trip and reminder tests, and changed theme previews to vector color strips.

## v30

- Added miniature theme previews, expanded About and privacy information, and a live mini timer countdown.
- Exports use saved profile details when available, label user notes, and include the version, export type, and date in filenames.

## v29

- Choose whether reports include change logs and recorded timestamps; full backups still retain them.
- Matched the Data & backups privacy reminder to the welcome screen.

## v28

- Streamlined mobile History records and added an invite shortcut to the header.

## v27

- Minimum lunch deduction is enabled by default and can be changed during setup.
- Updated the welcome screen and added an option to share the Punchly install link.

## v26

- Added an optional minimum lunch deduction for full days, including skipped lunch. Longer breaks deduct their full duration.
- Saved shifts retain their original lunch calculation, and spreadsheet exports include the deducted lunch time.

## v25

- New setups start in Compact mode, which keeps the Punch artwork.
- Removed the dial legends and added a disclosure arrow to Shift details.
- The offline setup step always shows an install button, with a hosted app fallback for local copies.

## v24

- First-time setup shows the Punchly title, offers offline installation first, identifies backups as `.json` files, and asks for confirmation before skipping.
- Choose full day, half day, leave, or holiday before the day’s first punch. The prompt also recognizes scheduled Saturday holidays.
- Sound effects are louder at the same volume setting.
- Punchly uses the Apache License 2.0.

## v23

- Added the UISFX `zen` pack for punch confirmations, saves, and other key actions. Appearance adds volume and optional typing sounds.

## v22

- Added a first-run welcome and guidance on local storage and backups.
- Light and dark themes are grouped. New themes include Champagne, Lavender, and Forest.
- A new profile can use the device model as its name when available.

## v21

- Tap the calendar heading to pick a year and month.
- Punch sounds vary by time of day. Change logs are displayed in History.

## Older releases

### v20

- Added first-time setup and made a 12-hour clock the default for new profiles.
- Added a single month and year picker. Compact Punch focuses on recorded times.

### v19

- Jump to any month in Dates, look ahead at holidays, and reserve leave in advance.
- Save employee details and review them before exporting. Compact mode has a tighter layout.
- Playpen Sans, Nunito, and Comic Neue are available offline.

### v18

- The Punch background shows a countryside landscape from sunrise to night.
- The mobile navigation bar and More menu follow the selected theme.

### v17

- National holidays and days marked Holiday get a festive scene.

### v14–v16

- The Punch dial marks planned and recorded punches and shows estimated checkout.
- India’s national holidays appear automatically with notes. Week shows a single editable time card.
- Punch icons show the next action, and backup icons indicate whether data is being exported or imported.

### Early version history

The first beta and alpha commits carry no version numbers, and several later versions have no separate Git snapshot. This history covers v0–v14 using the version markers, notes, and features recorded in the repository.

| Version | Changes | Record |
| --- | --- | --- |
| v0–v3 | The early builds went from a standalone Time Card Calculator with daily punch, weekly report, and monthly record tools to the first Punchly `index.html` with a four-punch tracker, charts, and exports. Individual version numbers for these builds are unverified. | [Initial beta](https://github.com/Arvind595/Punchly/commit/1c851ac05ef48843cc4b067696916c4963023a89), [first alpha](https://github.com/Arvind595/Punchly/commit/fce2952d35a18085f786951d59e5ff59ab1f0186) |
| v4 | Brought daily and weekly tracking into `index.html`. Added half-day and leave or holiday logging, JSON backups, reminders, compact and AMOLED settings, and offline installation. | [Alpha 2](https://github.com/Arvind595/Punchly/commit/6f08ba65687b1ca3aa093c5012f47e7f52d361b8) |
| v5 | Improved startup recovery and offline updates. Added developer and support details in Settings. | [v5 commit](https://github.com/Arvind595/Punchly/commit/9a318f36e03ab80b8f610c201f4612f91efc11cd) |
| v6 | Streamlined the mobile Today view, weekly report controls, and collapsible Settings sections. | [v6 commit](https://github.com/Arvind595/Punchly/commit/1f2e5364ad153f5e4d5549e427852424386fb1ce) |
| v7 | Added a weekly time card populated from daily shifts, a seven-day Quick Log, and overnight clock-out handling. | [v7 commit](https://github.com/Arvind595/Punchly/commit/bee0e32a785969795c2d36915fdde5e503c1db55) |
| v8 | Added the monthly attendance calendar, record search, leave and holiday totals, mobile haptics, and the desktop mini timer. | [v8 commit](https://github.com/Arvind595/Punchly/commit/791a90f82a3da134db4a05d143c7fae5cde0b4ba) |
| v9–v10 | By v10, Punch could save one punch at a time and resume the shift later. History gained record filters, Stats and Export became separate tabs, and the first and third Saturdays became scheduled holidays. | [v10 snapshot](https://github.com/Arvind595/Punchly/commit/ffc86462836439fcc1faee5b19b71ac55158a9dc) |
| v11 | The v12 guide identifies v11 as the start of recording when punches and edits were made. The surviving v12 code includes the change log and export timestamps. | [Historical guide](https://github.com/Arvind595/Punchly/blob/c9ff67159f10b34eb5105abee0b07f901485a5ce/README.md#record-a-shift) |
| v12 | Added illustrated avatars, profile photo cropping, profile deletion and app reset with a backup option, settings export, and in-app help. | [v12 commit](https://github.com/Arvind595/Punchly/commit/c9ff67159f10b34eb5105abee0b07f901485a5ce) |
| v13 | Individual changes for this version are unverified in the surviving history. | [Commit history](https://github.com/Arvind595/Punchly/commits/main/) |
| v14 | The Punch dial showed planned and recorded punches as well as the estimated checkout. The archived notes cover the dial changes across v14–v16. | [Archived release notes](https://github.com/Arvind595/Punchly/blob/73164717076339aa4a8ed71ebfd0ac7b0f1345c5/index.html#L391-L396) |

[View the full commit history on GitHub](https://github.com/Arvind595/Punchly/commits/main/)
