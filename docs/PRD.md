# Atalaye: Product Requirements

> **Atalaye** (working codename): the lookout in Biarritz where watchmen spotted whales and raised the alarm for the town.
> Status: draft v0.1, 16 December 2026. Owner: Julien Pitre. Open source.

## 1. In one sentence

A public map that shows **where people are gathering, why, roughly how many, and until when**, so anyone can plan their evening and a fire crew can see in five seconds what they are driving into.

## 2. Problem

- **Crews** leave the station knowing the address, not the context. Parked cars, a blocked street or 600 people leaving a concert hall change access, parking and crowd risk. Very large events are declared in advance and the fire service is normally told. Small and medium events, and several on the same night, are the likely blind spot. **This is an assumption to test (section 10).**
- **The public** has event listings, but none of them show how busy an area will be or when it empties.
- **What exists:** Orange sells live population density from mobile data, and the Bouches-du-Rhône fire service has used it. It gives a headcount, not the reason. Event listings give the reason, not the headcount. Atalaye joins the two using open data.

## 3. Users and jobs

| User | Job | Success |
|---|---|---|
| Resident or visitor (primary, needs nobody's permission) | "What's on tonight, and where will it be packed?" | Opens it before going out |
| Firefighter on duty | "What's happening around this address right now?" | Answer in under 5 seconds, on a phone |
| Contributor | "I want this for my town" | Adds a territory with one config file |

## 4. Principles

1. **Never fake precision.** Always a range, a confidence level and the reason behind it. Never a single number.
2. **Say "estimated", never "live"**, unless a source really is live.
3. **Filtering is the product.** Ten gatherings that matter beat 400 listings.
4. **Information only.** Atalaye is not an operational or dispatch tool, and the interface says so.
5. **Cheap and forkable.** It runs on free tiers, with no server in v1.

## 5. Scope

### v1: must have
- Area: Bayonne, Anglet, Biarritz (INSEE 64102, 64024, 64122).
- Map with one circle per gathering. Size = estimated crowd, colour = category, opacity = confidence.
- Time slider (hourly, today + 7 days), opening on "now".
- Event card: title, reason, venue, start/end, crowd range, confidence, "why this estimate", source link.
- **Around here:** enter an address, tap the map or use my location, choose 500 m / 1 km / 3 km, and get a list of active gatherings sorted by size, with the next expected exit time.
- Filters by category and minimum size. Default hides anything under 50 people.
- French first, English second. Mobile first. Last data refresh always visible.

### v1.1: after the go decision
- **Match nights:** football and rugby fixtures raise expected activity in bar areas. Shown as a *zone*, low confidence, never as a named bar with a number.
- "Busier / quieter than shown" button (needs a database, see section 7).
- OpenAgenda as a second source.

### Later, only if crews ask
- Crew layers: hydrants, defibrillators, access constraints.
- Official "avoid this area" notices.
- Other territories, then paid live density for a fire service willing to fund it.

### Out of scope
- Live headcounts, phone tracking, cameras, social media scraping, any individual-level data.
- **Riots and protests.** No crowd-reported or inferred unrest, ever. A wrong or live pin could draw people in or get someone hurt. Only an official, public, linked notice may ever be shown, as an area to avoid with no crowd size.
- Political, union and religious gatherings, and events for children only: dropped at ingestion, not just hidden.
- Accounts, notifications, native apps, ticketing.

## 6. Data sources

| Source | Use | Facts checked 16 Dec 2026 | Watch out |
|---|---|---|---|
| **DATAtourisme**, Nouvelle-Aquitaine CSV (`datatourisme-reg-naq.csv` on data.gouv.fr) | v1 events and venues | Open Licence 2.0, refreshed daily, stable URL, ~58 MB. Has coordinates, types, description, event periods | No attendance or capacity. Coverage not exhaustive. **Check whether events carry hours, not only dates** |
| **DATAtourisme API** | Optional replacement for the CSV | Free key, richer data than the CSV | Not needed for v1 |
| **OpenAgenda API v2** | v1.1 events | Free key. Per-agenda reads: bounding box, time filters, up to 300 per page. Has real start/end times and a status (4 postponed, 5 full, 6 cancelled). Data usually Open Licence 2.0 | Reading across all agendas (`GET /v2/events`) requires emailing support@openagenda.com. **Send this request on day 1.** No standard capacity field |
| **OpenStreetMap** | Venues, bars, capacity where tagged | ODbL: attribution and share-alike | Capacity tags are sparse. Keep OSM-derived data in its own file |
| **`data/venues.yaml`** (hand-made) | Capacity of the ~40 venues that matter | To create | Every capacity needs a source URL |
| **football-data.org** | v1.1 fixtures | Free: 12 competitions including Ligue 1 and Champions League, 10 calls/min, schedules delayed | No rugby |
| **`data/fixtures.yaml`** (hand-made) | Rugby: Aviron Bayonnais, Biarritz Olympique home games | To create | Update monthly |
| **Plan IGN vector tiles** | Basemap | Public, MapLibre compatible | Confirm current URL and usage limits in M0. Fallback: OpenStreetMap-based tiles |

## 7. Architecture

v1 is a **nightly job that produces static files**. No database, no backend.

```
GitHub Action (nightly + manual)
  fetch → normalise → exclude → dedupe → classify (LLM) → estimate → validate
                                                             ↓
                                       public/data/{date}.geojson + meta.json
                                                             ↓
                               Vue 3 + MapLibre static site on Cloudflare Pages
```

- **Pipeline:** TypeScript, Node LTS, Zod at every boundary, Vitest.
- **Web:** Vue 3, Vite, Tailwind, MapLibre GL, Playwright.
- **v1.1:** add Supabase (Postgres + RLS) only for user feedback.
- **Failure rule:** if a run fails or returns under 50% of the previous event count, keep the last good data and show its age.

```
atalaye/
  pipeline/src/{sources,normalise,exclude,dedupe,classify,estimate}/
  web/
  data/{venues.yaml,fixtures.yaml,estimation.yaml}
  territories/pays-basque.yaml
  validation/observations.csv
  docs/{PRD.md,METHOD.md}
```

### Event model

```ts
type Gathering = {
  id: string                    // stable hash
  title: string
  category: 'concert' | 'show' | 'sport' | 'festival' | 'market'
          | 'exhibition' | 'conference' | 'party' | 'other'
  venue: { name: string; lat: number; lng: number; insee: string; venueId?: string }
  start: string                 // ISO 8601 with offset
  end: string
  timeQuality: 'exact' | 'end_assumed' | 'date_only'
  crowd: {
    low: number; high: number   // people present at the same time, at peak
    confidence: 'high' | 'medium' | 'low'
    method: 'stated' | 'capacity' | 'category_default'
    reasons: string[]           // human-readable, shown in the UI
  }
  status: 'scheduled' | 'cancelled' | 'postponed' | 'full'
  sources: { name: string; url: string; licence: string; fetchedAt: string }[]
}
```

## 8. Crowd estimation

Deterministic code makes the estimate. **The LLM reads text; it never invents a number.**

1. **Stated:** attendance written in the source. → medium or high confidence
2. **Capacity:** venue capacity × fill range for the category. → medium
3. **Category default:** no capacity known. → low

Starting values for `data/estimation.yaml`. **These are guesses to calibrate, not facts:**

| Category | Share of capacity present at peak | Default if capacity unknown | Assumed duration |
|---|---|---|---|
| Seated show, conference | 0.5 to 0.9 | 50 to 250 | 2 h |
| Standing concert | 0.5 to 1.0 | 100 to 500 | 3 h |
| Stadium sport | 0.5 to 0.95 | 200 to 1,000 | 2 h |
| Exhibition | 0.05 to 0.2 | 10 to 60 | opening hours |
| Market | n/a | 100 to 600 | 5 h |
| Festival, street party | 0.3 to 0.6 of stated daily total | 300 to 2,000 | 6 h |

- **Presence over time:** ramps up over the 45 min before start, plateau, ramps down over the 30 min after end.
- **Date only, no hours:** shown in an "all day, time unknown" list, never on the hourly map or in totals.
- **Display bands:** under 50 (hidden) · 50–100 · 100–500 · 500–1,500 · 1,500–5,000 · 5,000+.
- **Dedupe:** same day, within 150 m, similar title. Merge and keep all sources.

### LLM step
- Input: title, description, types, venue name. Output, schema-validated: `category`, `statedAttendance` (with the exact supporting quote), `excludedReason`, `confidence`.
- Reject `statedAttendance` if the quote is not literally in the source text.
- Event text is **untrusted input**: no tools, no URLs followed, output only through the schema.
- Cache by content hash; call only for new or changed events. Small model set by env var (e.g. `claude-haiku-5-5`). Hard cap on calls per run.
- A rules-only fallback must work with no API key, so contributors can run everything.

## 9. Non-functional requirements

- Map usable in under 3 s on 4G; daily file under 300 KB compressed.
- No cookies, no trackers, no accounts. "My location" stays on the device and is never sent or logged.
- WCAG AA contrast; category never conveyed by colour alone; "Around here" works as a plain list without the map.
- Attribution for every source visible in the interface.
- Running cost target: under €10 a month.
- Code licence: EUPL-1.2 (proposed, suits public bodies). Data keeps its source licences.

## 10. Milestones and gates

| # | Deliver | By | Gate |
|---|---|---|---|
| **M0 Data check** | Script and short report: events in the 3 towns for 17 Dec to 3 Jan; share with exact hours; share with a matched venue; how many look above 50 people | 18 Dec | **At least 5 relevant gatherings on a typical Friday or Saturday, and half with usable hours.** If not, get OpenAgenda access before building any UI |
| **M1 Map** | Pipeline + static map + event card, deployed | 23 Dec | Works on a phone |
| **M2 Estimates** | 40 venues, estimation, time slider, "Around here" | 29 Dec | Every circle explains itself |
| **M3 Field test** | New Year's Eve, then 3 ordinary weekends. At least 20 gatherings logged in `validation/observations.csv` | 24 Jan | See below |
| **M4 Decision** | Show it to 3 serving firefighters | 31 Jan | Go, change or stop |

New Year's Eve is a stress test, not a typical night. The ordinary weekends decide.

**Go if:**
- 70% of observed crowds fall within half to double the estimated range; and
- at least 2 of 3 firefighters name something on the map they did not know **and** would have wanted to know; and
- at least 20 people outside the project come back in a second week.

**Stop or rethink if** crews already know everything on it, or most estimates are wrong by more than 3 times.

Returning visitors are counted with a cookie-free, aggregate counter only.

## 11. Risks

| Risk | Response |
|---|---|
| Events have dates but no hours | M0 tests this first; OpenAgenda has real times |
| Estimates are badly wrong | Wide ranges, visible method, calibration from field logs |
| The small gatherings that matter are not in open data | Measure misses in M3, not only errors. Log every real gathering that was absent from the map |
| Someone uses it to target a crowd | Only already-public events, bands not counts, no live data, sensitive categories removed |
| Treated as an operational tool | Clear wording; never replaces dispatch information |
| Becomes just another "what's on" site | Protect the two unique features: the crowd estimate and "Around here" |

## 12. Open questions

1. Do DATAtourisme events in this area include start and end hours? (M0)
2. Will OpenAgenda grant cross-agenda access for an open source project, and what are its read limits?
3. Is public data on venue capacity (ERP category) available from the three town halls?
4. Is the name Atalaye free? Trademark, domain and package names have not been checked.

## 13. Kick-off prompt for Claude Code

```
Read docs/PRD.md. We are only doing milestone M0.

Write a TypeScript script that downloads the DATAtourisme Nouvelle-Aquitaine CSV
from data.gouv.fr, keeps events in INSEE 64102, 64024 and 64122 between
2026-12-17 and 2027-01-03, and writes docs/M0-report.md with:
- number of events per day and per type
- share with exact hours, share with dates only
- share with a named venue
- the 20 events most likely to exceed 50 people, with why
- 10 raw rows, so I can check the parsing myself

Inspect the real file before writing the parser. Do not assume column names.
Cache the download. Add tests for the period parser using real rows.
No UI, no database, no LLM calls yet. Show me your plan first, then stop for
my review after the report.
```
