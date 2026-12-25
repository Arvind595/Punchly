# Punchly Settings

This guide covers Punchly v45. Check the version number next to the app name if a control or behavior differs.

Open **Settings** in the desktop navigation or under **More** on mobile. On desktop, choose a section from the sidebar. On mobile, expand a section in the list. Settings are saved to the current browser profile. Use **Export settings** to copy them to another device, or **Export backup** to include attendance records.

## Appearance

| Setting | What it controls |
|---|---|
| App theme | **Match device** follows the operating system’s light and dark preference. The light themes are Periwinkle, Ocean, Mint, Peach, Berry, Marigold, Champagne, and Lavender. The dark themes are Midnight, Lagoon, Ember, Graphite, and Forest. The AMOLED section contains the pure-black themes. The default is Periwinkle. |
| Font | Choose System, Manrope, Arial, Trebuchet MS, Georgia, Times New Roman, Calibri, Courier New, Playpen Sans, Nunito, Comic Neue, Itim, Mali, Delius, Handlee, Fredoka, or Sora. Times New Roman and Calibri use installed fonts. Bundled fonts work offline. The packaged default comes from the [app configuration](../config/app-defaults.json). |
| Compact mode | On by default. Reduces secondary detail around Punch and Today, and shows only the attendance legend colors used in the selected month. Turn it off to see the full legend and expanded detail. Use **Show shift details** in Today to expand the editor while keeping Compact mode on. |
| Mobile haptics | On by default. Uses short vibrations for presses on supported touch devices. Browser and device settings control vibration availability. |
| Speaker icon | Mutes or unmutes sound effects for actions such as punching, saving, and errors. Christmas Day and New Year’s Day use different sound packs based on local time. Browsers generally require a tap or key press before allowing audio. Device alerts use separate permission. |
| SFX volume | Adjusts sound effects from 0% to 100%. The default is 70%. |
| Typing sounds | Off by default. Adds a typing cue when sound effects are enabled. |
| Motion | Follows your device’s reduced-motion setting automatically. |

## Profile

| Setting or action | What it controls |
|---|---|
| Display name | Appears in the app and on reports. A blank profile can use a device name until you enter your own. Punchly may prompt for a name before exporting a report. |
| Employee ID, employee email, role, department | Optional details used in report headers. They are stored in this browser and included in settings exports and backups. |
| Profile icon | Choose Fox, Whale, Fern, Coffee, Orbit, or Initials. Initials come from your display name. |
| Choose photo | Pick a JPEG, PNG, or WebP up to 5 MB. Use zoom and horizontal or vertical positioning to crop it, then choose **Use photo**. Punchly saves a small local JPEG thumbnail. |
| Remove photo | Returns to the selected profile icon. |
| Save profile | Applies the name, employee details, and icon. |
| Delete profile | Clears the saved profile and photo after confirmation. Attendance records and other preferences stay in the browser. |

## Tracking defaults

| Setting | What it controls |
|---|---|
| Daily work target | The full-day net working time. The default is 8h 20m and excludes lunch. A half day uses half the target, rounded up to the next minute when needed. |
| Lunch limit | The expected lunch length in minutes. The default is 45. It helps estimate checkout and flag long breaks. |
| Late entry cutoff | Defaults to 9:30 AM and saves when changed. History flags full-day shifts with a first punch strictly after the cutoff. The **Late entry** filter and exports using History filters use the same rule. |
| Always deduct at least the lunch limit on full days | On by default. With a 45-minute limit, a 30-minute break deducts 45 minutes and a 60-minute break deducts 60. Turn it off to deduct actual break time on full days. Half days have no lunch deduction. New and unfinished shifts use the current setting, while saved completed shifts keep their recorded policy. |
| Time format | Choose 12 hour or 24 hour for clock labels. The default is 12 hour. |
| Starting history range | The initial range for History and Statistics. Choose This week, This month, This year, or All time. The default is This week. Change the range on either page for a specific review. |
| Default workdays | Monday through Saturday are selected by default. A selected Sunday is a normal workday unless it is a named holiday or recorded as leave or holiday. The first and third Saturdays stay scheduled holidays. Use **Work this holiday** on an off day to start a shift deliberately. Workdays also affect the missing-punch statistics and timed reminders. |
| Save preferences | Applies these settings to the app. |
| Yearly leave quotas | The current year starts with 6 casual days and 6 sick days unless you set your own amounts. Unused earned leave carries forward until you enter a new allowance. Enter 0 for no allowance in a category. Choose a past year to review or edit its quotas in Settings and view its usage in Dates. |

## Reminders and Android mini timer

| Setting or action | What it controls |
|---|---|
| Punch in | A daily reminder to start work when a punch is due. Leave it blank to turn it off. |
| Lunch out and lunch return | Separate times for the two lunch punches on applicable shifts. Leave either blank to turn that reminder off. |
| Punch out | A reminder to end an active shift. Leave it blank to turn it off. |
| When the work target is reached | An alert when recorded work reaches the daily target. It is off by default. |
| Show timer in notifications | On Android, shows the active shift in the system notification panel with the current state, morning punch time, and estimated target out. It is off by default. The **Show timer in notifications** button on Punch can enable it and post an active shift again after dismissal. |
| Target-out reminder | On by default for the Android timer. Alerts once when the active shift reaches the target. |
| Overtime notification | Off by default. Alerts once when the Android timer enters overtime. |
| Enable device alerts | Requests browser notification permission. If blocked, allow Punchly through the browser’s site settings and Android’s notification settings. On Android, tapping a timer notification returns to Punch. The system can keep the notification visible when minimized, and updates can pause if the browser suspends the app. |
| Save reminders | Applies the reminder times and timer options. Timed reminders follow Default workdays. |

## Desktop mini timer

| Setting | What it controls |
|---|---|
| Always on top | On by default. Tries to open the timer in a floating window on supported desktop browsers. Turn it off to bring the timer back into Punchly. |
| Opacity | Sets the timer display from 50% to 100%. The default is 100%. Use **Save opacity** to apply the change. |

Open **Mini timer** in the desktop toolbar. Both the floating and in-app timer follow the app’s font and theme and respect your device’s reduced-motion setting. They show the current shift state, worked time, target out, and countdown or overtime. Click the timer heading to return to Punch.

On Windows, the browser assigns the taskbar entry for the Picture-in-Picture window. A timer opened from a browser tab or local preview can show the browser’s icon. Opening it from the installed Punchly app lets supported browsers use Punchly’s app identity. Turn off **Always on top** to keep the timer inside the current Punchly window.

## Data and backups

**Storage usage** shows the encoded size of Punchly’s saved browser data and the browser’s separate estimate for the site. The site estimate can include offline files and data from other apps on the same origin. Downloads and backups stored in a folder are outside these measurements.

| Action | What it does |
|---|---|
| Export backup | Asks whether to use password protection, then prepares JSON with attendance, drafts, change logs, and preferences. Choose **Download locally** or use the system share sheet if supported. The timestamp records when the file was handed off. Keep the password for restore. |
| Weekly folder backup | In supported desktop Chrome and Edge sessions, choose a folder. Encryption is selected by default for new folders. Enter a password once to encrypt new files and keep it for restore. Punchly writes while open and keeps the eight newest files it manages in the active folder. Choose or reconnect the folder to apply encryption changes or renew access. **Change folder password** encrypts new files with another password and saves one straight away. Older files still open with the password they were saved with. If a save fails, Punchly tries again after an hour or when you choose the folder. **Stop folder backups** disconnects the folder. |
| Export settings | Shares or downloads preferences and profile details without the attendance history. |
| Import backup | Reads a Punchly JSON file and previews saved shifts, drafts, the latest punch, and overlapping dates. **Merge** preserves existing daily dates and adds missing records. **Replace** restores the records and preferences from the file. A settings-only import applies preferences while keeping records. |
| Request persistent storage | Asks the browser to protect this origin against automatic storage eviction. Click the button in Data & backups to request it. Keep regular backups for manual browser data clearing or device changes. |
| Export recovery data | Available when Punchly detects storage problems or a pending restore. It shares or downloads the preserved data for recovery. |
| Restore recovery copy | Restores the temporary pre-import copy when available. Use it to recover from an interrupted restore. |
| Reset Punchly | Clears local records, drafts, profile, and preferences. Punchly offers a backup and requires typing `CONFIRM` followed by a final confirmation. |

Punchly reminds you about backups after a week with no recent backup or reminder. Clearing browser storage or switching profiles can make local records unavailable. Attendance is stored on the device and does not sync automatically.

## Install, updates, and support

**About & help** shows the device name available to the browser and foreground session averages. The RAM estimate covers JavaScript heap samples and can include memory shared with other tabs. The CPU proxy measures time in this page’s main-thread tasks of 50 ms or longer. Browsers that lack a measurement show it as unavailable.

| Setting or action | What it does |
|---|---|
| Install Punchly | Opens the browser's install prompt when available, or explains where to find the install command. The hosted app supports offline caching after a successful online visit. |
| Desktop shortcuts | Alt+1 records morning in, Alt+2 lunch out, Alt+3 lunch return, and Alt+4 evening out. Punchly offers Undo immediately after a punch. |
| What’s New | Shows the five newest releases and the **Coming soon** list. A neon notice highlights available updates. When **Reload** opens the update, the release dialog shows the version transition and the new release’s highlights. |
| About and help | Explains Punchly’s features, privacy, open-source license, and the app’s basic workflows. Hosted traffic totals describe the website and are separate from your attendance data. |
| Report an issue or Request a feature | Opens an email draft for you to review and send. The optional device and browser details help diagnose the issue. |
| Invite a friend | Shares or copies the public install link. |

Visit the [Punchly repository](https://github.com/Arvind595/Punchly) for the full user guide and change history.

## Birthday theme, leave quotas, and calendar export

Add an optional month and day in **Profile** for a birthday scene on Punch. February 29 birthdays appear on February 28 in non-leap years. When [birthday artwork](../assets/day_theme_assets/birthday/README.md) is available for the current time of day, Punch uses it even if the date is also a holiday. Punchly saves the month and day with your preferences. Profile exports for timesheets exclude it.

**AMOLED Lavender**, formerly AMOLED Black, shares the AMOLED section with Blue, Teal, Rose, Amber, and Silver. Saved light Sanzo Wada themes switch to Periwinkle, and saved dark Sanzo Wada themes switch to AMOLED Lavender.

Set casual, sick, and earned leave quotas for the current year during setup, or use **Tracking defaults** to edit them for any year. Blank fields in the current year use the annual defaults and any unused earned balance. Blank fields for other years leave the quota unset. The earned-leave quota accepts quarter-day amounts such as 1.25. Today and Dates support full-day and half-day leave. Half-day leave deducts 0.5 days. To work the other half, choose **Half day** and set **Other half of the day** to a leave category. The working half uses half the daily target and two punches. Older leave without a category appears as Uncategorized. Calendar holidays are unavailable for new reservations and are excluded from quota use. Older reservations on holidays can still be canceled.

A completed holiday shift earns 0.5 comp-off days at half the saved full-day work target and 1 day at the full target. Credits carry forward and are used oldest first. Set **Comp-off expiry (days)** to expire each credit that many calendar days after the holiday shift. The default of 0 keeps credits available until they are used. Dates uses the displayed year and Statistics uses the selected period’s end year.

Open **Dates → Holidays** to export an `.ics` file for the year on screen. It includes named holidays and future leave reservations. **Include recurring weekend holidays** adds a weekly Sunday rule when Sunday is a holiday and a monthly rule for first and third Saturdays. Named holidays take priority on overlapping dates. Half-day reservations appear as all-day labels without blocking a full calendar day. Optional holidays appear when reserved.
