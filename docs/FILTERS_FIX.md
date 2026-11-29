# Homepage filters fix

Branch: `fix/homepage-filters` (from `main`).

## What was wrong

Tested in the browser against `uni_finder_1.sql`: **12 of 14 filter checks gave wrong results** before the fix, and **14 of 14 are correct** after.

| Filter | Problem | Cause |
|---|---|---|
| My Marks | Barely filtered (marks 100 still showed campuses with unknown requirements) | `"60%"` strings were ignored, `minimum_marks` (bulk-import format) was never read, missing data defaulted to 40 |
| Tuition fee | Max fee 1 lakh showed 40 of 42 campuses | Fee was read from `details.fees[0]`, often the **admission fee**; campuses without fee data were never excluded |
| Entry test | "No Test Required" showed 30 campuses (real: 11); NTS/NAT showed 6 (real: 19) | Only `details.entryTest` was read; ~1,230 imported programs store it as `entrance_test_type`, so they were wrongly treated as "No Test Required"; free text like "UOL Entry Test or NTS" never matched a filter label |
| Level → Associate Degree | 2 campuses (real: 11) | Database stores the level as `ADP`, code only looked for "associate" |
| Province | Khyber Pakhtunkhwa 2 (real 4), Islamabad 3 (real 7) | Data has both `KPK` / `Khyber Pakhtunkhwa` and `Islamabad` / `Islamabad Capital Territory` |
| Gender | Co-Education 23 (real 35) | Data has `Co-Education`, `co-education`, `Coeducational` |
| Hostel → Boys/Girls | Girls Hostel showed every campus with any hostel | Boys/Girls choice was ignored |
| Campus dashboard | Data entered by a campus didn't filter correctly | Saved `fees[0]` as the fee and crashed when `amount` was a number; test dropdown names didn't match the homepage filter |

## What changed

- `server/shared/utils/programFilters.js` (new, with tests): one normaliser that reads every `details` format and returns `semester_fee`, `min_marks` and `entry_tests` (mapped to the 8 filter labels). Unknown values stay unknown and are never guessed.
- `server/features/campus/controllers/campusController.js` (`GET /api/campuses`): uses the normaliser. Each program now also has `min_marks` and `entry_tests`. Each campus also has `hostel_genders`. All existing fields are kept.
- `client/src/features/home/pages/homepage.jsx`:
  - Marks, fee and test are checked per program. If a program is selected, only that program counts.
  - Unknown data no longer passes an active filter.
  - Province and gender values are made consistent before filtering.
  - ADP and Diploma levels now match.
  - Boys/Girls hostel filter works.
  - Fee sort puts campuses without a fee last.
- `client/src/features/campusAdmin/components/pages/ProgramDetailPage.jsx`:
  - The entry-test options are now exactly the homepage labels, and old saved values are mapped.
  - The fee saved is now the per-semester tuition row.
  - Fixed the crash when a fee amount is a number.
- `server/migrations/002_filter_data_cleanup.sql`: optional. It doesn't create or drop any tables. It sets gender to `co-education`, changes hostel `Male`/`Female` to `Boys`/`Girls`, and runs two review-only counts.

No database change is required for the filters. They read the existing data as it is.

## Known data gaps (not changed)

- 135 `campus_programs` rows belong to campuses that no longer exist.
- 134 `campus_programs` rows point to a program that no longer exists.
- About 14 campuses (mostly Riphah) have no fee, marks or test data. They only appear when those filters are off, until the campuses fill in that data from their dashboard.
