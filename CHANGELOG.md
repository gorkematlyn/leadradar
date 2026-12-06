# Changelog

## 0.6.0

Upgrade: run the database migrations (`alembic upgrade head`, revision 0005). The migration also moves audits that are stuck in the review queue only because the website was unreachable to *Audit failed*.

### Fixed
- **Website audits failed with "proxy: 502 Bad Gateway" although the site opens in a browser.** The egress proxy connected only to the first DNS address, often an IPv6 address that the server cannot reach. It now tries IPv4 first and falls back through every address.
- **Unreachable websites no longer go to the review queue.** When a site does not respond, the audit ends as *Audit failed* (shown on the company and on its Web audit tab with the reason), the background job is marked *Failed* and can be cleared with the other finished jobs. Nothing is sent to the review queue; run the audit again later.
- **Companies filter was lost after opening a company.** Back, the breadcrumb and the sidebar link now return to the same filter, sort and page.

### Added
- **Chains and branches.** On *Possible duplicates*, *Link as chain* keeps the ticked records as branches of the chosen main record instead of merging them (e.g. Bornova and Bayraklı branches with the same phone or website). Branches are hidden from Companies, CRM, dashboard counts and duplicates. The main company has a *Branches* tab (with count) to open, add, remove or promote branches; *Make main record* changes the main record later. A branch page shows which main record it belongs to.
- **Bulk actions for the whole list**: *All N in this list* applies an action (quick or full audit, ad research, tags, CRM status, archive …) to every company matching the current search and filters, up to 5,000 – not only the ticked rows. Companies without a website are skipped for audits.
- **CRM status can be changed in the Companies list** without opening the company.
- **"Industry match needs review" is actionable**: click the badge to confirm the industry or pick another one; *Confirm industry* is also a bulk action. Companies to check: Filters → Industry match → Review candidate.

## 0.5.1

### Fixed
- **Saved filters could not be found or opened.** "Open in Companies" on the Saved filters page did not apply the filter (the address was rewritten before the filter loaded); it now applies all conditions.

### Added
- **Saved filters button in the Companies toolbar**: apply any saved filter in one click (pinned first) or go to *Manage saved filters*. The applied filter's name is shown; after changing its conditions, *Update saved filter* stores the change.
- Save dialog lists the conditions being saved; saving under an existing name offers *Overwrite*; the confirmation links to the Saved filters page. *Save filter* is disabled while no filter is set.
- Saved filters page: readable conditions (country, industry and tag names instead of codes), how-to guide, rename with description, pin/unpin, delete with confirmation.
- Saved filters store only the conditions that are set.

## 0.5.0

### Added
- **Contact filters** on Companies (also in saved filters, exports and bulk actions):
  - *Contact: has (all)* – website, business e-mail, business phone, social profile, address. Every selected channel must be present: e-mail + phone shows only companies with both.
  - *Contact: missing (all)* – companies that have none of the selected channels (e.g. phone but no e-mail). A channel can only be on one side at a time.
  - *Social platforms (all)* – Facebook, Instagram, LinkedIn, X, TikTok, YouTube, Pinterest; every selected platform must be present.
  - Each option shows how many companies have it. Empty or blank values count as missing.

## 0.4.1

### Fixed
- **Apify runs failed with "Something went wrong" (HTTP 402).** The real reason is now shown: Apify switched off, budgets not set (daily, monthly and per-task budgets must be above 0 before any paid run), daily or monthly budget reached, or input fields that are not allowed. Discovery → Search with Apify lists "set the budgets" as a setup step.
- **Adding an Apify Actor said "Please check the highlighted values" without highlighting anything.** Each field now shows its own error in red: invalid JSON (with the position), a field mapping without `name`, allowed input keys missing from the input template, out-of-range limits, and server-side errors.
- The Actor ID also accepts the Actor's page address (`https://apify.com/user/actor`); it is stored as `user/actor`.

### Added
- **Unsaved forms are kept in the browser.** The Actor dialog no longer closes on an outside click, and its contents survive closing and reloading until you save (or choose *Discard changes*). Discovery keeps the selected regions, countries, industries and search until a discovery is started; the Apify search form until a search is started. Nothing is kept after a successful save or start.

## 0.4.0

### Added
- **Records to check** (Companies → Records to check): imported records with a meaningless name (only symbols, digits or one character) or without website, e-mail and social profile are held and hidden from Companies, filters, the dashboard and the pipeline. Approve adds them (never held again); reject deletes them permanently and blocks the source record from future imports. Existing data is checked once automatically after the update; companies added by hand are never held.
- **Dashboard by country**: click Total companies, Qualified leads, High priority, Audits requiring review or Completed audits to see the distribution over countries.
- **Duplicate groups**: related candidates are shown as one group (seven copies of a business were 21 separate pairs before). Pick the primary record and merge the others in one step, or mark the group as different businesses. Clicking a name opens the complete company card in a dialog.
- **Search with Apify** tab in Discovery, with setup guidance and recent searches; Settings → General links to the Apify settings.
- Discovery shows how many downloaded map files are still on the worker's disk.
- Interface choices are stored per account (pipeline view, discovery switches and tab, filter panel, dashboard metric) and are the same on every device.

### Changed
- Drop-downs use the application's own style instead of the browser's native list.
- Tag suggestions are always available (existing tags are hidden); tags are shown in a compact grid.
- Domain settings accept natural input ("https://app.example.com/" → "app.example.com"); saving an allowed-hosts list that excludes the address in use is refused with a clear message.

### Fixed
- "Run cleanup now" reported "recalculation queued".
- Countries whose import history was cleared showed "Failed" or "Partly completed"; they now show "Imported" or "Never imported".
- The settings error "Something went wrong" now names the invalid value.

## 0.3.0

### Added
- **Company trash.** Companies can be deleted one by one or in bulk; they move to a trash for 30 days (restore or delete permanently, empty the trash) and are then purged automatically. Trashed companies are hidden everywhere, and their public report links stop working. Do Not Contact entries always survive.
- **Editable CRM statuses** (Settings → CRM statuses): rename in both languages, reorder, show or hide in the pipeline, mark as closing, add and delete. Companies in a deleted status are moved to a status you choose. *New*, *Do not contact* and *Archived* are system statuses (rename only).
- **CRM pipeline table**: status, opportunities sorted by score, lead score, number of reports (hover: latest five, newest first, with "+N more") and number of ads from the latest research (hover: per-platform breakdown). Clicking a company opens a summary dialog with editable status and follow-up. The Kanban/Table choice is remembered.
- **Discovery**: the start button is now *Start discovery*, followed by a confirmation that explains what happens next, with a link to Companies. New switch *Add businesses without a website* (off by default: places without a website are skipped).
- **Dynamic filters**: company filters only offer countries, regions, industries, statuses, tags and platforms that occur in the data, with counts.
- Website and CRM status can be changed from the company header.

### Changed
- Tables fit the screen: toolbar, column headers and pagination stay in place, only the rows scroll, and the horizontal scrollbar is always visible.
- The company list keeps its filter, sorting and page in the address bar, so returning from a company page restores it.

### Fixed
- Companies without a website showed "Not verified" instead of "Website not found" (existing records are corrected by migration `0003`).
- A vertical scrollbar appeared next to the company tabs; the Turkish notification header overflowed.

## 0.2.2

### Documentation
- New guide to OSM matching rules in English and Turkish ([docs/osm-rules.md](docs/osm-rules.md), [docs/osm-rules.tr.md](docs/osm-rules.tr.md)): field reference, writing conditions, a worked example for consulting firms, testing, and links to OpenStreetMap, TagInfo, the OSM wiki and Overpass Turbo. A test keeps the JSON examples valid.

## 0.2.1

### Fixed
- **Every Geofabrik import failed.** Two causes:
  - The built-in egress proxy closed every connection after 60 MB (a limit meant for website audits), so larger extracts never finished downloading. Geofabrik downloads now use a separate proxy with the same destination checks but no size cap.
  - The discovery worker image was missing the system library `libexpat1`, so the OSM parser could not start (`ImportError: libexpat.so.1`). The image now installs it, and the build fails if the parser cannot be imported.
- A dropped download connection now resumes from the partial file within the same attempt, instead of using up a retry.
- **Import progress disappeared after "Clear finished jobs".** A country's planning job is finished while its regions are still running; such jobs are no longer deleted. Progress is also rebuilt from the region jobs if the planning job record is already gone.

## 0.2.0

### Fixed
- **Geofabrik downloads failed with HTTP 302/307.** Downloads now follow Geofabrik's mirror redirects; every hop is still checked by the egress policy.
- **Imports stayed "queued" forever.** Regions of a country run one after another; a failed or cancelled region no longer blocks the regions after it.
- **Import status after cancelling.** Cancelling jobs (one by one or per country) now updates the import runs and the country status, so Discovery no longer shows "failed" or "queued" for imports that were cancelled.
- **Scoring versions increased without changes.** Saving identical values no longer creates a new profile or rule version. Profiles whose values still equal the defaults are reset to version 1 by migration `0002`.
- **Notifications** open the related job, close the menu, and no longer appear twice for one failed import.
- Ad provider links edited by the administrator are no longer overwritten on restart.

### Added
- Discovery: explanation of "Enabled" versus the selection checkbox; enabling a country selects it automatically.
- Discovery and Overview: import progress per country ("3/10 regions", downloaded MB), grouped by continent, with pause, resume and cancel for a whole country.
- Clearing records: import history, finished background jobs (all or one at a time), notifications and Overview warnings, each with a confirmation.
- Saved selections: unique names with an overwrite prompt, rename, update with the current selection, delete.
- Tags have an English and a Turkish name and description; filters use the tag ID, so they work in both languages.
- Countries, industries and tags are sorted alphabetically in the active language.
- Data Sources: long OSM rules wrap inside the page; help texts for OSM rules (what they do, when they are optional), Apify Actor fields and provider settings; pencil button to edit each provider's official and search links.
- Help icons (circled ?) with short explanations on technical settings across the app; translated job stages and statuses ("Retries exhausted" instead of "Dead letter").
- Jobs page: page X of Y, record range and first/last page buttons.

### Upgrade notes
- Migration `0002` runs automatically when the `api` service starts. It renames the tag columns, converts saved filters from tag names to tag IDs and resets unchanged scoring profiles to version 1.
