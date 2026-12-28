# Official University Website Data: Scraping, Normalization, and Import

This guide defines a safe format for collecting university, campus, and program
information from official university websites and preparing it for UniFinder's
MySQL database. It is a data-import contract, not permission to publish
unverified scraped data.

## 1. Use authoritative sources

1. Prefer the university's own domain and its official admissions, campus, and
   program pages. An official prospectus or PDF linked from that domain is also
   acceptable.
2. Use HEC data only for fields that HEC actually publishes, such as HEC rank
   or listing status. Do not infer HEC approval from a university website.
3. Save the exact source URL, retrieval time, and evidence for each fact. A
   university homepage is not sufficient evidence for every campus or program.
4. Respect the website's terms, `robots.txt`, rate limits, and copyright
   notices. Use a low request rate, identify the scraper where appropriate, and
   do not bypass logins, CAPTCHAs, access controls, or blocks.
5. Collect only public, necessary institutional facts. Do not import personal
   information merely because it appears on a page.

If a source is missing, ambiguous, or contradictory, keep the value unknown
(`null`) and flag it for review. Do not guess, silently choose between
conflicting official pages, or convert unknown values to zero.

## 2. Import scope and database entities

The main schema is defined in [`server/shared/schema.js`](../server/shared/schema.js).
The current program importer and its normalization rules are in
[`server/seeds/seedPrograms.js`](../server/seeds/seedPrograms.js), with degree
aliases in [`server/data/degree_map.json`](../server/data/degree_map.json).
Campus-specific program offerings use `campus_programs`; their structured
details are JSON, as shown in
[`server/seeds/fillCampusProgramDetails.js`](../server/seeds/fillCampusProgramDetails.js).

| Entity | Database table | Import meaning |
| --- | --- | --- |
| University | `universities` | One institution; retain the official display name. |
| University profile | `university_profiles` | Optional longer profile and admissions contact fields. |
| Campus | `campuses` | One physical/official campus, linked by `university_id`. |
| Program | `programs` | A university-level canonical degree/program, linked by `university_id`. |
| Campus offering | `campus_programs` | A program actually offered at a particular `campus_id`; link to `program_id`. |

Do not create a duplicate university, campus, or program just because its
official website has a second page or alternate spelling. Resolve the parent
university and campus first, then link child records by their database IDs.

## 3. Field and data-type contract

Types below reflect the project schema. Confirm the **live** database with
`SHOW CREATE TABLE <table>` before an import: the application has additive
migrations, so an old database may not exactly match the current schema file.

### Universities

| Field | MySQL type | Normalized value |
| --- | --- | --- |
| `id` | `VARCHAR(255)` | Stable database ID (UUID string recommended); never use the scraped name as the ID. |
| `name` | `VARCHAR(200)` | Official display name, trimmed; preserve its readable capitalization. |
| `normalized_name` | `VARCHAR(200)` | Matching key only: lowercase, punctuation/non-ASCII characters converted to spaces, repeated spaces collapsed, then trimmed. Keep the display name separately. Review collisions before using it to match. |
| `hec_rank` | `INT NULL` | Whole-number HEC rank only; unknown is `NULL`, not `0` or a rank string. |
| `university_type` | `VARCHAR(30) NULL` | A consistent source-backed label (for example, `Public` or `Private`); do not invent new synonyms. |
| `website` / `website_url` | `VARCHAR(200)` / `VARCHAR(500)` | Absolute `https://` URL, no surrounding whitespace. |
| `email` / `admissions_email` | `VARCHAR(254)` | Trimmed address; lowercase for matching/storage. Validate format; don't invent one from a domain. |
| `phone` / `admissions_phone` | `VARCHAR(50)` | Text, not a number. Keep country/area code; normalize whitespace and punctuation consistently without dropping leading `+` or zeroes. |
| `established_year` | `VARCHAR(10)` in `universities`; `INT NULL` in `university_profiles` | Four-digit year (`YYYY`) when verified. For the `INT` field, bind an integer, not a formatted date. |
| `campus_count` | `INT` | Non-negative whole-number count verified from the source. Unknown must be reviewed before import; do not treat an absent count as zero. |
| `campuses_text`, `campuses` | `TEXT` | Human-readable legacy/display text only. Do not use these fields as the canonical campus records for filters. |
| `description`, `about_text`, `mission`, `vision` | `TEXT` | Plain UTF-8 text; preserve meaning, remove navigation/footer boilerplate. |

### Campuses

| Field | MySQL type | Normalized value |
| --- | --- | --- |
| `id`, `university_id` | `VARCHAR(255)` | Stable IDs; `university_id` must resolve to an existing university. |
| `name` | `VARCHAR(200)` | Official campus name, trimmed. Keep city/province in their own fields. |
| `city`, `province` | `VARCHAR(100)` each | Consistent canonical place names; trim and use consistent spelling/case. |
| `address` | `TEXT` | UTF-8 text; preserve address components and order rather than concatenating unrelated values. |
| `phone`, `whatsapp` | `VARCHAR(50)` | Phone strings; never numeric types. |
| `email` | `VARCHAR(150)` | Validated address or `NULL`. |
| `lat`, `lng` | `DECIMAL(10,8)`, `DECIMAL(11,8)` respectively | Decimal numbers, not strings; latitude in `[-90, 90]`, longitude in `[-180, 180]`. Preserve the source precision; reject swapped/out-of-range coordinates. |
| `is_main`, `hostel_available`, `shift_morning`, `shift_evening`, `shift_weekend` | `TINYINT(1)` | Integer `0` or `1`, never `"yes"`, `"no"`, or `"true"` strings. Unknown is not the same as false; review it before assigning a boolean. |
| `admission_open`, `admission_close`, `classes_start` | `DATE` | `YYYY-MM-DD` only. Do not store `DD/MM/YYYY`, display labels, or timezone-bearing timestamps in a `DATE` column. |
| `students` | `VARCHAR(50)` | Display-only text unless the source provides a precise count and the schema is deliberately migrated to a numeric field. |

### Programs and campus offerings

| Field | MySQL type | Normalized value |
| --- | --- | --- |
| `programs.id`, `university_id` | `VARCHAR(255)` | Stable IDs; parent university must exist. |
| `name` | `VARCHAR(255)` | Canonical program name without degree prefix when the importer can confidently separate it. |
| `original_name` | `VARCHAR(500)` | Exact trimmed name as published by the source; keep it for audit/matching. |
| `degree_type` | `VARCHAR(30)` | Canonical degree label such as `BS`, `BBA`, `MS`, `MPhil`, `PhD`, `ADP`, or `Diploma`; map aliases using `degree_map.json`. |
| `level` | `ENUM('Undergraduate','MS','MPhil','PhD','ADP','Diploma') NULL` | Use exactly one of these values and exact casing. If the level cannot be resolved, flag the row; do not insert an arbitrary enum value. |
| `specialization` | `VARCHAR(255) NULL` | Trimmed specialization only; `NULL` if absent. |
| `track` | `VARCHAR(100) NULL` | Consistent values such as `Regular Track` or `Weekend Track`; don't combine with duration. |
| `extra` | `JSON NULL` | Valid JSON object for useful source fields with no dedicated column. Avoid duplicating normalized/filterable fields here. |
| `campus_programs.campus_id`, `program_id` | `VARCHAR(255)` | Must resolve to existing campus and program records. Unique per campus/program pair. |
| `campus_programs.duration` | `VARCHAR(100)` | Consistent human-readable duration such as `4 Years` or `1.5 Years`; don't put fees or intake here. |
| `campus_programs.fee` | `VARCHAR(100)` | Legacy display text only. Don't use this field for numeric fee filtering. |
| `campus_programs.details` | `JSON` | Valid JSON object using the structure below. Numeric filter values must be JSON numbers, not strings. |
| `campus_programs.shifts` | `VARCHAR(100)` | Consistent labels (for example `Morning`, `Evening`, `Weekend`); use `NULL` if unknown. |
| `campus_programs.status` | `VARCHAR(20)` | New scraped offerings should start as `draft` for review, not be auto-published. |

The application reads structured offering data such as `details.fees`,
`details.eligibility`, and (for semester-fee filtering) the numeric root key
`details.semester_fee`. Keep these keys and types stable:

```json
{
  "eligibility": [
    {
      "qualification": "Intermediate",
      "minPct": 50,
      "subjects": "Pre-Engineering or equivalent",
      "note": null
    }
  ],
  "entryTest": "University Test",
  "testBody": "University",
  "entryNote": null,
  "interviewOn": false,
  "interviewNote": null,
  "fees": [
    {
      "head": "Tuition Fee",
      "amount": 125000,
      "frequency": "Per Semester"
    },
    {
      "head": "Admission Fee",
      "amount": 25000,
      "frequency": "One Time"
    }
  ],
  "semester_fee": 125000
}
```

This is a shape example, not real university data. Use `amount` and
`semester_fee` as JSON numbers only when the source explicitly establishes a
PKR amount and fee period. Strip thousands separators and currency symbols
before parsing (`"125,000 PKR"` -> `125000` only after verifying currency and
period). Never parse a range or a fee with unclear period as a single amount.
Keep such values in source evidence for manual review; don't let them enter
numeric filters. Preserve one-time, annual, and per-semester fees as distinct
fee rows. Do not silently add or multiply fees.

## 4. Normalization rules to prevent filter and insert glitches

- **Missing values:** Use SQL `NULL` / JSON `null` for unknown optional facts.
  Do not use empty strings, `"N/A"`, `"unknown"`, `"-"`, or `0` as substitutes.
  Required fields must be resolved or the row must be rejected for review.
- **Strings:** Decode HTML entities, trim leading/trailing whitespace, use
  UTF-8, and remove only page boilerplate. Preserve official names and meaning.
  Do not truncate to fit a `VARCHAR`; flag over-length values for review.
- **Numbers:** Parse with a strict locale-aware parser. Remove grouping commas
  only when they are thousands separators. Reject non-finite numbers,
  ambiguous ranges, and values outside known bounds. Bind integers as integers
  and decimal columns as decimal-compatible values, not formatted strings.
- **Booleans:** Convert a verified source value to integer `0` or `1`; don't
  infer false from a missing value.
- **Dates:** Parse to a real calendar date and bind `YYYY-MM-DD`. Resolve
  ambiguous day/month ordering from the source locale or reject for review.
- **Enums and categories:** Map source synonyms to the exact allowed values
  before insertion. Never insert source text directly into an enum.
- **JSON:** Serialize an object/array once, validate it with a JSON parser, and
  ensure numeric fields remain numbers. Do not double-encode JSON as a quoted
  JSON string.
- **Duplicates:** Match university by reviewed `normalized_name`; campus by
  `(university_id, reviewed campus identity)`; program by
  `(university_id, name, level, specialization, track)`; offering by
  `(campus_id, program_id)`. Report ambiguous matches instead of picking the
  first result. The project has unique keys on normalized university/program
  identities and campus/program offerings.
- **Provenance:** Keep a sidecar CSV/JSONL record for every imported entity with
  `entity_type`, source URL, retrieval timestamp in UTC ISO 8601
  (`YYYY-MM-DDTHH:mm:ssZ`), source text/evidence, parser version, and review
  status. These provenance fields are not all columns in the current database
  schema; do not silently add them to inserts.

## 5. Safe scrape-to-import workflow

1. **Inspect schema:** Check live `SHOW CREATE TABLE` output, indexes, enum
   values, foreign keys, and the target environment. Do not assume the current
   local schema file proves production has the same migration state.
2. **Build an inventory:** Resolve university and campus identities in the DB.
   Record source pages and what fields each page can support.
3. **Capture raw evidence:** Save fetched HTML/PDF references and extracted
   source values separately from normalized rows. Never scrape directly into
   production tables.
4. **Normalize and validate:** Apply the contract above, verify required
   fields, lengths, types, enum values, date/coordinate ranges, JSON shape,
   parent IDs, and duplicates. Produce a report of rejected/ambiguous rows.
5. **Review a dry run:** Print a before/after preview and counts for inserts,
   updates, skips, and failures. Compare important facts (rank, dates, fee
   frequency, campus/program relationships) against the cited official pages.
6. **Back up and apply:** Back up the target tables. Use parameterized SQL
   statements, a transaction where feasible, and an idempotent upsert keyed on
   the reviewed natural key. Do not interpolate scraped values into SQL.
   Update only fields owned by the import; never overwrite user/admin-managed
   profile data or delete records merely because a page stopped listing them.
7. **Verify after import:** Re-query inserted rows and check counts, parent
   links, enum values, NULLs, JSON types, and the actual filter queries. Keep an
   import log with source, timestamp, counts, and errors; roll back on
   mismatches.
8. **Publish only after review:** Keep newly discovered offerings as drafts
   until a human has verified the official source and approved the data.

Example parameterized insert (bind values with the project's DB driver; do
not concatenate scraped strings into this SQL):

```sql
INSERT INTO programs
  (id, university_id, name, degree_type, level, specialization, track,
   original_name, status, created_via)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved', 'seed');
```

Use the application's existing seed/import conventions where applicable.
For program-level normalization, see
[`seedPrograms.js`](../server/seeds/seedPrograms.js); for offering detail JSON,
see [`fillCampusProgramDetails.js`](../server/seeds/fillCampusProgramDetails.js).
Neither script substitutes for a source review and dry run.

## 6. Ready-to-import checklist

- [ ] Every imported fact has an official source URL and retrieval timestamp.
- [ ] University/campus/program matches are unique and parent IDs exist.
- [ ] Required names are non-empty and fit their column sizes.
- [ ] Enums use exact allowed values; booleans are `0`/`1`.
- [ ] Dates are valid `YYYY-MM-DD`; coordinates are in range and not swapped.
- [ ] Numeric fees are parsed, currency/period are known, and JSON values are numbers.
- [ ] Unknown values are `NULL`, not fabricated values or placeholder strings.
- [ ] No duplicate natural keys, truncations, malformed JSON, or unresolved rows.
- [ ] Dry-run report and backup are available; imported offerings remain drafts.
- [ ] Post-import queries confirm expected filter behavior without data loss.
