# Punchly test data

Use an empty browser profile or a private window so the test records stay separate from your own punches. If you want to test on a browser that already has records, export its backup first.

Run `npm run preview` or `npm run preview:date -- 24-11-2026 09:05` for a temporary localhost port. Test **Reset Punchly** in that preview. Browser-wide cookie and site-data clearing signs you out of other websites.

## Large feature test backup for v42

Use [the feature test backup](Punchly_v42_feature_test_backup_2026-12-03.json) in a disposable browser profile or preview port. It contains **1,672 daily records, 5 archived weekly reports, and 16 drafts**, including deliberately dated future scenarios. Daily history starts in January 2021, with reservations through March 2027. Import through **Settings → Data & backups → Import backup → Replace**. The synthetic profile is **Punchly QA Demo**.

### Check the late-entry cutoff

1. Run `npm run preview:date -- 03-12-2026 19:30` and import the backup.
2. In **History**, choose **All time**, search for **Cutoff check**, and select **Late entry**. The default cutoff of **9:30 AM** shows December 1, 2, and 3. The November 27 half-day shift is excluded.
3. Open **Settings → Tracking defaults**, change **Late entry cutoff** to **10:00 AM**, and leave the field. Return to History. The date range and search stay in place. Only December 3 matches. December 2 starts exactly at 10 AM.
4. Set the record type back to **All records** to verify the late-entry status on the December 3 row. Repeat the filter and select **History search and filters** in Export. CSV and Excel should contain just the one matching row.

### Check other features

| Scenario | Case |
| --- | --- |
| Lunch and overtime | Nov 23 skips lunch, Nov 25 records 30 minutes and deducts 45, and Nov 26 records and deducts a full 60 minutes. Nov 26 also has overtime and a multiline note. |
| Overnight and incomplete shifts | Nov 24 punches out the following morning and totals 8h 20m. Nov 20 has no checkout. Nov 28 has no punches. |
| Leave, quotas, and comp-off | Nov 16 has an audited change to half-day earned leave. Nov 18 is full-day sick leave. Nov 21 and 29 are worked holidays. Dates shows December reservations and a comp-off reservation on Jan 4, 2027. The 2026 earned-leave quota is 16.25 days. |
| Statistics and export | Compare weekly, monthly, yearly, all-time, and custom ranges. Try the attendance breakdown, bar, line and pie charts, and classic log. Export PDF, PNG, Excel, CSV, and the holiday calendar. |
| Working, lunch, and overtime timers | Start separate date previews and import the same backup in each. Use **Dec 4 at 10:30**, **Dec 10 at 13:10**, or **Dec 11 at 18:10**. Try the corresponding punch and Undo. |
| Other draft states | Preview **Dec 14 at 19:00** for an unsaved completed shift and **Dec 17 at 00:10** for an active overnight draft from Dec 16. |
| Birthday, holidays, and sounds | Preview Dec 5 for the birthday, Dec 25 for Christmas, or Jan 1, 2027 for New Year. Use `npm run preview:sounds` to audition seasonal and regular sounds. |
| Backups, setup, and offline | Import the backup again with **Merge** to check for duplicates. Try a password-protected export and restore. Test first setup in a fresh preview, then use a disposable preview to exercise Reset and offline reload. |

The fixture supplies dates, punches, settings, and records. Installation, system notifications, and folder backups require a compatible browser and a separate permission or install check.

## Large Statistics backup

Import [the Statistics backup](Punchly_v33_statistics_test_backup_2026-11-24.json) using **Settings → Data & backups → Import backup → Replace** in a test profile. It loads **1,089 saved records and 12 drafts** from January 2023 through November 24, 2026.

- **This month** in November 2026 shows 16 completed shifts, 127h 38m worked, a 7h 59m average, 3h 24m of overtime, and 4 of 15 targets met. November 13 is a completed shift without a recorded target.
- **This year** in 2026 shows 12 monthly slots. **All time** groups the fixture into four yearly totals, from 2023 to 2026.
- The November calendar in **Dates** includes leave on the 6th, a holiday on the 7th, no punch on the 14th, an overnight shift on the 17th, a missing checkout on the 18th, and an open draft on the 24th.

## v18 compatibility backup

1. Open **Settings → Data & backups → Import backup** and select [Punchly_v18_test_backup.json](Punchly_v18_test_backup.json). Choose **Replace** in the test profile to load 23 daily records, two archived weekly reports, three drafts, and the **Nila Demo** profile with the Lagoon theme.
2. Import the same file with **Merge** to check for duplicates. The existing punches and profile should be kept.
3. Import [Punchly_v18_test_settings.json](Punchly_v18_test_settings.json) to switch to **Ravi Demo**, a sample profile photo, the Ocean theme, Inter, a 12-hour clock, and Compact mode. The shift data stays in place.

## Dates to check

| Date in 2026 | What to test |
| --- | --- |
| Jan 26, Aug 15, Oct 2 | Search **History → This year → Holidays** for Republic Day, Independence Day, and Gandhi Jayanti. Their names come from Punchly’s built-in holiday calendar. |
| Oct 3 and Nov 21 | Worked first and third Saturdays with the automatic notes. |
| Oct 17 and Nov 7 | Unworked third and first Saturdays in the attendance calendar. |
| Oct 29 | Saved incomplete shift with the evening punch missing. Use the **Incomplete shifts** filter. |
| Oct 30 and Nov 20 | Overnight lunches and next-day clock-out. Nov 20 has 8h 45m of net work and 35 minutes of lunch. |
| Oct 31 and Nov 21 | Open **View saved report** on the matching weekly record in History to see its archived schedule. |
| Nov 4 | Custom company holiday with a note. |
| Nov 5 and Nov 13 | Drafts with lunch still open and with all punches entered. Open them in **Today** to complete or save them. |
| Nov 6 and Nov 16 | Below-target and exactly-on-target shifts. Nov 16 also has a two-line note with quotes and an accented character. |
| Nov 10 and Nov 12 | A half day with a 4h 10m target and a full day with a custom 7h 30m target. |
| Nov 11 and Nov 19 | Leave records with searchable notes. |
| Nov 14 | No-lunch workday with an evening punch correction logged the next day. |
| Nov 17 | 65-minute lunch, 20 minutes of overtime, and a morning punch corrected the next day. Search for **Extended lunch** and open its **Change log**. |
| Nov 18 | Unpunched workday. Use **Unpunched dates** in History or check its calendar tile. |
| Nov 22 | Morning punch at 09:05 with lunch still pending. On Nov 22, **Punch** resumes at **Punch out for lunch** after import or refresh. On other dates, open this draft through **Dates** to see what was saved. A new shift started on the current date tests live resumption. |

## Test in the app

- **Punch, Today, and Week.** Record successive punches, reload after one of them, and check the ring’s planned ticks, recorded ticks, and estimated checkout. Try **Punch out without lunch** on a full-day shift. On a half day, the next action after the start should be checkout. Try a lunch-return punch without a lunch-out punch and check for the validation message. Use **Week → Edit** to check that it opens the selected date.
- **Stats and reports.** Use **This month** to isolate the sample month when testing in November 2026, or **All time** to review the historical data later. Switch between Bar graph, Line graph, Attendance pie chart, and Classic log. Export the sample records to PDF, PNG, Excel, and CSV. Check the profile name, version, timestamp, work dates, and change logs. In Excel, verify that the work dates sort as dates and that the **Change log** and **Export details** sheets are present.
- **Appearance and profile.** Switch between Lagoon, Ocean, and AMOLED Black at a phone-width viewport. Check the bottom dock and **More** menu, then toggle Compact mode and haptics on a supported phone. Try a preset avatar or choose the [countryside landscape](../assets/punch-countryside.jpg) and crop it as a local profile photo. Use **Delete profile** in the test profile and check that the shifts remain.
- **Live behavior.** Try **Alt + 1** through **Alt + 4** on desktop and open the mini timer during a running shift. In **Settings → Reminders**, set a punch reminder a minute ahead of your local time and mark today as a workday if needed. Keep Punchly open for the reminder. Start a short shift on a fresh test date to try the work-target alert. Check the launch screen, the countryside art at different local hours, **What’s New**, and the **?** help button. Preview optional device details in the support form.
- **Offline and recovery.** Serve the repo over localhost or use its HTTPS deployment to install the app. After the initial online load, reopen it offline and check the **Offline** label, retained punches, and artwork. In the test profile, try **Reset Punchly**, download a backup from the confirmation dialog, and restore that backup with **Replace**.
