# Problem reports

Players, coaches, and admins can send a problem or a suggestion from the app.
The MyTeam team reads the reports on the admin page `/admin/bug-reports`.
The team can send a report back to the club when the club must do the work,
for example a payment or the data of a player.

## Send a report

- **Players:** use **Сигнал** on the member page `/member/[cardCode]`.
  The server finds the player, the club, and the player name from the active card.
- **Coaches and admins:** use **Сигнал** on the club page `/admin/members`.
  The report keeps the club and the coach group of the page.
  These values only tell where the report came from. They do not give access.
- **Admins on `/admin/bug-reports`:** use **Нов сигнал**. The form has an optional club search field.
  It lists every club (`GET /api/admin/bug-reports/clubs?all=1`). A report with a club can later
  get the status `club_issue`, so the club sees it. A report without a club stays internal.

A report has a kind (`problem` or `suggestion`), a topic, a description of
10 to 2000 characters, and up to 3 images (JPEG, PNG, or WebP, up to 9 MB each).
One player card or one staff account can send 5 reports in one hour.
The server also keeps the page URL, the screen size, and the browser data.
`POST /api/bug-reports` accepts the form. `src/lib/bugReports.ts` validates it.

## Admin page

Only platform admins can open `/admin/bug-reports` (`requirePlatformAdmin`).
Coaches cannot open it.

- The list shows 10 reports on each page. Filters: status, kind, topic, reporter,
  priority, club, and a date range. Sort: newest first or priority.
  Each filter shows the number of reports for each option.
- The detail dialog changes the status, the priority, the internal note
  (`adminNote`), and the message to the club (`clubMessage`).
- The page updates live through `GET /api/admin/bug-reports/events` (see Live Updates in `AGENTS.md`).

| Status | Label | Meaning |
| --- | --- | --- |
| `new` | Нов | Nobody has read the report. |
| `in_progress` | В работа | The team works on the report. |
| `club_issue` | За клуба | The club must do the work. The club sees the report. |
| `resolved` | Решен | The work is complete. |
| `wont_fix` | Отхвърлен | The team does not change anything. |

## Club view: „Сигнали от екипа“

Coaches and admins see the **Сигнали от екипа** button on the club page.
The button shows the number of active reports.
The dialog has two tabs, **Активни** and **Решени**, with 10 reports on each page.

- **Scope:** a group page shows only the reports of that group.
  The club-level page shows only the reports that have no group.
- **Active:** the reports with the status `club_issue`.
- **Resolved:** the reports with the status `resolved` that the club marked as done
  (`clubResolvedAt` has a value).
- **Visible fields:** the kind, the topic, the description, the images, the reporter,
  the group, the dates, and `clubMessage`.
  The club does not see `adminNote`, the page URL, the screen size, or the browser data.

### Mark a report as done

The club presses **Готово**, then **Потвърди**. The server sets the status to
`resolved` and sets `clubResolvedAt`. The admin page then shows **Решен от клуба**.

- The update checks the scope and the status `club_issue` in one statement.
  When two coaches press the button at the same time, only one change occurs.
- A second press on a report that is already done returns the report and changes nothing.
- When the team moved the report away from `club_issue`, the server returns 409.
- When the team sets a status other than `resolved`, the server clears `clubResolvedAt`.
  When the team sets `club_issue` again, the report is active for the club again.

### API

All routes check the session (`admin` or `coach` role), the club, and that the
coach group belongs to the club. A group of another club returns 404.

- `GET /api/admin/clubs/[id]/bug-reports?view=count&coachGroupId=` returns `{ counts }`.
- `GET /api/admin/clubs/[id]/bug-reports?view=active|resolved&page=&coachGroupId=`
  returns `{ items, counts, page, pageSize }`. A bad `page` value gives page 1.
- `PATCH /api/admin/clubs/[id]/bug-reports/[reportId]` with `{ "done": true, "coachGroupId": … }`
  marks the report as done. The route checks `hasTrustedOrigin`.

The club logic is in `src/lib/clubBugReports.ts`. The admin logic is in `src/lib/bugReportAdmin.ts`.

## Limits

- Coach logins are not bound to one club. A coach can open the reports of each club page
  that the coach can open. This is the same rule as the other club pages.
- The club count and dialog do not update live yet. The count updates when the dialog closes.
