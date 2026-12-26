# UI Change Log — UniFinder FYP

This file records every file touched and exactly what was changed.
**No backend logic, API calls, routes, or data handling was modified.**
All changes are purely CSS classes, layout, and icon replacements.

---

## Session 1 — Initial UI Polish Pass

### `src/app/styles/index.css`
- Added global typography scale: `h1`→`text-2xl/3xl`, `h2`→`text-xl/2xl`, `h3`→`text-lg`, `p`→`text-sm text-slate-600`
- Added utility component classes: `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.input-field`, `.card`, `.page-title`, `.section-title`, `.label-sm`
- Changed body base color from `text-gray-900` → `text-slate-800`

### `src/features/landing/pages/landing.jsx`
- Replaced flat `bg-opacity-45` overlay → `bg-gradient-to-b from-black/60 via-black/50 to-black/70` for better text contrast
- Added eyebrow badge: "Your next chapter starts here"
- Changed `<h2>` → `<h1>` with tagline "Find the university that feels like **your future.**"
- Added subtitle paragraph below headline

### `src/features/home/pages/homepage.jsx`
- Same overlay fix as landing page
- Unique tagline: "Discover your **perfect campus.**"
- Added subtitle: "Filter by program, city, or university — and compare side by side."
- Campus card: `line-clamp-1` → `line-clamp-2` on campus name
- Campus card: university name link given `truncate w-full` to prevent overflow

### `src/features/university/components/universityCampuses.jsx`
- Removed horizontal carousel layout entirely
- Converted to `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` responsive grid
- Removed `useRef`, `ChevronLeft`, `ChevronRight`, scroll arrow buttons, `scroll()` function
- Campus name: added `line-clamp-2` + `title` tooltip
- Location: added `truncate` to prevent text overflow

### `src/features/landing/components/Hostels.jsx`
- Hostel marquee animation slowed: `35s` → `70s`
- Reduced-motion version: `90s` → `180s`

### `src/features/universityAdmin/components/OverviewSection.jsx`
- Replaced `icon="✅"` emoji → `<CheckCircle2>` lucide icon (green, `strokeWidth={1.5}`)
- Added `CheckCircle2` to lucide imports
- Stat value font: `font-bold` → `font-semibold` on stat number cards

### `src/features/universityAdmin/components/ui.jsx`
- `EmptyState`: updated to accept both string emojis and React node icons
- `PageHeader` title: `text-2xl` → `text-xl`
- `StatCard` value: `font-bold` → `font-semibold`

### `src/features/universityAdmin/components/ActivityLogSection.jsx`
- Replaced two native `<input type="date">` elements with the custom `DatePicker` component
- Added import: `import DatePicker from "../../profile/components/DatePicker"`
- Added `cursor-pointer` to select dropdown

### `src/features/campusAdmin/components/Layout.jsx`
- Page title in `Header`: `text-2xl` → `text-xl`

### `src/features/campus/pages/CompareCampusesPage.jsx`
- Scholarship modal: full restructure
  - Changed `max-h-[80vh]` → `style={{ maxHeight: "85vh" }}`
  - Modal now has fixed header + scrollable body + close footer
  - Each scholarship card: name on its own full-width line, type tag and coverage badge on row below — eliminates name wrapping caused by flex layout
  - "View Details →" text removed, replaced with clean "View Details" button
  - Used `campuses[drawer].university_name` in modal header for context

### `src/features/campus/components/Scholarships.jsx`
- Switched from `divide-y` list → individual `rounded-xl` cards with hover states
- Coverage badge: `rounded-md` → `rounded-full` with orange border
- Type: now rendered as small uppercase label above name
- Added `active:scale-95` to filter type buttons

### `src/features/landing/components/ProblemFuture.jsx`
- Removed `❌` emoji from "Traditional Way" button
- Removed `✅` emoji from "The UniFinder Way" button

### `src/features/admin/pages/AdminDashboard.jsx`
- Logout flash message: removed `👋` emoji from both variants

### `src/shared/components/Navbar.jsx`
- Added `ChevronDown` to lucide imports
- "Uni Finder" (with space) → "UniFinder" in logo text
- Log In button: `rounded-lg` → `rounded-xl` + `active:scale-95` + `transition-all duration-150`
- Sign Up button: replaced `▾` text chevron → `<ChevronDown>` lucide icon, same button style
- Mobile nav Log In button: same style fix

### `src/features/auth/pages/Login.jsx`
- Logo text: "Uni Finder" → "UniFinder"

### `src/features/auth/pages/Signup.jsx`
- Logo text (all 3 occurrences): "Uni Finder" → "UniFinder"

### `src/features/auth/pages/ResetPassword.jsx`
- Logo text: "Uni Finder" → "UniFinder"

---

## Session 2 — Vertical Centering, Role Picker, Overflow, Icons, SearchBar

### `src/features/auth/pages/Login.jsx`
- Card wrapper: `min-h-[560px]` → `min-h-0` so card height is content-driven and always has visible space top and bottom on any screen size
- Outer padding: `p-4` → `p-4 sm:p-6`
- Inner form panel padding: `py-[40px]` → `py-10`

### `src/features/auth/pages/Signup.jsx`
- **Role picker card**: `min-h-[560px]` → `min-h-0`, outer `p-4` → `p-4 sm:p-6`
- **Role picker left image panel**: removed overlay text block ("Pakistan's smartest university platform" and subtitle) entirely — no more text on top of image
- **Form page card**: same `min-h-[560px]` → `min-h-0` fix
- Inner panel padding: `py-[40px]` → `py-10`

### `src/features/campusAdmin/components/pages/CampusHostelsPage.jsx`
- Added lucide imports: `Banknote`, `Phone`, `TriangleAlert`
- `HostelCard`: replaced `🛏` emoji → `<BedDouble size={12}>` lucide icon
- `HostelCard`: replaced `💰` emoji → `<Banknote size={12}>` lucide icon
- `HostelCard`: replaced `📍` emoji → `<MapPin size={12}>` lucide icon
- `HostelCard`: replaced `📞` emoji → `<Phone size={12}>` lucide icon
- `CoordPreview`: replaced `⚠` emoji → `<TriangleAlert size={11}>` lucide icon
- `CoordPreview`: replaced `✓` text → `<MapPin size={11}>` lucide icon

### `src/features/university/components/universityCampuses.jsx`
- Campus name: added `line-clamp-2` + `title` tooltip for long names like "University of Lahore"
- Location: wrapped in `min-w-0` container + `truncate` on span

### `src/shared/components/SearchBar.jsx`
- Removed `MapPin` import (was used for `PinIcon` in dropdown options — added clutter)
- Removed `PinIcon` component
- `OptionList` (city/generic): removed `<PinIcon>` from each option, options now truncate with `title` tooltip
- **Program field (desktop)**: added `ChevronDown` arrow to match City and University fields; added clear `X` button when a program is typed/selected; label now turns orange when active
- **Program field (mobile)**: label now turns orange when active
- University dropdown options: added `truncate` + `title` tooltip so long names (e.g. "National University of Computer and Emerging Sciences") never wrap

---

## What was NOT changed
- Zero API calls modified
- Zero route definitions modified
- Zero authentication/authorization logic modified
- Zero database queries modified
- Zero form validation logic modified
- Zero data transformation functions modified
- Zero backend files touched

---

## Session 3 — All 4 Dashboards Standardized + Full Responsiveness

### `src/features/universityAdmin/components/Layout.jsx`
- Sidebar width: `w-60 xl:w-64` → `w-64` (matches campus, hostel, superadmin)
- User avatar: `bg-slate-700 text-slate-300` → `bg-orange-500 text-white` (matches campus + hostel owner)
- Header border: `border-slate-100` → `border-gray-200` (matches all others)
- Footer border: `border-slate-100` → `border-gray-200`

### `src/features/admin/pages/AdminDashboard.jsx`
- Nav item text: `text-[13px]` → `text-sm` (matches campus, hostel, university)
- User avatar: `bg-orange-600` → `bg-orange-500`
- Logout button: `rounded-lg` → `rounded-xl` (matches all others)
- Header: removed `lg:px-8` third breakpoint padding — standardized to `px-4 sm:px-6`
- Header: removed `shadow-sm` (other dashboards don't have it)
- Main content: `p-4 sm:p-6 lg:p-8` → `p-4 sm:p-6`

### `src/features/hostel/owner/HostelOwnerLayout.jsx`
- Header title: `text-2xl` → `text-xl` (matches university + campus admin)
- Main content padding: `px-5 py-8 sm:px-8` → `px-4 sm:px-6 py-4 sm:py-6` (consistent, responsive)

### `src/features/hostel/pages/HostelOwnerDashboard.jsx`
- Logout flash message: removed `👋` emoji
- "Register hostel" button: `bg-[#ff6a00] hover:bg-[#e65f00]` → `bg-orange-500 hover:bg-orange-600`
- "+ Add Hostel" button: same color fix

### Hostel owner sub-files (OverviewSection, ListingSection, ListingSections, ProfileSection, ListingPreviewSection, HostelRegistrationStatusPage, HostelDetailPage)
- All `bg-[#ff6a00]` → `bg-orange-500` (Tailwind token, matches the rest of the app)
- All `hover:bg-[#e65f00]` → `hover:bg-orange-600`
- All `text-[#ff6a00]` → `text-orange-500`
- All `focus:border-[#ff6a00]` → `focus:border-orange-500`
- All `accent-[#ff6a00]` → `accent-orange-500`
- All `border-[#ff6a00]` → `border-orange-500`

**No backend logic, routes, API calls, or data handling was modified in any file above.**
