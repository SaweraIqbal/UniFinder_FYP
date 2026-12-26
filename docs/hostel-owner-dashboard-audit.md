# Hostel Owner Dashboard — Complete Audit Report
**Project:** UniFinder FYP  
**Purpose:** Data-mapping reference for the Hostel Listing & Filter Page  
**Audit Date:** 2025-07  
**Sources read:** `hostelSchema.js`, `hostelController.js`, `hostelModuleController.js`, `hostelProfileController.js`, `hostelCompleteness.js`, `hostelRoutes.js`, `hostelModuleRoutes.js`, `hostelProfileRoutes.js`, `HostelRegistrationPage.jsx`, `ProfileSection.jsx`, `ListingSection.jsx`, `ListingSections.jsx`, `HostelOwnerDashboard.jsx`, `OverviewSection.jsx`

---

## 1. Database Tables (Full Schema)

### 1.1 `hostels` — Core Hostel Record

| Column | Type | Notes |
|---|---|---|
| `id` | VARCHAR(255) PK | UUID |
| `owner_uid` | VARCHAR(255) FK → Student_signup(id) | Hostel owner account |
| `name` | VARCHAR(255) NOT NULL | Hostel display name |
| `hostel_type` | ENUM('private','university') | 'private' = independent; 'university' = campus-linked |
| `campus_id` | VARCHAR(255) NULL FK → campuses(id) | Required when hostel_type = 'university' |
| `address` | TEXT NULL | Full address (required for private; set from campus data for university) |
| `nearby_distance` | VARCHAR(255) NULL | e.g. "0.8 km from UCP Lahore" |
| `floors` | INT NULL | Total floors in the building (1–200) |
| `owner_name` | VARCHAR(150) NULL | Full name of property owner / manager |
| `owner_contact` | VARCHAR(50) NULL | Phone of owner / manager |
| `warden_name` | VARCHAR(150) NULL | Full name of on-site warden |
| `warden_contact` | VARCHAR(50) NULL | Phone of warden |
| `lat` | DECIMAL(10,8) NULL | GPS latitude |
| `lng` | DECIMAL(11,8) NULL | GPS longitude |
| `status` | VARCHAR(30) DEFAULT 'pending_admin' | Workflow state (see §2) |
| `created_at` | DATETIME | Auto-set |
| `updated_at` | DATETIME | Auto-updated |

---

### 1.2 `hostel_listing_details` — Listing Content (1-to-1 with hostel)

| Column | Type | Notes |
|---|---|---|
| `hostel_id` | VARCHAR(255) PK FK | Links to `hostels.id` |
| `description` | TEXT NULL | "About this hostel" paragraph |
| `gender` | VARCHAR(30) NULL | 'boys' or 'girls' |
| `contact_phone` | VARCHAR(50) NULL | Primary public contact number |
| `contact_email` | VARCHAR(254) NULL | Contact email (auto-set to owner's email on registration) |
| `amenities` | JSON NULL | In-room amenities + facilities (see §3.5) |
| `mess_details` | JSON NULL | Mess / food details (see §3.4) |
| `additional_fees` | JSON NULL | Security, service, inquiry, other charges (see §3.2–3.3, 3.6, 3.9) |
| `hostel_rules` | TEXT (JSON-serialised) | Array of policy objects (see §3.8) |
| `check_in_time` | VARCHAR(30) NULL | Check-in time string |
| `check_out_time` | VARCHAR(30) NULL | Check-out time string |
| `updated_at` | DATETIME | Auto-updated |

---

### 1.3 `hostel_rooms` — Room Inventory (many per hostel)

| Column | Type | Notes |
|---|---|---|
| `id` | VARCHAR(255) PK | UUID |
| `hostel_id` | VARCHAR(255) FK | |
| `room_type` | VARCHAR(100) NOT NULL | e.g. '1-Seater', '2-Seater', '3-Seater', '4-Seater', or custom |
| `total_rooms` | INT DEFAULT 0 | Count of rooms of this type |
| `beds_per_room` | INT DEFAULT 1 | Beds in each room (drives total seats) |
| `available_beds` | INT DEFAULT 0 | Currently free beds ≤ total_rooms × beds_per_room |
| `monthly_rent` | DECIMAL(10,2) NOT NULL | Monthly rent in PKR |
| `description` | TEXT NULL | Optional room description |
| `created_at` | DATETIME | |
| `updated_at` | DATETIME | |

---

### 1.4 `hostel_photos` — Photo Gallery (many per hostel)

| Column | Type | Notes |
|---|---|---|
| `id` | VARCHAR(255) PK | UUID |
| `hostel_id` | VARCHAR(255) FK | |
| `image_url` | VARCHAR(500) NOT NULL | Server-relative path e.g. `/uploads/hostels/photos/<uuid>.jpg` |
| `caption` | VARCHAR(255) NULL | Optional photo caption |
| `is_cover` | TINYINT(1) DEFAULT 0 | Cover / hero photo flag |
| `created_at` | DATETIME | |

---

### 1.5 `hostel_documents` — Verification Documents (many per hostel)

| Column | Type | Notes |
|---|---|---|
| `id` | VARCHAR(255) PK | UUID |
| `hostel_id` | VARCHAR(255) FK | |
| `document_type` | ENUM | 'cnic','utility_bill','ownership_proof','campus_authorization','lease_agreement','management_authorization','registration_certificate','other' |
| `file_path` | VARCHAR(500) NOT NULL | Server path |
| `original_name` | VARCHAR(255) NULL | Original filename |
| `verification_status` | ENUM('pending','verified','rejected') | |
| `uploaded_at` | DATETIME | |

---

### 1.6 `hostel_approvals` — Approval Audit Trail (many per hostel)

| Column | Type | Notes |
|---|---|---|
| `id` | VARCHAR(255) PK | UUID |
| `hostel_id` | VARCHAR(255) FK | |
| `reviewer_uid` | VARCHAR(255) FK | Admin or campus reviewer |
| `reviewer_role` | ENUM('campus','university','admin') | |
| `decision` | ENUM('approved','rejected','changes_requested') | |
| `reason` | TEXT NULL | Rejection/change reason text |
| `reviewed_at` | DATETIME | |

---

## 2. Hostel Status Workflow

| Status Value | Meaning |
|---|---|
| `pending_campus` | University hostel, awaiting campus admin approval |
| `pending_admin` | Private hostel, awaiting super admin approval |
| `approved` | Approved — dashboard unlocked |
| `rejected` | Rejected — owner must fix and resubmit |

> A hostel only goes **live** (visible to students) when `status = 'approved'` AND all completeness checks pass (`isLive = true`).

---

## 3. All Fields a Hostel Owner Fills — Section by Section

### 3.1 Registration Form (Step 0 — before dashboard access)

These fields are collected once at registration:

| Field | UI Label | DB Column / Table | Validation |
|---|---|---|---|
| Hostel name | "Hostel name" | `hostels.name` | Required, max 255 chars |
| Accommodation type | "Accommodation" | `hostel_listing_details.gender` | 'boys' or 'girls' |
| Contact number | "Contact number" | `hostel_listing_details.contact_phone` | Required, max 50 chars |
| GPS coordinates | "GPS coordinates (lat, lng)" | `hostels.lat` / `hostels.lng` | Required; ±90/±180 |
| Campus (campus_hostel only) | "Campus" | `hostels.campus_id` | Required for campus_hostel role |
| Full address (hostel role only) | "Full hostel address" | `hostels.address` | Required for private, max 2000 chars |
| Verification documents (private) | CNIC / Utility Bill / Ownership Proof | `hostel_documents` | PDF/JPG/PNG, max 10 MB each |
| Verification document (campus_hostel) | Campus Authorization / NOC | `hostel_documents` | PDF/JPG/PNG, max 10 MB |

---

### 3.2 Profile Section (Dashboard → "Hostel Profile" tab)

Owner-editable after approval:

| Field | UI Label | DB Column | Validation |
|---|---|---|---|
| Hostel name | "Hostel Name" | `hostels.name` | Required, max 255 |
| About this hostel | "About This Hostel" | `hostel_listing_details.description` | Long text, max 10,000 chars |
| Gender type | "Hostel Gender Type" | `hostel_listing_details.gender` | 'boys' or 'girls' |
| Hostel category | "Hostel Category" (read-only display) | `hostels.hostel_type` | Cannot be changed post-registration |
| Affiliated campus | "Affiliated Campus" (campus_hostel only) | `hostels.campus_id` | Cannot be changed post-registration |
| Full address | "Full Address" | `hostels.address` | max 2000 chars |
| Nearby distance | "Nearby Campus / University Distance" | `hostels.nearby_distance` | e.g. "0.8 km from UCP", max 255 |
| GPS coordinates | "Confirmed GPS Coordinates" (lat, lng) | `hostels.lat` / `hostels.lng` | ±90/±180; set via map or current location |
| Total floors | "Total Floors" | `hostels.floors` | Integer 1–200 |
| Owner full name | "Owner / Manager — Full Name" | `hostels.owner_name` | max 150 chars |
| Owner contact | "Owner / Manager — Contact" | `hostels.owner_contact` | max 50 chars |
| Warden full name | "Warden / On-site Contact — Full Name" | `hostels.warden_name` | max 150 chars |
| Warden contact | "Warden / On-site Contact — Contact" | `hostels.warden_contact` | max 50 chars |

---

### 3.3 Listing Section A — Room Inventory

Each row in `hostel_rooms`:

| Field | UI Label | DB Column | Validation |
|---|---|---|---|
| Room type | "Room Type" | `hostel_rooms.room_type` | Preset: 1-Seater / 2-Seater / 3-Seater / 4-Seater or custom string, max 100 |
| Total rooms | "Total Rooms" | `hostel_rooms.total_rooms` | Integer ≥ 1 |
| Beds per room | "Beds Per Room" | `hostel_rooms.beds_per_room` | Integer ≥ 1; auto-set from room type |
| Available beds | "Available Beds" | `hostel_rooms.available_beds` | Integer 0–(total_rooms × beds_per_room) |
| Monthly rent | "Monthly Rent (Rs.)" | `hostel_rooms.monthly_rent` | Decimal ≥ 0, max 99,999,999 |
| Description | "Description" | `hostel_rooms.description` | Optional text |

---

### 3.4 Listing Section B — Security & Fees

Stored inside `hostel_listing_details.additional_fees` JSON → `security` key:

| Field | UI Label | JSON Path | Type |
|---|---|---|---|
| Security fee | "Security Fee" | `additional_fees.security.fee` | String (numeric digits) in PKR |
| Security type | "Security Type" | `additional_fees.security.types[]` | Array of: 'biometric', 'guard', 'cctv' |
| Advance rent required | "Advance Rent" | `additional_fees.security.advanceRent` | Boolean |
| Refund policy | "Security Deposit Refund Policy" | `additional_fees.security.refundPolicy` | Free text |

---

### 3.5 Listing Section C — Food Delivery / Guard Service

Stored inside `hostel_listing_details.additional_fees` JSON → `service` key:

| Field | UI Label | JSON Path | Type |
|---|---|---|---|
| Service available | "Service available" | `additional_fees.service.available` | Boolean |
| 24/7 service | "24/7 service" toggle | `additional_fees.service.is247` | Boolean |
| Service start time | "Service Start Time" | `additional_fees.service.start` | Time string HH:MM |
| Service end time | "Service End Time" | `additional_fees.service.end` | Time string HH:MM |
| Number of guards | "Number of Guards" | `additional_fees.service.guards` | String/number |
| Guard age | "Guard Age" | `additional_fees.service.guardAge` | String/number |
| Guard contact | "Guard Contact" | `additional_fees.service.guardContact` | Phone string |

---

### 3.6 Listing Section D — Mess / Food

Stored inside `hostel_listing_details.mess_details` JSON → `mess` key:

| Field | UI Label | JSON Path | Type |
|---|---|---|---|
| Mess available | "Mess available" | `mess_details.mess.available` | Boolean |
| Meal frequency | "Meal Frequency" | `mess_details.mess.frequency` | 'one', 'two', or 'three' (times/day) |
| Mess charges | "Mess Charges (optional)" | `mess_details.mess.charges` | String (numeric PKR) |
| Charge policy | "Mess Charge Policy" | `mess_details.mess.policy` | 'mandatory' or 'optional' |
| Menu mode | "Weekly Menu" mode | `mess_details.mess.menuMode` | 'skip', 'photo', or 'manual' |
| Menu photo URL | (uploaded photo) | `mess_details.mess.menuPhoto` | Server image URL |
| Manual menu | Day-by-day entries (Mon–Sun) | `mess_details.mess.menuManual.{Mon…Sun}` | Object of strings |

---

### 3.7 Listing Section E — In-Room Amenities

Stored inside `hostel_listing_details.amenities` JSON → `inRoom` key:

| Field | UI Label | JSON Path | Type |
|---|---|---|---|
| Amenity list | "In-Room Amenities" | `amenities.inRoom.items[]` | Array of `{id, name, amount}` objects |
| Item name | "Name" | `amenities.inRoom.items[n].name` | String e.g. "Cupboard", "Water Filter" |
| Item charge | "Amount (optional)" | `amenities.inRoom.items[n].amount` | String (PKR) or '' = included |
| Refrigerator count | "Refrigerator Count" | `amenities.inRoom.fridgeCount` | String/number |
| Floor number | "Floor Number" | `amenities.inRoom.floorNumber` | String |

**Default items pre-filled:** Cupboard, Water Filter

---

### 3.8 Listing Section F — Facilities & Utility Charges

Stored inside `hostel_listing_details.amenities` JSON → `facilities` key:

| Field | UI Label | JSON Path | Type |
|---|---|---|---|
| Facility list | "Facilities" | `amenities.facilities[]` | Array of `{id, name, amount}` objects |
| Facility name | "Name" | `amenities.facilities[n].name` | String e.g. "WiFi", "Generator", "AC" |
| Facility charge | "Amount (optional)" | `amenities.facilities[n].amount` | String (PKR) or '' = included |

**Default items pre-filled:** WiFi, Electricity Backup / Generator / UPS, AC / Cooler

---

### 3.9 Listing Section G — Other Charges

Stored inside `hostel_listing_details.additional_fees` JSON → `otherCharges` key:

| Field | UI Label | JSON Path | Type |
|---|---|---|---|
| Charge name | "Charge Name" | `additional_fees.otherCharges[n].name` | String |
| Charge amount | "Amount (optional)" | `additional_fees.otherCharges[n].amount` | String (PKR) |

**Default item pre-filled:** Key replacement — Rs. 500

---

### 3.10 Listing Section H — Policies & Rules

Stored inside `hostel_listing_details.hostel_rules` as JSON-serialised array:

| Field | UI Label | JSON Path | Type |
|---|---|---|---|
| Policy category | "Category" | `hostel_rules[n].category` | One of: 'Curfew / Gate Timing', 'Visitor Policy', 'Smoking / Alcohol', 'Guest Stay', 'Noise / Quiet Hours', 'Cleanliness', 'Other' |
| Policy text | "Policy" | `hostel_rules[n].text` | Free text |

---

### 3.11 Listing Section I — Inquiry Contact

Stored inside `hostel_listing_details.additional_fees` JSON → `inquiry` key:

| Field | UI Label | JSON Path | Type |
|---|---|---|---|
| Inquiry contact | "Contact to Inquire (Phone / WhatsApp)" | `additional_fees.inquiry` | Phone/WhatsApp string |

---

### 3.12 Listing Section J — Photo & Visual Evidence

Stored in `hostel_photos` table (one row per upload):

| Field | UI Label | DB Column | Notes |
|---|---|---|---|
| Photo file | File picker (JPEG/PNG/WebP) | `hostel_photos.image_url` | Server path; ≤ 10 MB |
| Caption | "Photo caption (optional)" | `hostel_photos.caption` | max 255 chars |
| Cover flag | — | `hostel_photos.is_cover` | First uploaded is shown as card cover |

**UI also shows labelled photo slots for:** Per-Room Photos, Washroom, AC/Cooler, Water Filter, Refrigerator, Cupboard, Kitchen/Mess, Common Area, Security System, Generator/UPS, Building Exterior, Parking Area, Fire Safety (13 categories, all optional)

---

## 4. Completeness Check System

`hostelCompleteness.js` defines **17 mandatory checks** that must all pass before `isLive = true`. The filter page should map to these exact fields.

### Profile Checks (10 items)
| # | Key | Label | DB Source | Required for |
|---|---|---|---|---|
| 1 | `name` | Hostel name | `hostels.name` | All |
| 2 | `about` | About this hostel | `hostel_listing_details.description` | All |
| 3 | `gender` | Hostel gender type | `hostel_listing_details.gender` | All |
| 4 | `address` | Full address | `hostels.address` | All |
| 5 | `nearby_distance` | Nearby campus distance | `hostels.nearby_distance` | All |
| 6 | `location` | Map pin location | `hostels.lat` + `hostels.lng` | All |
| 7 | `floors` | Total floors | `hostels.floors` | All |
| 8 | `owner` | Owner name and contact | `hostels.owner_name` + `owner_contact` | All |
| 9 | `warden` | Warden name and contact | `hostels.warden_name` + `warden_contact` | All |
| 10 | `campus` | Affiliated campus | `hostels.campus_id` | campus_hostel only |

### Listing Checks (7 items)
| # | Key | Label | DB Source |
|---|---|---|---|
| 11 | `rooms` | Room inventory with monthly rent | ≥ 1 room in `hostel_rooms` with `monthly_rent > 0` |
| 12 | `photos` | At least one hostel photo | ≥ 1 row in `hostel_photos` |
| 13 | `security` | Security fee and type | `additional_fees.security.fee` filled + `security.types[]` non-empty |
| 14 | `mess` | Mess / food details | `mess_details.mess.available` is boolean AND at least one sub-field filled |
| 15 | `amenities` | Amenities or facilities | `amenities.inRoom.items[]` or `amenities.facilities[]` has ≥ 1 named item |
| 16 | `policies` | Policies and rules | `hostel_rules[]` has ≥ 1 item with `text` or `category` |
| 17 | `inquiry` | Inquiry contact number | `additional_fees.inquiry` is non-empty string |

---

## 5. Public API Output (GET `/api/hostels/public`)

Fields returned on the **listing card** (used for search/filter results):

| Field | Source |
|---|---|
| `id` | `hostels.id` |
| `name` | `hostels.name` |
| `hostel_type` | `hostels.hostel_type` ('private' or 'university') |
| `type_label` | Derived: "Campus Hostel" / "Private Hostel" |
| `gender` | `hostel_listing_details.gender` ('boys' / 'girls') |
| `campus_name` | `campuses.name` (JOIN) |
| `location` | campus_name or address depending on type |
| `nearby_distance` | `hostels.nearby_distance` |
| `rent_min` | MIN(`hostel_rooms.monthly_rent`) |
| `rent_max` | MAX(`hostel_rooms.monthly_rent`) |
| `rooms_count` | SUM(`hostel_rooms.total_rooms`) |
| `seats_available` | SUM(`hostel_rooms.available_beds`) |
| `photos_count` | COUNT(`hostel_photos`) |
| `amenities` | Top 4 names from `amenities.inRoom.items` + `amenities.facilities` |
| `cover_photo` | `hostel_photos.image_url` where `is_cover=1`, else first photo |

---

## 6. Public API Output (GET `/api/hostels/public/:id`)

Fields returned on the **detail page**:

| Field | Source |
|---|---|
| `id`, `name`, `hostelType`, `isCampus`, `typeLabel` | hostels table |
| `gender` | listing_details.gender |
| `campusName`, `campusCity`, `campusLat`, `campusLng` | campuses JOIN |
| `address`, `nearbyDistance` | hostels table |
| `floors` | hostels.floors |
| `lat`, `lng` | hostels.lat/lng |
| `description` | listing_details.description |
| `ownerName`, `ownerContact` | hostels.owner_name/contact |
| `wardenName`, `wardenContact` | hostels.warden_name/contact |
| `contactPhone`, `contactEmail` | listing_details.contact_phone/email |
| `inquiryNumber` | additional_fees.inquiry |
| `checkIn`, `checkOut` | listing_details.check_in_time/check_out_time |
| `rentMin`, `rentMax` | computed from rooms |
| `roomsCount`, `roomTypes`, `totalSeats`, `seatsAvailable` | computed from rooms |
| `photos[]` | hostel_photos (id, url, caption, isCover) |
| `rooms[]` | hostel_rooms (id, type, totalRooms, bedsPerRoom, availableBeds, monthlyRent, description) |
| `amenities[]` | Top names from inRoom+facilities |
| `inRoomItems[]` | amenities.inRoom.items names |
| `facilities[]` | amenities.facilities (name + amount) |
| `mess` | mess_details.mess (available, charges, menuPhoto, menu) |
| `securityFee` | additional_fees.security.fee |
| `securityTypes[]` | additional_fees.security.types |
| `otherFees[]` | additional_fees.otherCharges (excluding security/inquiry) |
| `rules[]` | hostel_rules formatted strings |

---

## 7. User Roles

| Role | Account Type | Hostel Type | Approval Path |
|---|---|---|---|
| `hostel` | Independent owner | `private` | → super admin |
| `campus_hostel` | Campus-linked owner | `university` | → campus admin → super admin |
| `campus` | Campus admin | — | Reviews `pending_campus` hostel requests |
| `admin` | Super admin | — | Reviews `pending_admin` hostel requests |

---

## 8. Filter Mapping Reference

Based on all data above, these are the **filterable fields** available from the database for the Hostel Listing & Filter Page:

| Filter | Type | DB Field(s) |
|---|---|---|
| Hostel type | Checkbox | `hostels.hostel_type` ('private' / 'university') |
| Gender | Radio/Checkbox | `hostel_listing_details.gender` ('boys' / 'girls') |
| Rent range | Range slider | `hostel_rooms.monthly_rent` (MIN/MAX per hostel) |
| Seats available | Toggle/Number | `hostel_rooms.available_beds` SUM |
| Room type | Checkbox | `hostel_rooms.room_type` ('1-Seater', '2-Seater', '3-Seater', '4-Seater') |
| Affiliated campus | Dropdown/Search | `hostels.campus_id` → `campuses.name` |
| Amenities | Multi-checkbox | `hostel_listing_details.amenities` (inRoom.items + facilities) |
| Security type | Checkbox | `additional_fees.security.types[]` ('biometric', 'guard', 'cctv') |
| Mess available | Toggle | `mess_details.mess.available` |
| Distance to campus | Slider/Input | `hostels.nearby_distance` (text) or GPS-computed |
| City / Location | Dropdown | Derived from campus.city or address |

---

## 9. Key Observations for Filter Page Design

1. **Two hostel sources exist** in the public API: `registered` hostels (from `hostels` table, full data) and `campus` hostels (from `campus_hostels` table, legacy/seeded data). The filter page must handle both.
2. **Rent is stored per room type** — `rent_min` and `rent_max` are computed from all room rows for a hostel, not stored directly.
3. **Amenities are JSON** — parsed from `amenities.inRoom.items` and `amenities.facilities`. Filtering by amenity requires client-side or server-side JSON search.
4. **Gender is always 'boys' or 'girls'** — never mixed or coed in the current schema.
5. **`nearby_distance` is free text** (e.g. "0.8 km from UCP") — not a numeric column. GPS-based proximity filtering must use `hostels.lat`/`lng` with Haversine.
6. **Completeness score** is not stored in DB — it is computed on-the-fly. The filter page receives `rent_min`, `rent_max`, `seats_available` as pre-computed values in the public API response.
7. **Cover photo** is `is_cover = 1` row from `hostel_photos`, falling back to the first photo.
8. **`check_in_time` / `check_out_time`** exist in the schema but are not currently set in any UI section — they are available DB columns for future use.
