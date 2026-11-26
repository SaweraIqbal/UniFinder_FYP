# UniFinder — Project Status Report

**Project:** UniFinder — Centralized University Admission & Accommodation Platform  
**Institution:** Riphah International University, Lahore  
**Team:** Sawera Iqbal (50257) · Ali Haider (48067)  
**Supervisor:** DR Sheheryar Malik  
**Stack:** React 19 · Node.js · Express 5 · MySQL2 · Tailwind CSS · Vite · Docker  

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack — Actual vs Documented](#2-tech-stack--actual-vs-documented)
3. [System Roles](#3-system-roles)
4. [Database Schema Overview](#4-database-schema-overview)
5. [Feature Analysis](#5-feature-analysis)
   - 5.1 [Authentication & Authorization](#51-authentication--authorization)
   - 5.2 [Student Module](#52-student-module)
   - 5.3 [University Module](#53-university-module)
   - 5.4 [Campus Module](#54-campus-module)
   - 5.5 [Hostel Module](#55-hostel-module)
   - 5.6 [Admin Module](#56-admin-module)
   - 5.7 [Program Search](#57-program-search)
   - 5.8 [Campus Comparison & Commute Calculator](#58-campus-comparison--commute-calculator)
6. [Planned Features — Not Yet Implemented](#6-planned-features--not-yet-implemented)
   - 6.1 [Student Application Flow](#61-student-application-flow)
   - 6.2 [Hostel Booking Flow](#62-hostel-booking-flow)
   - 6.3 [Reviews & Ratings](#63-reviews--ratings)
   - 6.4 [Merit Calculator](#64-merit-calculator)
7. [Critical Blockers](#7-critical-blockers)
8. [Document vs Code Conflicts](#8-document-vs-code-conflicts)
9. [Implementation Health Summary](#9-implementation-health-summary)
10. [What Remains To Be Done](#10-what-remains-to-be-done)

---

## 1. Project Overview

UniFinder is a centralized digital platform that connects students, universities, campuses, and accommodation providers in Pakistan. It replaces fragmented admission portals with a single ecosystem offering university discovery, merit evaluation, hostel listings, and logistical planning.

**Core value propositions from SRS:**

| Proposition | Status |
|---|---|
| Centralized university/campus search with filters | ✅ Implemented |
| Transparent fee structures & merit evaluation | ✅ Implemented (fee + program details per campus) |
| Verified hostel listings with amenities | ✅ Implemented |
| Commute & Budget Calculator | ⚠️ Implemented inside Compare page — not standalone |
| One-Profile, Multi-Apply workflow | ⚠️ Profile complete — application submission pending |
| Moderated Reviews & Ratings | 🔲 Not yet implemented |

---

## 2. Tech Stack — Actual vs Documented

| Component | SRS Documents | Actual Code |
|---|---|---|
| Frontend | React.js + Figma | React 19 + Tailwind CSS + Vite |
| Backend | Node.js + Express | Node.js + Express 5 |
| Primary Database | MySQL | MySQL2 ✅ |
| File/Object Storage | AWS Object Storage (S3) | Local filesystem via Multer ⚠️ |
| Deployment | Docker + AWS | Dockerfile + docker-compose — no AWS config ⚠️ |
| Authentication | JWT | jsonwebtoken + bcryptjs ✅ |
| Maps & Routing | Not specified | Leaflet + OpenRouteService API + OSRM fallback ✅ |
| Email | Not specified | Nodemailer (SMTP) ✅ |
| Charts | Not specified | Recharts ✅ |

> **Document correction needed:** All SRS references to "Object Storage" and "AWS deployment" should be updated to reflect local filesystem storage with Multer and Dockerized local deployment.

---

## 3. System Roles

The SRS defines 4 actors. The implementation adds a 5th:

| Role | SRS | Implemented | Description |
|---|---|---|---|
| `student` | ✅ | ✅ | Searches, compares, applies, books |
| `university` | ✅ | ✅ | Manages university profile, programs, campus approvals |
| `campus` | ❌ Not in SRS | ✅ | Manages campus profile, programs, facilities, societies |
| `hostel` | ✅ | ✅ | Private hostel owner — registers and manages listings |
| `campus_hostel` | ❌ Not in SRS | ✅ | University-linked hostel owner |
| `admin` | ✅ | ✅ | Super admin — verifies all entities, manages platform |

> **Document correction needed:** Add `campus` and `campus_hostel` as system actors in Chapter 2 (User Classes) and Chapter 3 (Use Cases).

---

## 4. Database Schema Overview

All tables auto-created on boot using `IF NOT EXISTS` with additive column migrations guarded by `information_schema` checks. Never destructive on existing data.

### Core Tables

| Table | Purpose |
|---|---|
| `Student_signup` | All user accounts (all 5 roles) |
| `Student_Profile` | Student personal information |
| `student_academic_records` | Matric / Intermediate / Bachelor / MS records per student |
| `student_test_scores` | GAT, SAT, NTS, MDCAT etc. |
| `student_research_profile` | Research interests, SOP URL, proposal URL, ORCID |
| `student_references` | Referee contacts |
| `student_experience` | Work experience, achievements, CV upload |
| `student_publications` | Journal/conference publications |
| `student_admission_preferences` | Target level, preferred programs/cities |
| `email_verification_tokens` | SHA-256 hashed tokens, 24h TTL |
| `password_reset_tokens` | SHA-256 hashed tokens, 1h TTL |
| `notifications` | In-app + email notification store |

### University & Campus Tables

| Table | Purpose |
|---|---|
| `universities` | HEC-seeded master list (read-only baseline) |
| `university_profiles` | Editable profile layer (never overwrites HEC seed data) |
| `university_images` | University gallery images |
| `applications` | University admin registration applications with reference numbers |
| `university_verification` | Email-confirmed applications awaiting admin review |
| `programs` | University-level program catalog (approved / pending / rejected) |
| `campuses` | Campus entity per university |
| `campus_registrations` | Campus admin registration requests |
| `campus_programs` | Programs offered at a campus (with fee, shifts, rich detail JSON) |
| `campus_facilities` | Facilities selected per campus (JSON array of IDs + transport routes) |
| `campus_societies` | Student societies per campus |
| `campus_images` | Campus gallery images |
| `activity_log` | All admin/university actions timestamped per university |
| `program_catalog` | Deduplicated program name index for search autocomplete |

### Hostel Tables

| Table | Purpose |
|---|---|
| `hostels` | Hostel master record (private or university-linked) |
| `hostel_rooms` | Room types, beds, monthly rent per hostel |
| `hostel_photos` | Photos with cover flag per hostel |
| `hostel_listing_details` | Description, amenities JSON, mess details, rules |
| `hostel_documents` | Verification documents (CNIC, ownership proof etc.) |
| `hostel_approvals` | Approval decisions by campus / university / admin |
| `campus_hostels` | Campus-linked hostel records |
| `campus_hostel_photos` | Photos for campus-linked hostels |

---

## 5. Feature Analysis

### 5.1 Authentication & Authorization

> **SRS:** REQ-AUTH-1 to REQ-AUTH-8  
> **Blocker note:** `server.js` and `adminController.js` contain unresolved git merge markers — backend will not start until fixed.

| Requirement | Implementation | Status |
|---|---|---|
| REQ-AUTH-1: Register with email + password | `signup()` → inserts into `Student_signup` with role | ✅ |
| REQ-AUTH-2: Validate email format & password strength | `normalizeEmail()` + regex `/^.{8,}$/` | ⚠️ Length only — no uppercase/symbol check |
| REQ-AUTH-3: Send verification email | SHA-256 hashed token, 24h TTL, resend with 60s cooldown, auto-cleanup scheduler every 5 min | ✅ Exceeds SRS |
| REQ-AUTH-4: Login with valid credentials | bcrypt compare → JWT (1 day expiry), blocked if email not verified | ✅ |
| REQ-AUTH-5: Error messages for invalid input | Specific 400/401/403/404/409 messages per failure case | ✅ |
| REQ-AUTH-6: Forgot password | Obfuscated 200 response regardless of email existence (prevents enumeration) | ✅ |
| REQ-AUTH-7: Reset password via email link | SHA-256 token, 1h TTL, single-use `used_at` flag | ✅ |
| REQ-AUTH-8: Encrypt passwords | bcrypt salt 10 | ✅ |

**Implemented beyond SRS:**
- 5 roles in one `Student_signup` table
- Automatic expiry cleanup for unverified signups (runs every 5 minutes)
- Email delivery retry logic (2 attempts, 1.5s gap)
- JWT embeds `university_id` for university role at login time

**SRS document issue:** "Authentication System" and "Authorization System" are written as two separate features with identical requirement IDs REQ-AUTH-1 to REQ-AUTH-8 — this is a copy-paste duplication. Merge into one feature.

---

### 5.2 Student Module

> **SRS:** REQ-STD-1 to REQ-STD-8

#### 5.2.1 Student Profile (REQ-STD-1, REQ-STD-2)

The profile is split across 9 database tables and managed by `studentProfileController.js`.

**Personal Information** (`Student_Profile` table)

| Field Group | Fields | Status |
|---|---|---|
| Identity | full_name, father_name, DOB, gender, CNIC | ✅ |
| Contact | mobile, address, city | ✅ |
| Background | nationality, domicile province/district, religion, blood group | ✅ |
| Special | disability notes, guardian contact | ✅ |
| Media | photo URL, CNIC document URL | ✅ |
| Target | target level (BS / MS / MPhil / PhD / ADP) | ✅ |

> CNIC is masked on read (`XXXXX-XXXXXXX-1`). Mobile is masked (`03XX-XXXXX12`). A separate `/edit` endpoint returns unmasked values for form population. Neither CNIC values nor mobile values are logged.

**Academic Records** (`student_academic_records`)

| Level Type | Tracked Fields |
|---|---|
| Matric | Marks/total, board, group, roll no., O-level flag |
| Intermediate | Marks/total, board, group, pre-engineering/pre-medical |
| Bachelor | CGPA/scale or marks, degree program, institution |
| MS/MPhil | CGPA, thesis title, supervisor |
| PhD | CGPA, thesis title, supervisor |

Validation: marks_obtained ≤ marks_total, end_year ≥ start_year, CGPA ≤ scale.

**Additional Profile Sections**

| Section | Table | Status |
|---|---|---|
| Entry test scores (GAT, NTS, SAT, MDCAT etc.) | `student_test_scores` | ✅ |
| Research profile (interests, SOP, proposal, ORCID, Google Scholar) | `student_research_profile` | ✅ |
| Publications (journal, conference, DOI, HEC category) | `student_publications` | ✅ |
| References (name, designation, institution, email, phone) | `student_references` | ✅ |
| Experience & achievements (work, CV, certificates) | `student_experience` | ✅ |
| Admission preferences (target level, programs, cities) | `student_admission_preferences` | ✅ |

**Documents Vault** (`studentFilesController.js`)

- Sensitive documents (CNIC scan, transcripts) stored at `/uploads/students/{userId}/` — **not served as static files**
- Only accessible via authenticated `GET /api/student/files/:filename` endpoint
- Student avatar stored separately at `/uploads/students/avatars/` — served publicly (safe, no PII)

**Profile Completeness Scoring** *(not in SRS — implemented feature)*

A weighted 0–100% algorithm across 7 sections, recalculated on demand and persisted to `Student_Profile.profile_completeness`:

| Section | Weight | Logic |
|---|---|---|
| Personal info | 25 pts | 13 required fields checked |
| Academic records | 30 pts | Required level types vary by target degree |
| Entry tests | 10 pts | GAT required for MS/MPhil/PhD; optional for BS |
| Research profile | 15 pts | Only scored for MS/MPhil/PhD; full credit otherwise |
| References | 10 pts | ≥2 refs required for MPhil/PhD |
| Experience / CV | 5 pts | CV required for MS/MPhil/PhD |
| Admission preferences | 5 pts | Any preference set |

Displayed as `ProfileReadinessCard.jsx` in the student profile UI.

> **Document addition needed:** Add Profile Completeness Scoring as REQ-STD-9 in the SRS.

#### 5.2.2 Search & Filter (REQ-STD-3, REQ-STD-4)

- Program search with level filter → `ProgramSearchResults.jsx`
- Campus search result cards with program count, fees, location
- MD5-cached search results (5-minute TTL, max 500 entries)
- Autocomplete suggestions from `program_catalog` table

#### 5.2.3 University Comparison (REQ-STD-5)

Covered in detail in [Section 5.8](#58-campus-comparison--commute-calculator).

---

### 5.3 University Module

> **SRS:** REQ-UNI-1 to REQ-UNI-5

#### University Admin Registration Flow *(production-grade, beyond SRS)*

1. University account signup (role = `university`)
2. Submit admin application: full name, designation, official email, phone, optional authorization letter (PDF/JPG/PNG, file magic-byte verified)
3. Rate limit: max 3 applications per 24h per email/IP
4. Email domain validated against `oric_domain` from HEC data — public email providers (Gmail, Yahoo, Hotmail etc.) blocked
5. Verification email sent with SHA-256 hashed token (24h TTL)
6. On email confirm → `university_verification` row created, admin notified
7. Admin approves → invite token emailed to official email for password setup
8. Password set → account active

Authorization letter required when: email domain doesn't match university domain, designation is "Other", university was previously rejected, or this is a resubmit after rejection.

#### Dashboard Sections

| Section | File | Status |
|---|---|---|
| Overview (KPI cards, stats) | `OverviewSection.jsx` | ✅ |
| University profile (name, tagline, about, mission, vision, contacts) | `UniversityProfileSection.jsx` | ✅ |
| Image gallery | `GallerySection.jsx` | ✅ |
| Campus registration approvals (tier-1) | `CampusApprovalsSection.jsx` | ✅ |
| Program management (add, approve campus program requests) | `ProgramsSection.jsx` + `ProgramRequestsSection.jsx` | ✅ |
| Activity log | `ActivityLogSection.jsx` | ✅ |

#### Requirements

| REQ | Status |
|---|---|
| REQ-UNI-1: Manage university profile | ✅ — edits go to `university_profiles`, never overwrite seeded HEC data |
| REQ-UNI-2: Program setup & configuration | ✅ — add programs, approve campus requests, reject with reason |
| REQ-UNI-3: Fee structure management | ✅ — fee stored per `campus_programs` row + rich detail JSON |
| REQ-UNI-4: Application review & status updates | ⚠️ — campus registrations reviewed; student applications excluded per project scope |
| REQ-UNI-5: Analytics dashboard | ✅ — Recharts KPI cards, campus count, program count, activity log |

---

### 5.4 Campus Module

> **Not in SRS — entirely new module. Needs to be added as a system feature.**

The campus sits between a university and its students/hostels. Each university can have multiple campuses. Each campus has its own admin.

#### Campus Registration Flow

1. Campus admin signup (role = `campus`)
2. Submit registration: university selection, campus name, city, type, documents
3. University admin reviews (Tier 1) → approves or rejects with reason, or requests resubmission with specific required docs
4. Super admin finalizes (Tier 2) → final approval
5. On approval → campus row auto-created in `campuses` table, campus admin redirected to dashboard

#### Campus Admin Dashboard

| Page | File | Status |
|---|---|---|
| Overview (KPIs, setup checklist, recent activity) | `OverviewPage.jsx` | ✅ |
| Campus profile (name, city, shifts, gender policy, admissions dates, announcements) | `CampusProfilePage.jsx` | ✅ |
| Program offerings (link approved programs from university catalog) | `ProgramOfferingsPage.jsx` | ✅ |
| Program rich detail (eligibility, merit criteria, scholarships, seat count, intake dates per offering) | `ProgramDetailPage.jsx` | ✅ |
| Facilities (icon-set selection + transport routes + policies) | `FacilitiesPage.jsx` | ✅ |
| Societies (name, category, description, auto-generated initials) | `SocietiesPage.jsx` | ✅ |
| Image gallery | `GalleryPage.jsx` | ✅ |
| Hostel approvals (review campus-linked hostel registration requests) | `HostelApprovalsPage.jsx` | ✅ |
| Activity log | `ActivityLogPage.jsx` | ✅ |

#### Campus Detail Page (Student View)

`CampusDetailPage.jsx` — data-driven from `GET /api/campus/:id/full`

| Section | Status |
|---|---|
| Hero (cover image, stats, admissions open/closed badge) | ✅ |
| Programs offered (with level, duration, fees) | ✅ |
| Facilities (icon grid) | ✅ |
| Transport routes | ✅ |
| Scholarships | ✅ |
| Nearby hostels (haversine distance from campus lat/lng) | ✅ |
| Map embed (Leaflet) | ✅ |
| Image gallery lightbox | ✅ |

---

### 5.5 Hostel Module

> **SRS:** REQ-HOS-1 to REQ-HOS-5

#### Hostel Types

| Type | Role | Approval path |
|---|---|---|
| Private hostel | `hostel` | Directly to super admin |
| University/campus hostel | `campus_hostel` | Campus admin → university admin → super admin |

#### Hostel Owner Dashboard

| Section | File | Status |
|---|---|---|
| Overview | `OverviewSection.jsx` | ✅ |
| Profile (name, address, lat/lng, gender, floors, warden/owner contacts) | `ProfileSection.jsx` | ✅ |
| Room listings (room type, beds per room, total rooms, available beds, monthly rent) | `ListingSection.jsx` | ✅ |
| Listing details (description, gender, amenities JSON, mess details, rules, check-in/out times) | `ListingSections.jsx` | ✅ |
| Preview (how the listing looks to students) | `ListingPreviewSection.jsx` | ✅ |

#### Requirements

| REQ | Status |
|---|---|
| REQ-HOS-1: Add hostel details | ✅ Full profile CRUD with field validation and length limits |
| REQ-HOS-2: Room inventory & pricing | ✅ `hostel_rooms` table — room type, rent, capacity, availability |
| REQ-HOS-3: Display listings to students | ✅ `PublicHostelDetailPage.jsx` with photos, amenities, map |
| REQ-HOS-4: Booking request handling | 🔲 Planned — see Section 6.2 |
| REQ-HOS-5: Auto-update room availability | 🔲 Planned — depends on booking implementation |

**Implemented beyond SRS:**
- Hostel completeness scoring (`hostelCompleteness.js`) — % complete across profile, rooms, listing, photos
- Document uploads for verification (CNIC, ownership proof, lease agreement, etc.) stored in `hostel_documents`
- Photo gallery with cover photo designation
- Approval audit trail in `hostel_approvals`
- Registration status page for owners awaiting approval

---

### 5.6 Admin Module

> **SRS:** REQ-ADM-1 to REQ-ADM-5

#### Admin Dashboard Sections

| Section | File | Status |
|---|---|---|
| University verifications | `UniversityVerifications.jsx` | ✅ |
| University profiles browse | `UniversityProfiles.jsx` | ✅ |
| Campus registrations | `CampusApprovals.jsx` | ✅ |
| Program approvals | `ProgramApprovals.jsx` | ✅ |
| Hostel approvals | `HostelReviewDashboard.jsx` | ✅ |
| Analytics | `Analytics.jsx` | ✅ |
| Activity log | `ActivityLog.jsx` | ✅ |

#### Requirements

| REQ | Status |
|---|---|
| REQ-ADM-1: Verify universities & hostels | ✅ Approve / reject / request-info with reason; invite token sent on approval |
| REQ-ADM-2: Manage user accounts | ✅ List universities with search, type filter, profile-status filter, pagination |
| REQ-ADM-3: Moderate reviews | 🔲 Planned — see Section 6.3 |
| REQ-ADM-4: Generate system reports | ⚠️ Analytics dashboard present — no downloadable CSV/PDF export |
| REQ-ADM-5: Analytics & alerts | ✅ Recharts charts + `notify.js` for real-time admin notification on new applications |

**Implemented beyond SRS:**
- Admin search controller with full-text search across universities, campuses, applications
- Campus two-tier approval (university admin tier-1 must precede super admin tier-2)
- Program request approval workflow across university and admin layers
- University registration: "request more information" status with email to applicant

---

### 5.7 Program Search

> Backend: `programSearchController.js` + `searchQuery.js`  
> Frontend: `ProgramSearchResults.jsx`

| Feature | Status |
|---|---|
| Autocomplete suggestions from `program_catalog` | ✅ |
| Filter by level (BS, MS, MPhil, PhD, ADP, Diploma) | ✅ |
| Search by program name (partial match, case-insensitive) | ✅ |
| Result shows campus count per matching program | ✅ |
| MD5-keyed server-side cache (5-minute TTL, max 500 entries) | ✅ |
| Program hierarchy query (grouped by degree type) | ✅ |
| Search indexes on `program_catalog` and `campus_programs` | ✅ (`001_program_search_indexes.sql`) |

---

### 5.8 Campus Comparison & Commute Calculator

> `CompareCampusesPage.jsx`  
> **SRS:** REQ-STD-5 (university comparison) + proposed solution "Commute & Budget Calculator"

| Feature | Status |
|---|---|
| Select up to 3 campuses for comparison | ✅ |
| Side-by-side: programs, fees, facilities, gender policy | ✅ |
| Side-by-side: scholarships, societies, transport | ✅ |
| Road-distance commute calculator per campus from user location | ✅ |
| OpenRouteService API (primary) + OSRM (fallback) | ✅ |
| Estimated travel time in minutes | ✅ |
| Nearby hostels count per campus in comparison | ✅ |

> **Document note:** The SRS lists "Commute & Budget Calculator" as a standalone proposed solution item. Currently it is embedded inside the comparison page, not a separate route. A standalone `/commute` page is listed as a remaining task.

---

## 6. Planned Features — Not Yet Implemented

These features are defined in the SRS and in the project scope. Backend infrastructure (database tables, auth middleware, email service) is already present and can be built upon directly.

---

### 6.1 Student Application Flow

> **SRS:** REQ-STD-6 (submit applications), REQ-STD-7 (admission tracking), REQ-UNI-4 (application review)  
> **Status:** 🔲 Not yet implemented

#### What needs to be built

**Backend**

```
POST   /api/student/applications          → Submit application to a campus program
GET    /api/student/applications          → List student's own applications
GET    /api/student/applications/:id      → Single application detail
DELETE /api/student/applications/:id      → Withdraw application

GET    /api/campus/:id/applications       → Campus admin: list received applications
PATCH  /api/campus/:id/applications/:appId/status   → Accept / Shortlist / Reject
```

**New table required**

```sql
CREATE TABLE student_applications (
  id              VARCHAR(36)  PRIMARY KEY,
  student_uid     VARCHAR(255) NOT NULL,  -- FK → Student_signup
  campus_id       VARCHAR(255) NOT NULL,  -- FK → campuses
  program_id      VARCHAR(255) NOT NULL,  -- FK → campus_programs
  status          ENUM('submitted','under_review','shortlisted',
                       'accepted','rejected','withdrawn')
                  NOT NULL DEFAULT 'submitted',
  applied_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
  reviewed_at     DATETIME NULL,
  reviewed_by     VARCHAR(255) NULL,
  rejection_note  TEXT NULL,
  INDEX idx_app_student  (student_uid),
  INDEX idx_app_campus   (campus_id),
  INDEX idx_app_status   (status)
);
```

**Frontend**

| Page / Component | Description |
|---|---|
| "Apply" button on CampusDetailPage | Triggers one-click apply using existing student profile |
| Application confirmation modal | Shows profile completeness warning if < 80% |
| `/applications` route in student area | Lists all submitted applications with status badges |
| Application detail page | Full application view, timeline, status history |
| Campus admin: Applications tab in dashboard | Table of received applications with filter by status |
| Email notifications | "Application received", "Status changed" emails to student |

#### One-Profile, Multi-Apply behaviour

The student profile data (academic records, documents, preferences) feeds directly into the application — no form re-entry. Profile completeness score should gate or warn before submission.

---

### 6.2 Hostel Booking Flow

> **SRS:** REQ-HOS-4 (booking requests), REQ-HOS-5 (availability update)  
> **Status:** 🔲 Not yet implemented

#### What needs to be built

**Backend**

```
POST   /api/hostels/:id/bookings          → Student submits booking request
GET    /api/student/hostel-bookings       → Student's booking history
PATCH  /api/hostels/:id/bookings/:bookId  → Owner: accept / reject
GET    /api/hostels/:id/bookings          → Owner: list all booking requests
```

**New table required**

```sql
CREATE TABLE hostel_bookings (
  id              VARCHAR(36)  PRIMARY KEY,
  hostel_id       VARCHAR(255) NOT NULL,  -- FK → hostels
  room_id         VARCHAR(255) NOT NULL,  -- FK → hostel_rooms
  student_uid     VARCHAR(255) NOT NULL,  -- FK → Student_signup
  status          ENUM('requested','accepted','rejected','cancelled')
                  NOT NULL DEFAULT 'requested',
  move_in_date    DATE         NULL,
  message         TEXT         NULL,
  owner_note      TEXT         NULL,
  requested_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  decided_at      DATETIME NULL,
  INDEX idx_booking_hostel  (hostel_id),
  INDEX idx_booking_student (student_uid),
  INDEX idx_booking_status  (status)
);
```

**Room availability update** — when a booking is accepted, `hostel_rooms.available_beds` decrements by 1. When cancelled or rejected, it increments back.

**Frontend**

| Page / Component | Description |
|---|---|
| "Request Booking" button on PublicHostelDetailPage | Opens room selection + move-in date picker |
| Booking confirmation modal | Summary of room, rent, hostel rules |
| `/hostel-bookings` in student area | Student's booking requests with status |
| Hostel owner dashboard: Bookings tab | List of incoming requests, accept/reject with note |
| Email notifications | "Booking request received" to owner, "Booking status" to student |

---

### 6.3 Reviews & Ratings

> **SRS:** REQ-STD-8 (student submits reviews), REQ-ADM-3 (admin moderates reviews)  
> **Status:** 🔲 Not yet implemented (`Reviews.jsx` UI component exists as a landing mockup only)

#### What needs to be built

**Backend**

```
POST   /api/campus/:id/reviews            → Student submits campus review
GET    /api/campus/:id/reviews            → Public: list approved reviews
PATCH  /api/admin/reviews/:id/moderate    → Admin: approve / reject / flag
DELETE /api/admin/reviews/:id             → Admin: delete review
```

**New table required**

```sql
CREATE TABLE campus_reviews (
  id              VARCHAR(36)   PRIMARY KEY,
  campus_id       VARCHAR(255)  NOT NULL,  -- FK → campuses
  student_uid     VARCHAR(255)  NOT NULL,  -- FK → Student_signup
  rating          TINYINT       NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title           VARCHAR(150)  NULL,
  body            TEXT          NOT NULL,
  academics_rating  TINYINT NULL,
  facilities_rating TINYINT NULL,
  teaching_rating   TINYINT NULL,
  status          ENUM('pending','approved','rejected','flagged')
                  NOT NULL DEFAULT 'pending',
  moderated_by    VARCHAR(255)  NULL,
  moderated_at    DATETIME      NULL,
  created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_one_review_per_campus (campus_id, student_uid),
  INDEX idx_review_campus (campus_id),
  INDEX idx_review_status (status)
);
```

**Rating algorithm** — average rating per campus computed from approved reviews only. Stored/cached in `campuses.avg_rating` and updated after each moderation action.

**Frontend**

| Page / Component | Description |
|---|---|
| Review form on CampusDetailPage | 1–5 star rating + text body + sub-ratings |
| Eligibility gate | Only students who have applied/been accepted can review (optional) |
| Reviews section on CampusDetailPage | List of approved reviews with star display |
| Average rating badge | Shown in campus header and comparison cards |
| Admin: Review Moderation panel | Table of pending reviews, approve/reject/flag |

---

### 6.4 Merit Calculator

> **SRS:** Proposed Solution — "Transparent Fee Structures and merit evaluation"  
> **Status:** 🔲 Not yet implemented

A standalone utility page where students enter their academic scores and the system calculates estimated merit for programs at selected campuses. Requires merit formula data to be stored per campus program (already partially supported by the `details` JSON column in `campus_programs`).

---

## 7. Critical Blockers

These must be resolved before the backend server can start.

### 🚨 Blocker 1 — Unresolved Git Merge Conflict Markers

The following files contain live `<<<<<<< ours / ======= / >>>>>>> theirs` markers. Node.js throws a **SyntaxError on import** and the entire backend crashes.

| File | Conflict — old path | Correct new path |
|---|---|---|
| `src/backend/server.js` | `./config/db.js` | `./shared/db.js` |
| `src/backend/features/admin/controllers/adminController.js` | `../../config/db.js` | `../../../shared/db.js` |
| `src/backend/features/campus/controllers/registrationController.js` | `../../config/db.js` | `../../../shared/db.js` |
| `src/backend/features/auth/pages/AdminDashboard.jsx` | `../../context/AuthContext.jsx` | `../../auth/AuthContext.jsx` |

**Fix:** Keep the new paths (after `=======`) and delete the old-path blocks including the markers.

### 🚨 Blocker 2 — Dead Import Paths in `server.js`

After resolving Blocker 1, two imports still reference paths that do not exist:

```js
// WRONG — these paths do not exist
import initStudentProfileSchema from "./config/studentProfileSchema.js";
import studentProfileRoutes from "./routes/auth_route/studentProfileRoutes.js";
```

```js
// CORRECT — these are the actual file locations
import initStudentProfileSchema from "./seeds/studentProfileSchema.js";
import studentProfileRoutes from "./features/auth/studentProfileRoutes.js";
```

> Note: `studentProfileRoutes.js` itself still imports from `../../controllers/auth_controller/` (old path). That internal import path also needs updating to `../controllers/`.

---

## 8. Document vs Code Conflicts

| # | Location in SRS | What document says | What code does | Action |
|---|---|---|---|---|
| 1 | Chapter 2 — System Feature 1 & 2 | Two separate features "Authentication" and "Authorization" with identical REQ-AUTH-1 to REQ-AUTH-8 | One combined auth system | Merge into single feature, remove duplicate IDs |
| 2 | Chapter 2 — Operating Environment | "Databases: MySQL, Object Storage" | MySQL2 + local filesystem (Multer) | Update to: MySQL2 + local filesystem with Docker volume mount |
| 3 | Chapter 4 — Architecture Diagram | "MERN stack + AWS cloud infrastructure" | No MongoDB, no AWS | Update to: React + Node.js + Express + MySQL, local Docker deployment |
| 4 | Chapter 2 — User Classes | 4 actors: Student, University Admin, Hostel Owner, Admin | 5 roles: adds Campus Admin | Add Campus Admin as new user class |
| 5 | Chapter 2 — System Features | No Campus module feature | Full campus module implemented | Add "Campus Module" as new system feature with REQ-CAM-1 to REQ-CAM-N |
| 6 | Chapter 2 — System Features | No profile completeness feature | Full scoring algorithm implemented | Add REQ-STD-9: Profile Completeness Scoring |
| 7 | Chapter 1 — Proposed Solution | "One-Profile, Multi-Apply workflow" presented as complete | Profile complete, application submission not yet built | Qualify as "Phase 2" or "Upcoming" |
| 8 | Chapter 2 — Product Functions | "Admission Tracking: real-time updates from Submitted to Admission Confirmed" | Not yet implemented | Mark as upcoming |
| 9 | List of Figures | All captions are placeholders ("Caption of first figure of first chapter") | — | Replace with actual figure titles |
| 10 | Gantt Chart | Present as a placeholder section | — | Fill in with actual task durations and progress |

---

## 9. Implementation Health Summary

> Excluding student applications, hostel booking, and reviews/ratings (planned for next phase).

| Module | Completeness | Quality Notes |
|---|---|---|
| Authentication | ~95% | Production-grade — hashed tokens, rate limiting, cleanup scheduler, email retry |
| Student Profile | ~85% | Exceeds SRS — 9 tables, secure PII handling, completeness scoring |
| University Registration Flow | ~90% | Authorization letter + SHA-256 token + DB transaction on email confirm |
| University Admin Dashboard | ~85% | Profile, gallery, programs, activity log solid |
| Campus Module (admin side) | ~90% | Most complete — rich program details, facilities, societies, image gallery |
| Campus Detail Page (student view) | ~85% | Programs, transport, facilities, map, nearby hostels |
| Campus Comparison + Commute | ~90% | Road distance via ORS/OSRM, side-by-side facilities, scholarships |
| Program Search | ~90% | MD5-cached, hierarchy query, suggestion endpoint, DB indexes |
| Hostel Owner Dashboard | ~80% | Profile, rooms, listing, preview solid |
| Hostel Public View | ~85% | Detail page, photos, amenities, Leaflet map |
| Admin Dashboard | ~80% | Verifications, approvals, analytics present; report export missing |
| **Overall (in-scope features)** | **~86%** | — |

---

## 10. What Remains To Be Done

### 🚨 Must Fix Now (Blockers)

| Task | File(s) |
|---|---|
| Resolve git merge conflict markers | `server.js`, `adminController.js`, `registrationController.js`, `AdminDashboard.jsx` |
| Fix `studentProfileSchema` import path in `server.js` | `server.js` → `./seeds/studentProfileSchema.js` |
| Fix `studentProfileRoutes` import path in `server.js` | `server.js` → `./features/auth/studentProfileRoutes.js` |
| Fix internal import in `studentProfileRoutes.js` | Old `controllers/auth_controller/` path → `../controllers/` |

### 🔲 Next Phase — Core Feature Completion

| Feature | Priority | Effort estimate |
|---|---|---|
| Student application submission + tracking (Section 6.1) | High | 1 new table, 5 API routes, 4 frontend pages |
| University/campus: process student applications | High | 2 API routes, 1 dashboard tab |
| Hostel booking requests (Section 6.2) | Medium | 1 new table, 4 API routes, 2 frontend pages |
| Room availability auto-update on booking accept | Medium | Trigger in booking PATCH handler |
| Reviews & ratings — student submission (Section 6.3) | Medium | 1 new table, 2 API routes, review form component |
| Admin review moderation panel (REQ-ADM-3) | Medium | 2 API routes, 1 dashboard tab |
| Campus average rating calculation & display | Low | Computed field + badge component |
| Merit calculator (standalone page) | Medium | UI + formula data in `campus_programs.details` |
| Standalone Commute & Budget Calculator page | Low | Extract from ComparePage into `/commute` route |

### ⚠️ Improvements to Existing Features

| Task | Priority |
|---|---|
| Strengthen password validation (uppercase + symbol for REQ-AUTH-2) | Medium |
| Admin downloadable reports — CSV/PDF export (REQ-ADM-4) | Low |
| Remove dead code: `src/backend/controllers/` + `src/backend/routes/` old trees | Maintenance |

### 📄 Document Updates Required

| Task |
|---|
| Merge duplicate Authentication / Authorization features (identical REQ-AUTH IDs) |
| Replace "Object Storage / AWS" with "local filesystem + Multer + Docker volume" |
| Replace "MERN" with actual stack (no MongoDB) |
| Add Campus Admin as 5th user class |
| Add Campus Module as new system feature (REQ-CAM-*) |
| Add Profile Completeness Scoring as REQ-STD-9 |
| Mark Student Applications and Hostel Booking as "Phase 2 / Upcoming" |
| Replace figure caption placeholders with actual figure titles |
| Fill in Gantt Chart with real dates and progress |

---

*Report generated from source code analysis — `src/backend/`, `src/features/`, `src/components/`, `src/shared/`*  
*Schema analysed from `shared/schema.js`, `shared/hostelSchema.js`, `seeds/studentProfileSchema.js`*
