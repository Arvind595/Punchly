# Punchly

<img src="assets/punchly-neon.svg" width="286" alt="Punchly clock and neon wordmark">

Punchly is a private time tracker for daily punches, weekly hours, and monthly attendance. It runs in your browser with no account.

[Open Punchly](https://arvind595.github.io/Punchly/) · [What’s new](CHANGELOG.md) · [Settings wiki](https://github.com/Arvind595/Punchly/wiki/Settings) · [Version history](#version-history) · [Developer changelog](docs/developer-changelog/README.md) · [Maintainer handoff](docs/HANDOFF.md) · [Apache License 2.0](LICENSE)

[![Punchly traffic over the last seven days](https://punchly-traffic.punchly-traffic.workers.dev/badge.svg)](https://punchly-traffic.punchly-traffic.workers.dev/stats)

[![Explore the interactive Punchly repository map](overview/preview.svg)](https://arvind595.github.io/Punchly/overview/)

[Explore the repository map](https://arvind595.github.io/Punchly/overview/) · [Open in GitDiagram](https://gitdiagram.com/arvind595/punchly)

Search by feature or filename, select a card to trace code references, or use ↗ to open the source on GitHub. The Punchly map refreshes from the published files on each visit.

## How to use

### Set up Punchly

- Choose **Get started** on the welcome screen. The nine steps cover offline installation, importing a `.json` backup, clock format, theme, profile, daily work target, lunch limit, yearly leave quotas, and notification permissions. Casual and sick leave each default to six days per year. Update the earned-leave quota in **Settings → Tracking defaults**.
- Choose **Install Punchly** to open your browser’s install prompt or see the browser menu instructions. From a local HTML file, the button opens the hosted app in a new tab. You can continue setup in the browser and install later from **Settings → Install & shortcuts**.
- Confirm **Skip setup** to keep the defaults or your imported preferences. You can configure the app manually in **Settings**. If you leave the display name blank, Punchly uses the available device model or a general device label.

### Record a shift

1. Open **Punch** and tap the dial. Before the day’s first punch, choose **Full day** or **Half day** and confirm to punch in. Named holidays and the first and third Saturdays appear as holidays in **Today** and **Punch**. Sunday also appears as a holiday unless selected in **Default workdays**. Choose **Work this holiday** to start recording a shift on a holiday.
2. Return to the dial for each remaining punch. Full days use morning in, lunch out, lunch return, and evening out. Use **Punch out without lunch** if you skipped your break. Half days use two punches and half the daily work target. To combine half a day of work with half-day leave, choose **Half day** and set **Other half of the day** to a leave category. Each punch saves locally, and the final punch saves the shift to **History**. Choose **Undo** within 12 seconds to reverse a punch, including checkout.
3. Open **Today** to enter or correct punches, change the day type, or edit notes. The work target excludes lunch. The lunch limit defaults to 45 minutes and drives the checkout estimate and long-break warning. For overnight work, use the shift’s start date. Punch can resume an unfinished shift until 5:00 AM the next day, or for up to 24 hours if its target ends after midnight.
4. On desktop, **Alt + 1** through **Alt + 4** enter punches. The desktop mini timer shows elapsed work, estimated checkout, and a live countdown or overtime counter in the selected theme. Desktop Settings has controls for opacity and an always-on-top window on browsers with Document Picture-in-Picture support.

### Review attendance and export

- **Week** shows shifts and drafts for the current week and the previous Monday through Sunday, with a worked total for each card. Use **Edit** on an entry or **Log** on an empty date.
- **Dates** shows a monthly attendance calendar. Tap the month heading to choose a year and month. Expand **Holidays** below the selected day for the displayed year’s dates, weekdays, and optional leave. Compact mode shows the legend colors used in the displayed month. You can also reserve, update, or cancel future leave.
- **History** can search dates and notes and filter leave, holidays, incomplete shifts, late entries, overtime, long lunches, and unpunched dates. **Late entry** shows full days with a first punch after the current cutoff, which defaults to 9:30 AM. To change it, open **Settings → Tracking defaults**. Long lists show 100 records at a time, and **Undo** restores a deleted record for 12 seconds. Expand a record’s **Change log** to see when punches or other details were entered or edited. **Stats** shows worked-hour charts, an attendance breakdown, previous-period comparisons, and work insights. Choose **Custom dates**, enter **From** and **To**, and select **Apply dates** to review an exact period.
- **Export** offers PDF timesheets, PNG charts, Excel, and CSV. Reports include the export time, app version, and saved profile details. If the profile has no name or uses an automatic device name, Punchly asks for a name and saves it for later exports. Filenames include the app version, export type, and local date. The **Include change logs** checkbox controls change history and recorded timestamps in reports; PNG stores them in image metadata. Excel uses native date cells and, when enabled, a separate **Change log** sheet. Full backups always include change logs.
- Choose **Export file** or use the download icon in **History** to export its filtered rows. In the format dialog, you can include change logs and then choose **Download locally** or **Share with an app**. **Custom dates** include both endpoints. PDF timesheets from the Export page include unpunched workdays in the selected range. In **Dates**, you can export a PNG of the displayed year’s holiday calendar with its approval details and optional leave. [Holiday calendar format](docs/HOLIDAYS.md)
- **PDF timesheets** have searchable text. They start with an A4 summary page containing your profile details, the selected filter, and totals. The remaining pages list the shifts, with numbered footers and your employee ID in the top-right header of every page when it is saved in your profile. Leave codes are **CL** for casual leave, **SL** for sick leave, **EL** for earned leave, **CM** for comp-off, and **NA** for uncategorized leave.

### Customize Punchly

- **Appearance** includes light and dark themes with vector color previews, font choices, Compact mode, mobile haptics, and in-app sound. New setups start in Compact mode with the Punch artwork visible. Use **Show shift details** in Today to expand the form. Audio defaults to 70%, and typing sounds are optional. The app uses seasonal sound cues on December 25 and January 1 in your local timezone. [Settings guide](docs/SETTINGS.md#appearance)
- **Profile** stores your display name, employee ID, employee email, role, department, and avatar or cropped local photo.
- **Android mini timer** shows the morning punch, shift status, and target out in the notification panel. Choose **Show timer in notifications** on Punch and allow notifications when prompted. Tap the notification to return to Punch. The timer refreshes while Android lets the browser run.
- **Tracking defaults** controls the daily target, lunch limit, workdays, clock format, and default date range. By default, full days require a minimum lunch deduction: a shorter or skipped lunch deducts the configured limit, while a longer lunch deducts its full duration. You can turn this option off in setup or settings. Half days are unaffected. Existing completed shifts retain their saved calculation; the setting applies to current unfinished and new shifts. While a shift is in progress, the unused portion of the minimum is reserved from worked time. **Reminders** can prompt you to punch or tell you when you meet the target while Punchly is open. Device alerts require browser permission.
- Open **?** for help or use **Settings → Developer & Support** to report an issue, request a feature, or share the Punchly install link. Device details are optional in the email draft.

## Data and backups

Punchly stores records and settings in this browser. They stay on this device unless you export and transfer a backup. Clearing browser data can remove them.

The GitHub Pages site uses an isolated Cloudflare Web Analytics frame to measure public site traffic. Turn it off for your browser in **Settings → About & help → Website traffic**. [Website traffic and deployment](docs/WEB-ANALYTICS.md)

- **Settings → Data & backups → Export backup** offers password protection for the `.json` file containing records, drafts, change logs, and preferences. Keep the password for restore. Punchly shows a weekly reminder in the open app when there are records to back up.
- In supported desktop browsers, **Weekly folder backup** can also encrypt files with a password you can change later, and keeps the eight most recent backups it manages in the chosen folder while Punchly is open. Verify the backup in your chosen location before resetting Punchly.
- If damaged data or an interrupted import is detected, **Data & backups** offers recovery diagnostics and a download of the original stored data.
- **Settings → Data & backups → Storage usage** shows the size of Punchly’s saved browser data and a separate estimate for the site, which can include cached offline files. Downloaded files and folder backups are outside these measurements. [Storage and backup settings](docs/SETTINGS.md#data-and-backups)
- **Export settings** saves your preferences and profile without shift records. **Import backup** reads either kind of Punchly file. For a full backup, **Merge** adds entries and **Replace** restores the backup’s data and preferences.
- Imports validate the backup and flag duplicate attendance dates. Merge keeps local shifts and drafts on overlapping dates. Replace creates a temporary recovery copy before changing data. An import cannot proceed if the browser cannot store that recovery copy.
- **Delete profile** removes saved profile details and its picture. **Reset Punchly** clears the app’s local data after you type `CONFIRM` and choose **Yes, reset**. Both actions offer a backup before confirmation.

**Settings → About & help** shows the device label available to the browser, average JavaScript heap usage, and the share of foreground time spent on long main-thread tasks. These browser estimates cover the current session. The RAM estimate may include shared JavaScript memory, and the CPU estimate measures page activity. Unsupported measurements show as unavailable. [Device and usage details](docs/SETTINGS.md#install-updates-and-support)

## Run and build

The automated browser test uses a temporary Chrome profile and a separate local origin. Install Chrome or set `PUNCHLY_BROWSER` to `msedge` to use an installed Edge browser. This is only needed for browser testing and full preflight.

On Windows 11, double-click [Punchly Tester.cmd](Punchly%20Tester.cmd). The launcher opens regular or simulated-date previews, the live defaults and SFX preview, and the app’s Settings page. It also opens both configuration files for editing and runs `npm test`, the full preflight, or individual checks with output in the launcher. Use **Install dependencies (npm ci)** if the local dependencies are missing. Node.js 24 or later is required.

Use **Stop** and **Start preview** to get a fresh test profile. Refresh a running defaults and SFX preview to pick up file edits. **Full preflight** builds and updates generated release files, so use **All npm tests** for a test-only run. Preview and check processes started by the launcher stop when it closes.

Start a local preview with Node.js 24 or later. Open the loopback URL printed by the command. Each run chooses a free port and has separate browser storage.

```sh
npm run preview
```

You can also open `index.html` directly for a browser-only session. Installation and offline caching require HTTPS or localhost and an initial online load.

To test a specific day, run the command below and open the localhost link it prints. It starts at the requested time and uses separate browser storage. Press Ctrl+C to stop and run the command again with a different date. The time defaults to 09:00.

```sh
npm run preview:date -- 25-12-2026 09:30
```

Use a separate browser profile or preview port for fixture imports, reset, and recovery. **Reset Punchly** clears Punchly’s data in that browser. Browser-wide cookie and site-data clearing can sign you out of other sites.

If an older Punchly preview still opens on a port you reused, open that local address in Chrome DevTools. In **Application → Service workers**, choose **Unregister** for Punchly on that origin, then reload. Unregistering the worker preserves records stored at that address. [Chrome DevTools service worker controls](https://developer.chrome.com/docs/devtools/progressive-web-apps#service-workers)

Run `npm run preview:config` to review the [app defaults](config/app-defaults.json) and audition the [sound configuration](config/ui-sounds.ts) locally. Use Node.js 24 or later. The [configuration guide](docs/UI-SOUNDS.md) explains how to preview changes and package them for release.

```sh
npm ci
npm run format
npm run typecheck
npm test
npm run test:browser
npm run build
npm run release:sync
npm run links:check
```

Set the app version in [`release.json`](release.json) and run `npm run release:sync`. This updates the HTML and service worker, adds content hashes to script and stylesheet URLs, and generates [`deployment-manifest.json`](deployment-manifest.json). The release check also verifies the vendored SheetJS checksum and the background image size limits. SheetJS executes on the first Excel export. The service worker caches its file during installation so Excel is available offline.

The project checks verify the build and local links on each push and pull request. They also generate a changelog artifact from Git commits. Use `npm run release:notes -- <tag-or-commit>` to select the start of the release notes. External links are checked on the scheduled workflow and can also be checked with `npm run links:check -- --external`.

Each successful push to `main` archives the checked site files in GitHub Actions. Record the Git commit that passes the hosted app smoke test for each Pages deployment. To roll back, republish that run's `punchly-site-<commit>` artifact or build the same commit if the artifact has expired. The service worker retains the preceding offline cache and continues serving its active release if a new deployment is incomplete.

## Version history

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
| v14 | The Punch dial showed planned and recorded punches as well as the estimated checkout. The archived notes cover the dial changes across v14–v16. | [Archived release notes](CHANGELOG.md#older-releases) |

See [What’s new](CHANGELOG.md) for later releases.

## License

Punchly is distributed under the [Apache License 2.0](LICENSE).

- [SheetJS Community Edition](vendor/SheetJS-LICENSE.txt) and [Google Material Symbols](assets/Material-Symbols-LICENSE.txt) use Apache 2.0.
- The UISFX runtime uses the [MIT license](vendor/UISFX-LICENSE.txt), and the sound library is [CC0](vendor/UISFX-LICENSE-AUDIO.txt).
- The startup loader and the More, sound, and workday controls are adapted from [Uiverse components under the MIT license](assets/UIVERSE-MIT.txt).
- The bundled typefaces use the SIL Open Font License. [Manrope](assets/fonts/Manrope-OFL.txt) · [Playpen Sans](assets/fonts/PlaypenSans-OFL.txt) · [Nunito](assets/fonts/Nunito-OFL.txt) · [Comic Neue](assets/fonts/ComicNeue-OFL.txt) · [Itim](assets/fonts/Itim-OFL.txt) · [Mali](assets/fonts/Mali-OFL.txt) · [Delius](assets/fonts/Delius-OFL.txt) · [Handlee](assets/fonts/Handlee-OFL.txt) · [Fredoka](assets/fonts/Fredoka-OFL.txt) · [Sora](assets/fonts/Sora-OFL.txt)
- The logo lettering uses [Momo Signature](assets/fonts/MomoSignature-OFL.txt).
