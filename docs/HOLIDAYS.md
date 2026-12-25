# Punchly holiday calendar

Edit [config/holidays.json](../config/holidays.json) to publish the calendar. Add a separate entry under `years` for each year. Keep prior years in the file for historical views and exports.

```json
{
  "schemaVersion": 2,
  "years": {
    "2027": {
      "approval": { "by": "Example calendar owner", "date": "25-11-2026" },
      "holidays": [{ "date": "26-01-2027", "name": "Republic Day" }],
      "optionalLeaves": [{ "date": "24-03-2027", "name": "Example regional observance" }]
    }
  }
}
```

Enter all dates as `DD-MM-YYYY`. Punchly still reads cached version 1 lists with `YYYY-MM-DD` dates. Keep `approval` as `null` until the year’s list has been approved. Once approved, enter the approver and approval date. Holiday and optional-leave dates must belong to that year. The same date can appear only once. `holidays` is the full holiday list for a configured year, including any national dates it observes. A year without an entry uses Punchly’s three built-in national dates.

Listed holidays mark unworked dates as holidays. Optional leave appears on the calendar as a choice and becomes actual leave only when a user marks or reserves leave. Recorded punches and worked hours stay on the shift. A completed shift on a listed holiday is labeled **Worked on holiday** in History.

After editing the file, run `npm run release:sync` to refresh the bundled copy used when opening the local HTML file, then run `npm test` to validate the calendar. A holiday-only edit needs no app version bump. On the hosted app or localhost, Punchly checks for updates on open, every 15 minutes while visible, when back online, and on manual refresh. It keeps the last valid calendar available offline.

The release check compares each year with the one before. Lunar festivals should return after about 354 days, or about 384 days for Hindu festivals in a leap-month year. Good Friday is checked against the date of Easter, and other movable dates against a three-week range. A festival missing from the earlier year cannot be compared, so the 2027 Krishna Jayanti date has no automatic check. Always confirm dates against the approved list.

In **Dates**, expand **Holidays** to see the displayed year's dates, weekdays, and optional leave. Choose **Download [year] holiday calendar (PNG)** below the lists to export those details with the approver and approval date. A missing approval is shown as **Approval not recorded**.
