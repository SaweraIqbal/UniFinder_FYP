/**
 * HostelListingPage.jsx
 * Public Hostel Search & Listing page — UniFinder
 *
 * Design system matches existing Campus Listing (homepage.jsx) exactly:
 *   Primary accent  : #F97316 (orange-500)
 *   Dark neutral    : #1E293B (slate-800)
 *   Page bg         : gray-50  |  Cards: white, rounded-2xl, border slate-200/70
 *   Green/amber/red : ONLY for seat-status badges
 *   Icons           : lucide-react (already installed)
 *   Focus rings     : ring-2 ring-orange-400 ring-offset-2
 *   Transitions     : 300 ms ease
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpDown,
  BedDouble,
  Building2,
  Camera,
  ChevronDown,
  DoorOpen,
  Filter,
  Heart,
  Home,
  Info,
  LayoutGrid,
  List,
  MapPin,
  Search,
  ShieldCheck,
  Utensils,
  X,
} from "lucide-react";

import { API } from "../../../shared/api/client";
import { PAKISTAN_CITIES, FEATURED_CITIES } from "../../../shared/data/pakistan_cities";

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────
const heroVideo = "/video4.mp4";
const PAGE_SIZE  = 18;

/** DB value → UI label (hostel_type column stores "campus" / "private") */
const TYPE_LABEL = {
  campus  : "Campus Hostel",
  private : "Private Hostel",
};

const SORT_OPTIONS = [
  { id: "newest",    label: "Newest first" },
  { id: "rent-low",  label: "Rent: Low to High" },
  { id: "rent-high", label: "Rent: High to Low" },
  { id: "seats",     label: "Most seats available" },
  { id: "nearest",   label: "Nearest to campus" },
];

const ROOM_TYPES = ["1-Seater", "2-Seater", "3-Seater", "4-Seater"];

const DEFAULT_FILTERS = {
  hostelType   : [],       // "campus" | "private"
  gender       : "any",    // "any" | "boys" | "girls"
  seatsOnly    : false,
  rentMin      : "",
  rentMax      : "",
  roomTypes    : [],       // ROOM_TYPES subset
  messFilter   : "any",    // "any" | "with" | "without"
  maxMessCharge: "",
  mealFreq     : [],       // 1 | 2 | 3
  amenities    : [],       // string[]
  includedOnly : false,
  maxDeposit   : "",
  campus       : "",       // campus id
  city         : "",
  radius       : 5,        // km
  nameSearch   : "",
};

// ─────────────────────────────────────────────────────────────────────────────
// UTILS
// ─────────────────────────────────────────────────────────────────────────────
const pkr = (n) =>
  n == null || n === "" ? null
    : `Rs. ${Number(n).toLocaleString("en-PK")}`;

/** Haversine great-circle distance in km */
function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Safe JSON parse — returns fallback on failure */
// Canonical alias map — covers the common messy variants owners type
const AMENITY_ALIASES = {
  "wifi":        "WiFi",
  "wi-fi":       "WiFi",
  "wi fi":       "WiFi",
  "cctv":        "CCTV",
  "cctv cameras":"CCTV",
  "ac":          "AC / Cooler",
  "ac cooler":   "AC / Cooler",
  "ac/cooler":   "AC / Cooler",
  "ups":         "Generator / UPS",
  "generator":   "Generator / UPS",
  "electricity backup generator ups": "Generator / UPS",
  "electricity backup / generator / ups": "Generator / UPS",
  "security":    "Security",
  "security guard": "Security",
};

const toTitle = (s) => {
  const raw = String(s).trim()
    // replace hyphens and slashes surrounded by word-chars with a space
    .replace(/(?<=\w)-(?=\w)/g, " ")
    .replace(/\s*\/\s*/g, " / ")
    .replace(/[\s_]+/g, " ")
    .trim();
  // Check alias on the lower-cased stripped form first
  const aliasKey = raw.toLowerCase().replace(/\s*\/\s*/g, "/").replace(/\s+/g, " ");
  if (AMENITY_ALIASES[aliasKey]) return AMENITY_ALIASES[aliasKey];
  if (AMENITY_ALIASES[raw.toLowerCase()]) return AMENITY_ALIASES[raw.toLowerCase()];
  // Otherwise proper Title Case each word
  return raw
    .split(" ")
    .map((w) => w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w)
    .join(" ");
};

// ─────────────────────────────────────────────────────────────────────────────
// SCROLLBAR STYLE (matches SearchBar.jsx pattern)
// ─────────────────────────────────────────────────────────────────────────────
const SCROLLBAR_CSS = `
  .hl-sb::-webkit-scrollbar { width: 4px; }
  .hl-sb::-webkit-scrollbar-track { background: transparent; }
  .hl-sb::-webkit-scrollbar-thumb { background:#CBD5E1; border-radius:9999px; }
  .hl-sb::-webkit-scrollbar-thumb:hover { background:#94A3B8; }
  .hl-sb { scrollbar-width:thin; scrollbar-color:#CBD5E1 transparent; }
`;

// ─────────────────────────────────────────────────────────────────────────────
// HERO SEARCH BAR
// ─────────────────────────────────────────────────────────────────────────────
function HeroSearchBar({ campuses, onSearch, onFiltersChange, filters }) {
  const [campusDraft,  setCampusDraft]  = useState(null);
  const [campusOpen,   setCampusOpen]   = useState(false);
  const [cityOpen,     setCityOpen]     = useState(false);
  const [activeField,  setActiveField]  = useState(null); // "campus"|"city"|"name"
  const wrapperRef  = useRef(null);
  const city = filters.city;
  const name = filters.nameSearch;
  const selectedCampus = campuses.find((campus) => campus.id === filters.campus);
  const campusQuery = campusDraft ?? selectedCampus?.name ?? "";

  /* close all on outside click */
  useEffect(() => {
    const h = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setActiveField(null);
        setCampusOpen(false);
        setCityOpen(false);
      }
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const filteredCampuses = useMemo(
    () => campusQuery.trim()
      ? campuses.filter((c) => c.name.toLowerCase().includes(campusQuery.toLowerCase()))
      : campuses.slice(0, 20),
    [campuses, campusQuery]
  );

  const filteredCities = useMemo(() => {
    const q = city.trim().toLowerCase();
    return q
      ? PAKISTAN_CITIES.filter((c) => c.toLowerCase().includes(q)).slice(0, 15)
      : FEATURED_CITIES;
  }, [city]);

  const handleCampusQueryChange = (value) => {
    setCampusDraft(value);
    onFiltersChange({ campusId: "" });
  };

  const handleCampusSelect = (campus) => {
    setCampusDraft(null);
    setCampusOpen(false);
    setActiveField(null);
    onFiltersChange({ campusId: campus.id, city: campus.city || "" });
  };

  const handleSearch = (e) => {
    e.preventDefault();
    onSearch({ campusId: campusDraft !== null ? "" : filters.campus, city, name });
  };

  const anyActive = activeField !== null;

  return (
    <div ref={wrapperRef} className="w-full max-w-4xl mx-auto">
      <style>{SCROLLBAR_CSS}</style>

      {/* ── DESKTOP PILL ─────────────────────────────────── */}
      <form
        onSubmit={handleSearch}
        className={`hidden md:flex items-stretch bg-white rounded-full border p-1
          transition-all duration-200
          ${anyActive
            ? "shadow-[0_4px_24px_rgba(249,115,22,0.18)] border-orange-200"
            : "shadow-xl shadow-black/10 border-gray-100"}`}
      >
        {/* Campus field */}
        <div
          onClick={() => { setActiveField("campus"); setCampusOpen(true); }}
          className={`relative flex-1 min-w-0 flex flex-col rounded-l-full cursor-text
            transition-colors duration-150
            ${activeField === "campus" ? "bg-orange-50/70" : "hover:bg-gray-50"}`}
        >
          <div className="flex flex-col justify-center px-5 py-2.5">
            <span className={`text-[10px] font-bold uppercase tracking-wider mb-0.5
              ${activeField === "campus" ? "text-orange-500" : "text-gray-400"}`}>
              Near Campus
            </span>
            <div className="flex items-center gap-1.5">
              <Building2 size={14} className={activeField === "campus" ? "text-orange-400" : "text-gray-300"} />
              <input
                type="text"
                value={campusQuery}
                onChange={(e) => {
                  handleCampusQueryChange(e.target.value);
                  setCampusOpen(true);
                }}
                onFocus={() => { setActiveField("campus"); setCampusOpen(true); }}
                placeholder="Select campus…"
                className="flex-1 min-w-0 text-sm text-gray-900 placeholder:text-gray-400 bg-transparent outline-none"
              />
              {campusQuery
                ? <button type="button" onClick={(e) => {
                    e.stopPropagation();
                    setCampusDraft(null);
                    onFiltersChange({ campusId: "" });
                  }}
                    className="w-5 h-5 rounded-full bg-gray-100 hover:bg-orange-100 flex items-center justify-center">
                    <X size={10} className="text-gray-400" />
                  </button>
                : <ChevronDown size={14} className={activeField === "campus" ? "text-orange-400" : "text-gray-400"} />
              }
            </div>
          </div>

          {/* Campus dropdown */}
          {campusOpen && filteredCampuses.length > 0 && (
            <>
              <div className="absolute top-full left-0 right-0 h-2 z-40" />
              <div className="absolute top-[calc(100%+10px)] left-0 z-50 w-80 bg-white rounded-2xl border border-gray-100 shadow-[0_8px_30px_rgba(0,0,0,0.12)] overflow-hidden">
                <div className="px-4 pt-3 pb-1 text-[10px] font-semibold tracking-widest uppercase text-gray-400">
                  Campuses
                </div>
                <ul className="py-1 hl-sb overflow-y-auto max-h-60 pr-1">
                  {filteredCampuses.map((c) => (
                    <li key={c.id}
                      onMouseDown={(e) => { e.preventDefault(); handleCampusSelect(c); }}
                      className="mx-2 mb-0.5 flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors select-none">
                      <Building2 size={14} className="text-gray-300 shrink-0" />
                      <span className="flex-1 truncate">{c.name}</span>
                      {c.city && <span className="text-xs text-gray-400 shrink-0">{c.city}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>

        {/* Divider */}
        <div className={`w-px my-2 shrink-0 transition-colors
          ${activeField === "campus" || activeField === "city" ? "bg-transparent" : "bg-gray-200"}`} />

        {/* City field */}
        <div
          onClick={() => { setActiveField("city"); setCityOpen(true); }}
          className={`relative flex-1 min-w-0 flex flex-col cursor-text
            transition-colors duration-150
            ${activeField === "city" ? "bg-orange-50/70" : "hover:bg-gray-50"}`}
        >
          <div className="flex flex-col justify-center px-5 py-2.5">
            <span className={`text-[10px] font-bold uppercase tracking-wider mb-0.5
              ${activeField === "city" ? "text-orange-500" : "text-gray-400"}`}>
              City
            </span>
            <div className="flex items-center gap-1.5">
              <MapPin size={14} className={activeField === "city" ? "text-orange-400" : "text-gray-300"} />
              <input
                type="text"
                value={city}
                onChange={(e) => {
                  const value = e.target.value;
                  setCityOpen(true);
                  onFiltersChange({ city: value });
                }}
                onFocus={() => { setActiveField("city"); setCityOpen(true); }}
                placeholder="Select or type city…"
                className="flex-1 min-w-0 text-sm text-gray-900 placeholder:text-gray-400 bg-transparent outline-none"
              />
              {city
                ? <button type="button" onClick={(e) => {
                    e.stopPropagation();
                    onFiltersChange({ city: "" });
                  }}
                    className="w-5 h-5 rounded-full bg-gray-100 hover:bg-orange-100 flex items-center justify-center">
                    <X size={10} className="text-gray-400" />
                  </button>
                : <ChevronDown size={14} className={activeField === "city" ? "text-orange-400" : "text-gray-400"} />
              }
            </div>
          </div>

          {/* City dropdown */}
          {cityOpen && filteredCities.length > 0 && (
            <>
              <div className="absolute top-full left-0 right-0 h-2 z-40" />
              <div className="absolute top-[calc(100%+10px)] left-0 z-50 w-72 bg-white rounded-2xl border border-gray-100 shadow-[0_8px_30px_rgba(0,0,0,0.12)] overflow-hidden">
                <div className="px-4 pt-3 pb-1 text-[10px] font-semibold tracking-widest uppercase text-gray-400">
                  {city.trim() ? "Cities" : "Popular Cities"}
                </div>
                <ul className="py-1 hl-sb overflow-y-auto max-h-60 pr-1">
                  {filteredCities.map((c) => (
                    <li key={c}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setCityOpen(false);
                        setActiveField(null);
                        onFiltersChange({ city: c });
                      }}
                      className={`mx-2 mb-0.5 flex items-center gap-2.5 px-3 py-2.5 rounded-xl cursor-pointer text-sm transition-colors select-none
                        ${city === c ? "bg-orange-50 text-orange-600 font-medium" : "text-gray-700 hover:bg-gray-50"}`}>
                      <MapPin size={13} className={city === c ? "text-orange-400" : "text-gray-300"} />
                      <span className="flex-1 truncate">{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>

        {/* Divider */}
        <div className={`w-px my-2 shrink-0 transition-colors
          ${activeField === "city" || activeField === "name" ? "bg-transparent" : "bg-gray-200"}`} />

        {/* Hostel name field */}
        <div
          onClick={() => setActiveField("name")}
          className={`relative flex-1 min-w-0 flex flex-col cursor-text
            transition-colors duration-150
            ${activeField === "name" ? "bg-orange-50/70" : "hover:bg-gray-50"}`}
        >
          <div className="flex flex-col justify-center px-5 py-2.5">
            <span className={`text-[10px] font-bold uppercase tracking-wider mb-0.5
              ${activeField === "name" ? "text-orange-500" : "text-gray-400"}`}>
              Hostel Name
            </span>
            <div className="flex items-center gap-1.5">
              <Search size={14} className={activeField === "name" ? "text-orange-400" : "text-gray-300"} />
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  const value = e.target.value;
                  onFiltersChange({ name: value });
                }}
                onFocus={() => setActiveField("name")}
                placeholder="Type to search…"
                className="flex-1 min-w-0 text-sm text-gray-900 placeholder:text-gray-400 bg-transparent outline-none"
              />
              {name && (
                <button type="button" onClick={(e) => {
                    e.stopPropagation();
                    onFiltersChange({ name: "" });
                  }}
                  className="w-5 h-5 rounded-full bg-gray-100 hover:bg-orange-100 flex items-center justify-center">
                  <X size={10} className="text-gray-400" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* CTA */}
        <button type="submit"
          className="ml-1 shrink-0 flex items-center gap-2 bg-orange-500 hover:bg-orange-600
            active:scale-[0.97] text-white text-sm font-bold py-3 px-7 rounded-full
            whitespace-nowrap transition-all duration-150 shadow-md shadow-orange-500/30
            focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2">
          Explore Now
          <ArrowRight size={16} />
        </button>
      </form>

      {/* ── MOBILE CARD ──────────────────────────────────── */}
      <form onSubmit={handleSearch}
        className="flex flex-col md:hidden bg-white rounded-2xl shadow-xl shadow-black/10 border border-gray-100 overflow-hidden">
        {/* Campus */}
        <div className="border-b border-gray-100 px-4 py-3.5">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">Near Campus</span>
          <div className="flex items-center gap-2">
            <Building2 size={14} className="text-gray-300 shrink-0" />
            <input type="text" value={campusQuery}
              onChange={(e) => handleCampusQueryChange(e.target.value)}
              placeholder="Select campus…"
              className="flex-1 text-sm text-gray-900 placeholder:text-gray-400 bg-transparent outline-none" />
          </div>
        </div>
        {/* City */}
        <div className="border-b border-gray-100 px-4 py-3.5">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">City</span>
          <div className="flex items-center gap-2">
            <MapPin size={14} className="text-gray-300 shrink-0" />
            <input type="text" value={city} onChange={(e) => {
              const value = e.target.value;
              onFiltersChange({ city: value });
            }}
              placeholder="Select or type city…"
              className="flex-1 text-sm text-gray-900 placeholder:text-gray-400 bg-transparent outline-none" />
          </div>
        </div>
        {/* Name */}
        <div className="border-b border-gray-100 px-4 py-3.5">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">Hostel Name</span>
          <div className="flex items-center gap-2">
            <Search size={14} className="text-gray-300 shrink-0" />
            <input type="text" value={name} onChange={(e) => {
              const value = e.target.value;
              onFiltersChange({ name: value });
            }}
              placeholder="Type to search…"
              className="flex-1 text-sm text-gray-900 placeholder:text-gray-400 bg-transparent outline-none" />
          </div>
        </div>
        <div className="p-3">
          <button type="submit"
            className="w-full flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600
              text-white text-sm font-bold py-3 rounded-xl transition-all duration-150
              focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
            Explore Now <ArrowRight size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DUAL-HANDLE RENT SLIDER
// ─────────────────────────────────────────────────────────────────────────────
function RentSlider({ boundsMin, boundsMax, valueMin, valueMax, onChange }) {
  const lo  = valueMin !== "" ? Math.min(Math.max(Number(valueMin), boundsMin), boundsMax) : boundsMin;
  const hi  = valueMax !== "" ? Math.min(Math.max(Number(valueMax), boundsMin), boundsMax) : boundsMax;
  const rng = boundsMax - boundsMin || 1;
  const pLo = Math.max(0, Math.min(100, ((lo - boundsMin) / rng) * 100));
  const pHi = Math.max(0, Math.min(100, ((hi - boundsMin) / rng) * 100));

  return (
    <div className="space-y-3">
      {/* Track */}
      <div className="relative h-1.5 bg-slate-100 rounded-full mt-5">
        <div className="absolute h-1.5 rounded-full bg-orange-500"
          style={{ left: `${pLo}%`, right: `${100 - pHi}%` }} aria-hidden="true" />

        {/* Min input (transparent, overlaid) */}
        <input type="range" min={boundsMin} max={boundsMax} step={500} value={lo}
          onChange={(e) => { const v = Math.min(Number(e.target.value), hi - 500); onChange(v, hi); }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          style={{ zIndex: lo > boundsMax - 100 ? 5 : 3 }}
          aria-label="Minimum rent" />

        {/* Max input (transparent, overlaid) */}
        <input type="range" min={boundsMin} max={boundsMax} step={500} value={hi}
          onChange={(e) => { const v = Math.max(Number(e.target.value), lo + 500); onChange(lo, v); }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          style={{ zIndex: 4 }}
          aria-label="Maximum rent" />

        {/* Visual thumbs */}
        {[pLo, pHi].map((p, i) => (
          <div key={i} aria-hidden="true"
            className="absolute w-4 h-4 bg-orange-500 rounded-full border-2 border-white shadow pointer-events-none"
            style={{ left: `${p}%`, top: "50%", transform: "translate(-50%,-50%)" }} />
        ))}
      </div>

      {/* Number inputs */}
      <div className="grid grid-cols-2 gap-2">
        {[
          { label: "Min", val: lo,  isMin: true },
          { label: "Max", val: hi,  isMin: false },
        ].map(({ label, val, isMin }) => (
          <div key={label}>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-1">
              {label}
            </span>
            <div className="relative">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none font-medium">
                Rs.
              </span>
              <input type="number" value={val} min={boundsMin} max={boundsMax} step={500}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  const v   = Math.max(boundsMin, Math.min(boundsMax, raw));
                  isMin
                    ? onChange(Math.min(v, hi - 500), hi)
                    : onChange(lo, Math.max(v, lo + 500));
                }}
                className="w-full pl-8 pr-2 py-2 text-xs rounded-xl border border-slate-200 bg-white
                  text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-400
                  focus:border-orange-400"
                aria-label={`${label} rent`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// FILTER SIDEBAR
// ─────────────────────────────────────────────────────────────────────────────
function FilterSidebar({ filters, setFilters, onReset, campuses, rentBounds, allAmenityNames }) {  const [amenityQuery,    setAmenityQuery]    = useState("");
  const [amenityExpanded, setAmenityExpanded] = useState(false);

  const set  = (key, val) => setFilters((p) => ({ ...p, [key]: val }));
  const toggle = (key, val) =>
    setFilters((p) => ({
      ...p,
      [key]: p[key].includes(val) ? p[key].filter((x) => x !== val) : [...p[key], val],
    }));

  const hasCampus = !!filters.campus;
  const selectedCampus = campuses.find((c) => c.id === filters.campus) ?? null;
  // True only when the campuses API returned actual lat/lng for this campus
  const campusHasGps = !!(selectedCampus?.lat && selectedCampus?.lng);

  /* Amenity list — search-filtered, capped at 6 unless expanded */
  const visibleAmenities = useMemo(() => {
    const q = amenityQuery.toLowerCase();
    const list = q
      ? allAmenityNames.filter((n) => n.toLowerCase().includes(q))
      : allAmenityNames;
    return amenityExpanded ? list : list.slice(0, 6);
  }, [allAmenityNames, amenityQuery, amenityExpanded]);

  /* Security deposit range hint */
  const depositHint = rentBounds.maxDeposit > 0
    ? `Security deposits: Rs. ${Number(rentBounds.minDeposit).toLocaleString("en-PK")} – Rs. ${Number(rentBounds.maxDeposit).toLocaleString("en-PK")}`
    : null;

  return (
    <aside className="w-[300px] shrink-0 bg-white rounded-2xl border border-gray-200 shadow-sm
      sticky top-24 select-none font-sans"
      aria-label="Hostel filters">
      <style>{SCROLLBAR_CSS}</style>

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
        <h3 className="text-base font-semibold text-slate-800">Filters</h3>
        <button type="button" onClick={onReset}
          className="text-xs font-semibold text-orange-500 hover:text-orange-600 transition-colors
            focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded">
          Reset All
        </button>
      </div>

      <div className="p-5 space-y-6 text-sm">

        {/* ── 1. LOCATION (campus + city + radius) ─────────── */}
        <FilterGroup label="Location">
          {/* Near campus */}
          <div>
            <span className="text-xs text-slate-500 mb-1 block">Near campus</span>
            <div className="relative">
              <select
                value={filters.campus}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    campus: e.target.value,
                    radius: DEFAULT_FILTERS.radius,
                  }))
                }
                className="w-full appearance-none py-2 pl-3 pr-7 text-xs rounded-xl border border-slate-200
                  bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-400"
                aria-label="Filter by campus">
                <option value="">Any campus</option>
                {campuses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>
          </div>

          {/* Radius — only visible when campus selected */}
          {hasCampus && (
            <div>
              <span className="text-xs text-slate-500 mb-1.5 block">Distance from campus</span>
              {/* campusHasGps comes from the campuses list — if false the radius
                  buttons are shown but disabled with an explanation */}
              {!campusHasGps ? (
                <p className="text-xs text-amber-600 bg-amber-50 border border-amber-100
                  rounded-xl px-3 py-2 leading-relaxed">
                    Location data is unavailable. Showing only hostels linked directly to this campus.
                </p>
              ) : (
                <>
                  <div className="flex gap-1.5">
                    {[1, 2, 5, 10].map((km) => (
                      <button key={km} type="button"
                        onClick={() => set("radius", km)}
                        aria-pressed={filters.radius === km}
                        className={`flex-1 py-2 text-xs font-semibold rounded-xl border transition-all
                          focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400
                          ${filters.radius === km
                            ? "bg-orange-500 border-orange-500 text-white"
                            : "bg-slate-50 border-slate-200 text-slate-600 hover:border-orange-300 hover:text-orange-500"}`}>
                        {km} km
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">Straight-line distance from campus.</p>
                </>
              )}
            </div>
          )}

          {/* City */}
          <div>
            <span className="text-xs text-slate-500 mb-1 block">City</span>
            <input type="text" value={filters.city}
              onChange={(e) => set("city", e.target.value)}
              placeholder="Type city name…"
              list="city-datalist"
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white
                placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-400" />
            <datalist id="city-datalist">
              {PAKISTAN_CITIES.map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>
        </FilterGroup>

        {/* ── 2. HOSTEL TYPE ───────────────────────────────── */}
        <FilterGroup label="Hostel Type">
          {[
            { db: "campus",  label: "Campus Hostel" },
            { db: "private", label: "Private Hostel" },
          ].map(({ db, label }) => (
            <CheckRow key={db} label={label}
              checked={filters.hostelType.includes(db)}
              onChange={() => toggle("hostelType", db)} />
          ))}
        </FilterGroup>

        {/* ── 3. GENDER ────────────────────────────────────── */}
        <FilterGroup label="Gender">
          {["any", "boys", "girls"].map((g) => (
            <RadioRow key={g} name="gender" value={g}
              checked={filters.gender === g}
              onChange={() => set("gender", g)}
              label={g === "any" ? "Any" : g.charAt(0).toUpperCase() + g.slice(1)} />
          ))}
        </FilterGroup>

        {/* ── 4. SEATS AVAILABLE ───────────────────────────── */}
        <FilterGroup label="Availability">
          <Toggle checked={filters.seatsOnly} onChange={(v) => set("seatsOnly", v)}
            label="Only hostels with seats available" />
        </FilterGroup>

        {/* ── 5. MONTHLY RENT ──────────────────────────────── */}
        <FilterGroup label="Monthly Rent (PKR)">
          <RentSlider
            boundsMin={rentBounds.min} boundsMax={rentBounds.max}
            valueMin={filters.rentMin}  valueMax={filters.rentMax}
            onChange={(lo, hi) => setFilters((p) => ({ ...p, rentMin: lo, rentMax: hi }))} />
          <p className="text-xs text-slate-400 mt-1">
            {rentBounds.min > 0
              ? `Data range: ${pkr(rentBounds.min)} – ${pkr(rentBounds.max)}`
              : "Range computed from live data"}
          </p>
        </FilterGroup>

        {/* ── 6. ROOM TYPE ─────────────────────────────────── */}
        <FilterGroup label="Room Type">
          <p className="text-xs text-slate-400 -mt-1 mb-2 leading-relaxed">
            Rent filter applies to the selected room type only.
          </p>
          {ROOM_TYPES.map((rt) => (
            <CheckRow key={rt} label={rt}
              checked={filters.roomTypes.includes(rt)}
              onChange={() => toggle("roomTypes", rt)} />
          ))}
        </FilterGroup>

        {/* ── 7. MESS ──────────────────────────────────────── */}
        <FilterGroup label="Mess / Food">
          <div className="flex flex-col gap-1.5">
            {["any", "with", "without"].map((v) => (
              <RadioRow key={v} name="messFilter" value={v}
                checked={filters.messFilter === v}
                onChange={() => set("messFilter", v)}
                label={v === "any" ? "Any" : v === "with" ? "With mess" : "Without mess"} />
            ))}
          </div>

          {/* Sub-fields — only when "with mess" active */}
          {filters.messFilter === "with" && (
            <div className="mt-3 space-y-3 pl-1 border-l-2 border-orange-100">
              {/* Max mess charge */}
              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Max mess charges / month
                </span>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none font-medium">
                    Rs.
                  </span>
                  <input type="number" min="0" max="50000" value={filters.maxMessCharge}
                    onChange={(e) => {
                      const v = Math.min(Number(e.target.value), 50000);
                      set("maxMessCharge", isNaN(v) ? "" : String(v));
                    }}
                    placeholder="Any"
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white
                      placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-400"
                    aria-label="Max mess charges" />
                </div>
              </div>

              {/* Meal frequency */}
              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Meals per day
                </span>
                <div className="flex gap-1.5">
                  {[1, 2, 3].map((n) => (
                    <button key={n} type="button"
                      onClick={() => toggle("mealFreq", n)}
                      aria-pressed={filters.mealFreq.includes(n)}
                      className={`flex-1 py-2 text-xs font-semibold rounded-xl border transition-all
                        focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400
                        ${filters.mealFreq.includes(n)
                          ? "bg-orange-500 border-orange-500 text-white"
                          : "bg-slate-50 border-slate-200 text-slate-600 hover:border-orange-300"}`}>
                      {n}×
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </FilterGroup>

        {/* ── 7. AMENITIES ─────────────────────────────────── */}
        <FilterGroup label="Amenities & Facilities">
          {/* Search input */}
          <div className="relative mb-2">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input type="text" value={amenityQuery}
              onChange={(e) => setAmenityQuery(e.target.value)}
              placeholder="Search amenities…"
              className="w-full pl-7 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white
                placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-400" />
          </div>

          {/* Chips of selected amenities */}
          {filters.amenities.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-2">
              {filters.amenities.map((a) => (
                <span key={a}
                  className="inline-flex items-center gap-1 text-[10px] font-medium bg-orange-50 text-orange-700
                    border border-orange-200 px-2 py-1 rounded-full">
                  {a}
                  <button type="button" onClick={() => toggle("amenities", a)}
                    className="hover:text-orange-900 focus:outline-none" aria-label={`Remove ${a}`}>
                    <X size={9} />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* List */}
          <div className="space-y-1.5">
            {visibleAmenities.map((a) => (
              <CheckRow key={a} label={a}
                checked={filters.amenities.includes(a)}
                onChange={() => toggle("amenities", a)} />
            ))}
            {visibleAmenities.length === 0 && (
              <p className="text-xs text-slate-400">No amenities found.</p>
            )}
          </div>

          {!amenityQuery && allAmenityNames.length > 6 && (
            <button type="button" onClick={() => setAmenityExpanded((v) => !v)}
              className="mt-1.5 text-xs font-semibold text-orange-500 hover:text-orange-600 transition-colors
                focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded">
              {amenityExpanded ? "Show less" : `Show ${allAmenityNames.length - 6} more`}
            </button>
          )}

          {/* Included-only toggle */}
          <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
            <Toggle checked={filters.includedOnly} onChange={(v) => set("includedOnly", v)}
              label="Included in rent only" />
            <p className="text-xs text-slate-400 leading-relaxed pl-0.5">
              Show only hostels where selected amenities are covered by the monthly rent — no extra charge for them.
            </p>
          </div>
        </FilterGroup>

        {/* ── 9. SECURITY DEPOSIT ──────────────────────────── */}
        <FilterGroup label="Security Deposit">
          {depositHint && (
            <p className="text-xs text-slate-400 mb-2 leading-relaxed">{depositHint}</p>
          )}
          <div className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none font-medium">
              Rs.
            </span>
            <input type="number" min="0" max="200000" value={filters.maxDeposit}
              onChange={(e) => {
                const v = Math.min(Number(e.target.value), 200000);
                set("maxDeposit", isNaN(v) ? "" : String(v));
              }}
              placeholder="Max deposit (any)"
              className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white
                placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-400"
              aria-label="Max security deposit" />
          </div>
        </FilterGroup>

      </div>
    </aside>
  );
}

/* ── Sidebar sub-components ── */
function FilterGroup({ label, children }) {
  return (
    <div>
      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
        {label}
      </span>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function CheckRow({ label, checked, onChange }) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer group">
      <span className={`w-4 h-4 rounded-md border-2 flex items-center justify-center shrink-0 transition-all
        ${checked ? "bg-orange-500 border-orange-500" : "border-slate-300 bg-white group-hover:border-orange-400"}`}>
        {checked && (
          <svg viewBox="0 0 12 12" className="w-2.5 h-2.5" fill="none">
            <polyline points="2 6 5 9 10 3" stroke="white" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <input type="checkbox" checked={checked} onChange={onChange} className="sr-only" />
      <span className={`text-xs ${checked ? "text-slate-800 font-medium" : "text-slate-600"}`}>
        {label}
      </span>
    </label>
  );
}

function RadioRow({ name, value, checked, onChange, label }) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer">
      <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-all
        ${checked ? "border-orange-500" : "border-slate-300"}`}>
        {checked && <span className="w-2 h-2 rounded-full bg-orange-500 block" />}
      </span>
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} className="sr-only" />
      <span className={`text-xs ${checked ? "text-slate-800 font-medium" : "text-slate-600"}`}>
        {label}
      </span>
    </label>
  );
}

function Toggle({ checked, onChange, label }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={`text-xs ${checked ? "text-slate-800 font-medium" : "text-slate-600"}`}>
        {label}
      </span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors
          focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2
          ${checked ? "bg-orange-500" : "bg-slate-200"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all
          ${checked ? "left-4" : "left-0.5"}`} />
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ACTIVE FILTER CHIPS
// ─────────────────────────────────────────────────────────────────────────────
function ActiveChips({ filters, campuses, setFilters, onClear }) {
  const chips = [];

  const campusName = campuses.find((c) => c.id === filters.campus)?.name;
  if (campusName) chips.push({ key: "campus", label: campusName });
  if (filters.city) chips.push({ key: "city", label: filters.city });
  filters.hostelType.forEach((v) =>
    chips.push({ key: `type:${v}`, label: TYPE_LABEL[v] ?? v })
  );
  if (filters.gender !== "any")
    chips.push({ key: "gender", label: filters.gender.charAt(0).toUpperCase() + filters.gender.slice(1) });
  if (filters.seatsOnly) chips.push({ key: "seats", label: "Seats available" });
  if (filters.rentMin || filters.rentMax)
    chips.push({
      key: "rent",
      label: filters.rentMin && filters.rentMax
        ? `${pkr(filters.rentMin)} – ${pkr(filters.rentMax)}`
        : filters.rentMin
          ? `From ${pkr(filters.rentMin)}`
          : `Up to ${pkr(filters.rentMax)}`,
    });
  filters.roomTypes.forEach((rt) => chips.push({ key: `room:${rt}`, label: rt }));
  if (filters.messFilter !== "any")
    chips.push({ key: "mess", label: filters.messFilter === "with" ? "With mess" : "Without mess" });
  if (filters.maxMessCharge) chips.push({ key: "messCharge", label: `Mess ≤ ${pkr(filters.maxMessCharge)}` });
  filters.mealFreq.forEach((n) => chips.push({ key: `freq:${n}`, label: `${n}× meals/day` }));
  filters.amenities.forEach((a) => chips.push({ key: `am:${a}`, label: a }));
  if (filters.includedOnly) chips.push({ key: "included", label: "Included in rent" });
  if (filters.maxDeposit) chips.push({ key: "deposit", label: `Deposit ≤ ${pkr(filters.maxDeposit)}` });
  if (filters.nameSearch) chips.push({ key: "name", label: `"${filters.nameSearch}"` });

  if (!chips.length) return null;

  const remove = (key) => {
    if (key === "campus")   return setFilters((p) => ({ ...p, campus: "" }));
    if (key === "city")     return setFilters((p) => ({ ...p, city: "" }));
    if (key === "gender")   return setFilters((p) => ({ ...p, gender: "any" }));
    if (key === "seats")    return setFilters((p) => ({ ...p, seatsOnly: false }));
    if (key === "rent")     return setFilters((p) => ({ ...p, rentMin: "", rentMax: "" }));
    if (key === "mess")     return setFilters((p) => ({ ...p, messFilter: "any" }));
    if (key === "messCharge") return setFilters((p) => ({ ...p, maxMessCharge: "" }));
    if (key === "included") return setFilters((p) => ({ ...p, includedOnly: false }));
    if (key === "deposit")  return setFilters((p) => ({ ...p, maxDeposit: "" }));
    if (key === "name")     return setFilters((p) => ({ ...p, nameSearch: "" }));
    if (key.startsWith("type:")) {
      const v = key.slice(5);
      return setFilters((p) => ({ ...p, hostelType: p.hostelType.filter((x) => x !== v) }));
    }
    if (key.startsWith("room:")) {
      const v = key.slice(5);
      return setFilters((p) => ({ ...p, roomTypes: p.roomTypes.filter((x) => x !== v) }));
    }
    if (key.startsWith("am:")) {
      const v = key.slice(3);
      return setFilters((p) => ({ ...p, amenities: p.amenities.filter((x) => x !== v) }));
    }
    if (key.startsWith("freq:")) {
      const n = Number(key.slice(5));
      return setFilters((p) => ({ ...p, mealFreq: p.mealFreq.filter((x) => x !== n) }));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 mb-4" role="list" aria-label="Active filters">
      {chips.map((chip) => (
        <span key={chip.key} role="listitem"
          className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-100 text-slate-700
            px-3 py-1.5 rounded-full border border-slate-200">
          {chip.label}
          <button type="button" onClick={() => remove(chip.key)}
            className="w-4 h-4 flex items-center justify-center rounded-full hover:bg-slate-300
              transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
            aria-label={`Remove filter: ${chip.label}`}>
            <X size={9} className="text-slate-500" />
          </button>
        </span>
      ))}
      <button type="button" onClick={onClear}
        className="text-xs font-semibold text-orange-500 hover:text-orange-600 transition-colors
          focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 rounded ml-1">
        Clear all
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SEAT STATUS BADGE (green / amber / red — ONLY place these colours appear)
// ─────────────────────────────────────────────────────────────────────────────
function SeatBadge({ seats }) {
  if (seats == null) return null;
  if (seats === 0)
    return <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-red-100 text-red-700">Full</span>;
  if (seats <= 3)
    return <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">Only {seats} left</span>;
  return <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-green-100 text-green-700">Seats available</span>;
}

// ─────────────────────────────────────────────────────────────────────────────
// HOSTEL CARD
// ─────────────────────────────────────────────────────────────────────────────
const PLACEHOLDER =
  "https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=800&auto=format&fit=crop&q=80";

function HostelCard({ hostel, viewMode, isSelected, onSelect, onCostClick, showCostButton, returnSearch }) {
  const navigate         = useNavigate();
  const [saved, setSaved]   = useState(false);
  const [imgErr, setImgErr] = useState(false);

  const coverSrc = imgErr ? PLACEHOLDER
    : hostel.cover_photo
      ? (hostel.cover_photo.startsWith("http") ? hostel.cover_photo : `${API}${hostel.cover_photo}`)
      : PLACEHOLDER;

  const typeLabel = TYPE_LABEL[hostel.hostel_type] ?? "Hostel";

  const rentLabel = (() => {
    const lo = hostel.rent_min;
    const hi = hostel.rent_max;
    if (!lo && !hi) return "Rent not listed";
    if (!hi || lo === hi) return `${pkr(lo)} / month`;
    return `${pkr(lo)} – ${pkr(hi)} / month`;
  })();

  const location = hostel.hostel_type === "campus"
    ? (hostel.campus_name || hostel.location || "Campus")
    : (hostel.location || hostel.address || "Not listed");

  /**
   * Show "Calculate Cost" only when at least one cost-defining filter is active
   * so the breakdown is meaningful. The prop `showCostButton` is passed from the
   * parent which knows the current filter state.
   */

  /* ── LIST VIEW ── */
  if (viewMode === "list") {
    return (
      <article onClick={onSelect}
        className={`bg-white rounded-2xl border shadow-sm hover:shadow-lg hover:-translate-y-0.5
          transition-all duration-300 overflow-hidden flex cursor-pointer
          ${isSelected ? "border-orange-500 ring-2 ring-orange-400" : "border-slate-200/70 hover:border-slate-300"}`}
        aria-label={hostel.name}>

        {/* Image */}
        <div className="relative w-48 shrink-0 overflow-hidden">
          <img src={coverSrc} alt={hostel.name} onError={() => setImgErr(true)}
            className="w-full h-full object-cover" />
          <div className="absolute top-2 left-2">
            <SeatBadge seats={hostel.seats_available} />
          </div>
        </div>

        {/* Details */}
        <div className="flex flex-1 flex-col justify-between p-4 min-w-0">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-widest text-orange-500">
              {typeLabel}
            </span>
            <h3 className="font-bold text-slate-800 text-[15px] leading-tight line-clamp-1 mt-0.5 mb-1.5">
              {hostel.name}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <MapPin size={12} className="text-slate-400 shrink-0" />
              <span className="truncate">{location}</span>
            </div>
          </div>

          {/* Stats */}
          <div className="flex items-center gap-4 mt-3 text-xs text-slate-500">
            <div className="flex items-center gap-1">
              <Home size={12} className="text-slate-400 shrink-0" />
              <span><span className="font-semibold text-slate-700">{hostel.rooms_count ?? "—"}</span> Rooms</span>
            </div>
            <div className="flex items-center gap-1">
              <BedDouble size={12} className="text-slate-400 shrink-0" />
              <span><span className="font-semibold text-slate-700">{hostel.seats_available ?? "—"}</span> Seats left</span>
            </div>
          </div>
        </div>

        {/* Right: rent + buttons */}
        <div className="shrink-0 flex flex-col items-end justify-between p-4 border-l border-slate-100 min-w-[140px]">
          <div className="text-right">
            <p className="text-[10px] text-slate-400 uppercase tracking-wide font-semibold mb-0.5">Rent</p>
            <p className="text-sm font-bold text-slate-800">{rentLabel}</p>
          </div>
          <div className="flex flex-col gap-2 w-full mt-3">
            {showCostButton && (
              <button type="button" onClick={(e) => { e.stopPropagation(); onCostClick(hostel); }}
                className="w-full py-2 text-xs font-semibold text-orange-500 border-2 border-orange-500
                  rounded-xl hover:bg-orange-500 hover:text-white transition-all duration-200
                  focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
                Calculate Cost
              </button>
            )}
            <button type="button" onClick={(e) => { e.stopPropagation(); navigate(`/hostels/${hostel.id}${returnSearch}`); }}
              className="w-full py-2 text-xs font-semibold text-slate-600 border border-slate-200
                rounded-xl hover:bg-slate-50 transition-all
                focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
              View Details
            </button>
          </div>
        </div>
      </article>
    );
  }

  /* ── GRID VIEW ── */
  return (
    <article onClick={onSelect}
      className={`group bg-white rounded-2xl border shadow-sm hover:shadow-lg hover:-translate-y-1
        transition-all duration-300 overflow-hidden flex flex-col h-full cursor-pointer
        ${isSelected ? "border-orange-500 ring-2 ring-orange-400" : "border-slate-200/70 hover:border-slate-300"}`}
      aria-label={hostel.name}>

      {/* Image */}
      <div className="relative overflow-hidden" style={{ aspectRatio: "16/10" }}>
        <img src={coverSrc} alt={hostel.name} onError={() => setImgErr(true)}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />

        {/* Top-left badges */}
        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1.5">
          <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full
            bg-slate-800/80 backdrop-blur-sm text-white">
            {typeLabel}
          </span>
          <SeatBadge seats={hostel.seats_available} />
        </div>

        {/* Top-right heart */}
        <button type="button" onClick={(e) => { e.stopPropagation(); setSaved((v) => !v); }}
          className="absolute top-2.5 right-2.5 w-8 h-8 flex items-center justify-center rounded-full
            bg-white/85 backdrop-blur-sm hover:bg-white transition-all shadow-sm
            focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          aria-label={saved ? "Unsave" : "Save"} aria-pressed={saved}>
          <Heart size={15} fill={saved ? "#f97316" : "none"} stroke={saved ? "#f97316" : "#6b7280"} />
        </button>

        {/* Bottom-left photo count */}
        {(hostel.photos_count > 0) && (
          <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1
            bg-black/55 backdrop-blur-sm text-white text-[10px] font-semibold px-2 py-1 rounded-full">
            <Camera size={11} className="shrink-0" />
            {hostel.photos_count}
          </div>
        )}

        {/* Selected overlay */}
        {isSelected && (
          <div className="absolute inset-0 bg-orange-500/10 flex items-center justify-center">
            <div className="w-8 h-8 rounded-full bg-orange-500 flex items-center justify-center shadow-lg">
              <svg viewBox="0 0 12 12" className="w-4 h-4" fill="none">
                <polyline points="2 6 5 9 10 3" stroke="white" strokeWidth="2.5"
                  strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-col flex-1 p-4">

        {/* Type + name */}
        <span className="text-[10px] font-semibold uppercase tracking-widest text-orange-500 mb-0.5">
          {typeLabel}
        </span>
        <h3 className="font-bold text-slate-800 text-[15px] leading-tight line-clamp-2 mb-2">
          {hostel.name}
        </h3>

        {/* Location */}
        <div className="flex items-start gap-1.5 text-xs text-slate-500 mb-3">
          <MapPin size={13} className="text-slate-400 shrink-0 mt-0.5" />
          <span className="line-clamp-2">{location}</span>
        </div>

        {/* Stats — rooms + seats + rent */}
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <Home size={13} className="text-slate-400 shrink-0" />
            <span>
              <span className="font-semibold text-slate-700">{hostel.rooms_count ?? "—"}</span>
              {" Rooms"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <BedDouble size={13} className="text-slate-400 shrink-0" />
            <span>
              <span className="font-semibold text-slate-700">{hostel.seats_available ?? "—"}</span>
              {" Seats left"}
            </span>
          </div>
        </div>
        <p className="mt-2.5 text-xs font-semibold text-slate-700">
          {rentLabel}
        </p>

        {/* CTAs */}
        <div className={`mt-auto pt-4 ${showCostButton ? "grid grid-cols-2 gap-2" : ""}`}>
          {showCostButton && (
            <button type="button"
              onClick={(e) => { e.stopPropagation(); onCostClick(hostel); }}
              className="py-2.5 text-xs font-semibold text-orange-500 border-2 border-orange-500
                rounded-xl hover:bg-orange-500 hover:text-white transition-all duration-200
                focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
              Calculate Cost
            </button>
          )}
          <button type="button"
            onClick={(e) => { e.stopPropagation(); navigate(`/hostels/${hostel.id}${returnSearch}`); }}
            className={`py-2.5 text-xs font-semibold rounded-xl transition-all
              focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400
              ${showCostButton
                ? "text-slate-600 border border-slate-200 hover:bg-slate-50"
                : "w-full text-orange-500 border-2 border-orange-500 hover:bg-orange-500 hover:text-white"
              }`}>
            View Details
          </button>
        </div>
      </div>
    </article>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// COST BREAKDOWN DIALOG
// ─────────────────────────────────────────────────────────────────────────────
function CostDialog({ hostel, selectedRoomType, activeFilters, onClose }) {
  const navigate           = useNavigate();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]    = useState("");

  /* Fetch full detail on mount */
  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/api/hostels/public/${encodeURIComponent(hostel.id)}`)
      .then((r) => r.json())
      .then((d) => { if (!cancelled) setDetail(d.hostel); })
      .catch(() => { if (!cancelled) setError("Could not load hostel details."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [hostel.id]);

  /* ESC to close */
  useEffect(() => {
    const h = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [onClose]);

  /* ── Compute cost once detail is loaded ── */
  const cost = useMemo(() => {
    if (!detail) return null;

    /* Room rent — match selected room type (case-insensitive, strip non-alphanum)
       or fall back to cheapest with a note */
    let roomRent   = null;
    let roomLabel  = "Starting from";
    let roomNoMatch = false;
    let roomRentNotListed = true;

    if (Array.isArray(detail.rooms) && detail.rooms.length > 0) {
      const normalise = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

      const matchRoom = selectedRoomType
        ? detail.rooms.find((r) => normalise(r.type) === normalise(selectedRoomType))
        : null;

      if (selectedRoomType && !matchRoom) roomNoMatch = true;

      const pricedRooms = detail.rooms.filter((room) => {
        const rent = Number(room.monthlyRent);
        return Number.isFinite(rent) && rent > 0;
      });
      const useRoom = matchRoom || pricedRooms.reduce(
        (min, room) => (Number(room.monthlyRent) < Number(min?.monthlyRent ?? Infinity) ? room : min), null
      );
      if (useRoom) {
        roomLabel = useRoom.type ?? "Room";
        const rent = Number(useRoom.monthlyRent);
        if (Number.isFinite(rent) && rent > 0) {
          roomRent = rent;
          roomRentNotListed = false;
        }
      }
    }

    /* Mess */
    const mess         = detail.mess || null;
    const messAvail    = mess?.available === true;
    const messCharges  = messAvail ? (Number(mess.charges) || 0) : 0;
    const messFreqMap  = { one: "1× per day", two: "2× per day", three: "3× per day" };
    const messFreqText = messAvail ? (messFreqMap[mess.frequency] ?? "") : "";
    const messPolicy   = mess?.policy
      ? (["mandatory", "compulsory"].includes(String(mess.policy).toLowerCase()) ? "Mandatory" : "Optional")
      : null;

    /* Security */
    const secFee     = Number(detail.securityFee) || 0;
    const secTypes   = Array.isArray(detail.securityTypes) ? detail.securityTypes.join(", ") : "";
    const secRefund  = detail.securityTypes ? "Refund per hostel policy" : null;

    /* Amenities with extra charges (inRoomItems from detail API) */
    const amenRows = [];
    if (Array.isArray(detail.inRoomItems)) {
      detail.inRoomItems.forEach((name) => {
        amenRows.push({ name, amount: 0, included: true });
      });
    }
    if (Array.isArray(detail.facilities)) {
      detail.facilities.forEach((f) => {
        const amt = Number(f.amount) || 0;
        amenRows.push({ name: f.name, amount: amt, included: amt === 0 });
      });
    }

    /* Totals */
    const amenExtra     = amenRows.reduce((s, r) => s + (r.included ? 0 : r.amount), 0);
    const monthlyTotal  = roomRent == null
      ? null
      : roomRent + (messPolicy === "Optional" ? 0 : messCharges) + amenExtra;
    const firstMonth    = monthlyTotal == null ? null : monthlyTotal + secFee;

    return {
      roomRent, roomLabel, roomNoMatch, roomRentNotListed,
      messAvail, messCharges, messFreqText, messPolicy,
      secFee, secTypes, secRefund,
      amenRows,
      monthlyTotal, firstMonth,
    };
  }, [detail, selectedRoomType]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog" aria-modal="true" aria-label="Cost breakdown">

      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col
        max-h-[90vh]">

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 py-5 border-b border-slate-100">
          <div>
            <p className="text-xs font-semibold text-orange-500 uppercase tracking-widest mb-0.5">
              Cost Breakdown
            </p>
            <h2 className="text-lg font-bold text-slate-800 leading-tight">{hostel.name}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              What you will actually pay if you choose this hostel
            </p>
          </div>
          <button type="button" onClick={onClose}
            className="shrink-0 w-8 h-8 flex items-center justify-center rounded-xl hover:bg-slate-100
              transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
            aria-label="Close">
            <X size={18} className="text-slate-500" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto hl-sb px-6 py-5 space-y-5">

          {/* Applied filter context — always shown immediately */}
          {(selectedRoomType || activeFilters?.messFilter === "with" || activeFilters?.amenities?.length > 0) && (
            <div className="rounded-xl bg-orange-50 border border-orange-100 px-4 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-orange-500 mb-1.5">
                Based on your filters
              </p>
              <div className="flex flex-wrap gap-1.5">
                {selectedRoomType && (
                  <span className="text-xs bg-white border border-orange-200 text-orange-700 px-2.5 py-1 rounded-full font-medium">
                    {selectedRoomType}
                  </span>
                )}
                {activeFilters?.messFilter === "with" && (
                  <span className="text-xs bg-white border border-orange-200 text-orange-700 px-2.5 py-1 rounded-full font-medium">
                    With mess
                  </span>
                )}
                {activeFilters?.amenities?.map((a) => (
                  <span key={a} className="text-xs bg-white border border-orange-200 text-orange-700 px-2.5 py-1 rounded-full font-medium">
                    {a}
                  </span>
                ))}
              </div>
            </div>
          )}

          {loading && (
            <div className="flex items-center gap-3 text-sm text-slate-500 py-6">
              <div className="w-5 h-5 border-2 border-orange-500 border-t-transparent rounded-full animate-spin shrink-0" />
              Loading cost details…
            </div>
          )}
          {error && (
            <p className="text-sm text-red-600 py-4">{error}</p>
          )}

          {cost && (
            <>
              {/* Monthly recurring */}
              <section>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-3">
                  Monthly Recurring
                </p>
                <div className="space-y-2">
                  {/* Room rent */}
                  <CostRow icon={<DoorOpen size={15} className="text-orange-500" />}
                    label={`Room rent${cost.roomLabel !== "Starting from" ? ` (${cost.roomLabel})` : ""}`}
                    value={cost.roomRent != null ? pkr(cost.roomRent) + " /mo" : "Not disclosed"}
                    note={
                      cost.roomNoMatch
                        ? cost.roomRent != null
                          ? `"${selectedRoomType}" room not listed by this hostel — showing cheapest priced room`
                          : `"${selectedRoomType}" room and rent are not listed by this hostel`
                        : cost.roomRentNotListed
                          ? "Rent not disclosed by owner"
                          : cost.roomLabel === "Starting from"
                          ? "Select a room type for exact rent"
                          : null
                    } />

                  {/* Mess */}
                  {cost.messAvail && (
                    <CostRow icon={<Utensils size={15} className="text-orange-500" />}
                      label={`Mess${cost.messFreqText ? ` (${cost.messFreqText})` : ""}`}
                      value={cost.messCharges > 0 ? pkr(cost.messCharges) + " /mo" : "Included"}
                      note={cost.messPolicy ? `${cost.messPolicy} — not counted in total if optional` : null}
                      soft={cost.messPolicy === "Optional"} />
                  )}

                  {/* Amenity extras */}
                  {cost.amenRows.filter((r) => !r.included).map((r) => (
                    <CostRow key={r.name} icon={<Info size={15} className="text-orange-500" />}
                      label={r.name} value={pkr(r.amount) + " /mo"} />
                  ))}

                  {/* Included amenities */}
                  {cost.amenRows.filter((r) => r.included).map((r) => (
                    <CostRow key={r.name} icon={<Info size={15} className="text-slate-300" />}
                      label={r.name} value="Included ✓" soft />
                  ))}
                </div>

                {/* Monthly subtotal */}
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-800">Monthly total</span>
                  <span className="text-sm font-bold text-orange-500">
                    {cost.monthlyTotal != null ? pkr(cost.monthlyTotal) : "—"}
                  </span>
                </div>
              </section>

              {/* One-time on arrival */}
              <section>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-3">
                  One-Time on Arrival
                </p>
                <div className="space-y-2">
                  {cost.secFee > 0
                    ? <CostRow icon={<ShieldCheck size={15} className="text-orange-500" />}
                        label="Security deposit" value={pkr(cost.secFee)}
                        note={cost.secRefund} />
                    : <p className="text-xs text-slate-400 italic">Security deposit not disclosed by owner.</p>
                  }
                </div>

                {/* First-month total */}
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="text-sm font-bold text-slate-800">First-month total</span>
                    <p className="text-[10px] text-slate-400 mt-0.5">Monthly + security deposit</p>
                  </div>
                  <span className="text-lg font-extrabold text-orange-500">
                    {cost.firstMonth != null ? pkr(cost.firstMonth) : "—"}
                  </span>
                </div>
              </section>

              {/* Notes */}
              {(cost.secTypes || cost.messPolicy) && (
                <section className="rounded-xl bg-slate-50 border border-slate-100 p-4 space-y-1.5">
                  {cost.secTypes && (
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold">Security:</span> {cost.secTypes}
                    </p>
                  )}
                  {cost.messPolicy && (
                    <p className="text-xs text-slate-600">
                      <span className="font-semibold">Mess policy:</span> {cost.messPolicy}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                    Amounts are based on information provided by the hostel owner.
                    Verify directly before committing.
                  </p>
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 flex gap-3">
          <button type="button" onClick={onClose}
            className="flex-1 py-3 text-sm font-semibold text-slate-600 border border-slate-200
              rounded-xl hover:bg-slate-50 transition-colors focus:outline-none
              focus-visible:ring-2 focus-visible:ring-orange-400">
            Close
          </button>
          <button type="button" onClick={() => navigate(`/hostels/${hostel.id}`)}
            className="flex-1 py-3 text-sm font-semibold text-white bg-orange-500 rounded-xl
              hover:bg-orange-600 transition-colors shadow focus:outline-none
              focus-visible:ring-2 focus-visible:ring-orange-400">
            View Full Details
          </button>
        </div>
      </div>
    </div>
  );
}

function CostRow({ icon, label, value, note, soft = false }) {
  return (
    <div className="flex items-start gap-3">
      <span className="shrink-0 mt-0.5">{icon}</span>
      <div className="flex-1 min-w-0">
        <span className={`text-xs font-medium ${soft ? "text-slate-400" : "text-slate-700"}`}>
          {label}
        </span>
        {note && <p className="text-[10px] text-slate-400 mt-0.5 leading-relaxed">{note}</p>}
      </div>
      <span className={`text-xs font-semibold shrink-0 ${soft ? "text-slate-400" : "text-slate-800"}`}>
        {value}
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SKELETON CARD
// ─────────────────────────────────────────────────────────────────────────────
function SkeletonCard({ viewMode }) {
  if (viewMode === "list") {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden flex animate-pulse h-40">
        <div className="w-56 shrink-0 bg-slate-200" />
        <div className="flex-1 p-5 space-y-3">
          <div className="h-3.5 bg-slate-200 rounded w-3/4" />
          <div className="h-3 bg-slate-100 rounded w-1/2" />
          <div className="h-3 bg-slate-100 rounded w-2/5" />
        </div>
      </div>
    );
  }
  return (
    <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden animate-pulse flex flex-col">
      <div className="bg-slate-200" style={{ aspectRatio: "16/10" }} />
      <div className="p-4 space-y-2.5">
        <div className="h-4 bg-slate-200 rounded w-3/4" />
        <div className="h-3 bg-slate-100 rounded w-1/2" />
        <div className="h-3 bg-slate-100 rounded w-2/5" />
        <div className="flex gap-1.5 mt-1">
          {["w-12", "w-16", "w-10"].map((width) => (
            <div key={width} className={`h-5 bg-slate-100 rounded-full ${width}`} />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <div className="h-9 bg-slate-100 rounded-xl" />
          <div className="h-9 bg-slate-100 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// TOOLBAR
// ─────────────────────────────────────────────────────────────────────────────
function Toolbar({ total, showing, sortBy, setSortBy, viewMode, setViewMode, hasCampus }) {
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef(null);

  useEffect(() => {
    const h = (e) => {
      if (sortRef.current && !sortRef.current.contains(e.target)) setSortOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const activeLabel = SORT_OPTIONS.find((o) => o.id === sortBy)?.label ?? "Sort";

  return (
    <div className="flex items-center gap-3 mb-4 flex-wrap">
      <p className="text-sm text-gray-500 flex-1 min-w-max">
        Showing{" "}
        <span className="font-semibold text-gray-700">{showing}</span>
        {" of "}
        <span className="font-semibold text-gray-700">{total}</span> hostels
      </p>

      {/* Sort */}
      <div className="relative" ref={sortRef}>
        <button type="button" onClick={() => setSortOpen((o) => !o)}
          aria-haspopup="listbox" aria-expanded={sortOpen}
          className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border
            border-gray-200 bg-white text-gray-600 hover:border-orange-300 hover:text-orange-500
            transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
          <ArrowUpDown size={15} />
          {activeLabel}
          <ChevronDown size={13} className={`transition-transform ${sortOpen ? "rotate-180" : ""}`} />
        </button>

        {sortOpen && (
          <div role="listbox" aria-label="Sort options"
            className="absolute right-0 mt-2 w-56 bg-white border border-gray-100 rounded-xl shadow-lg py-1 z-20">
            {SORT_OPTIONS.map((opt) => {
              const disabled = opt.id === "nearest" && !hasCampus;
              return (
                <button key={opt.id} type="button" role="option"
                  aria-selected={sortBy === opt.id} disabled={disabled}
                  onClick={() => { if (!disabled) { setSortBy(opt.id); setSortOpen(false); } }}
                  className={`w-full text-left px-4 py-2.5 text-sm transition
                    ${disabled ? "text-slate-300 cursor-not-allowed"
                      : sortBy === opt.id ? "bg-orange-50 text-orange-600 font-medium"
                      : "text-gray-700 hover:bg-gray-50"}`}>
                  {opt.label}
                  {disabled && <span className="ml-1.5 text-[10px]">(select campus first)</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Grid / List toggle */}
      <div className="flex items-center bg-gray-100 p-1 rounded-lg" role="group" aria-label="View mode">
        {[
          { id: "grid", Icon: LayoutGrid, label: "Grid view" },
          { id: "list", Icon: List,       label: "List view" },
        ].map(({ id, Icon, label }) => (
          <button key={id} type="button" onClick={() => setViewMode(id)}
            aria-label={label} aria-pressed={viewMode === id}
            className={`p-2 rounded transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400
              ${viewMode === id ? "bg-white text-orange-500 shadow-sm" : "text-gray-500 hover:text-gray-700"}`}>
            <Icon size={18} />
          </button>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MOBILE FILTER DRAWER
// ─────────────────────────────────────────────────────────────────────────────
function MobileDrawer({ open, onClose, children, matchCount, onReset }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose} aria-hidden="true" />
      <div className="absolute bottom-0 left-0 right-0 max-h-[90vh] bg-white rounded-t-3xl
        shadow-2xl flex flex-col">
        {/* Handle */}
        <div className="shrink-0 px-5 pt-4 pb-3 border-b border-slate-100">
          <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4" aria-hidden="true" />
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-800">Filters</h2>
            <button type="button" onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-slate-100 transition-colors
                focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
              aria-label="Close filters">
              <X size={18} className="text-slate-500" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">{children}</div>

        {/* Sticky footer */}
        <div className="shrink-0 px-5 py-4 border-t border-slate-100 flex gap-3">
          <button type="button" onClick={onReset}
            className="flex-1 py-3 text-sm font-semibold text-slate-600 border border-slate-200
              rounded-xl hover:bg-slate-50 transition-colors focus:outline-none
              focus-visible:ring-2 focus-visible:ring-orange-400">
            Reset
          </button>
          <button type="button" onClick={onClose}
            className="flex-1 py-3 text-sm font-semibold text-white bg-orange-500 rounded-xl
              hover:bg-orange-600 transition-colors shadow focus:outline-none
              focus-visible:ring-2 focus-visible:ring-orange-400">
            Show {matchCount} hostels
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// EMPTY / ERROR STATES
// ─────────────────────────────────────────────────────────────────────────────
function EmptyState({ onReset }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="w-20 h-20 mb-5 rounded-2xl bg-slate-100 flex items-center justify-center">
        <Home size={36} className="text-slate-300" />
      </div>
      <h3 className="text-lg font-bold text-slate-700 mb-2">No hostels match your filters</h3>
      <p className="text-sm text-slate-400 mb-6 max-w-xs">
        Try adjusting or clearing your filters to see more results.
      </p>
      <button type="button" onClick={onReset}
        className="px-6 py-2.5 text-sm font-semibold text-white bg-orange-500 rounded-xl
          hover:bg-orange-600 active:scale-95 transition-all shadow-md
          focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
        Reset filters
      </button>
    </div>
  );
}

function ErrorState({ onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center mb-4">
        <Info size={28} className="text-red-400" />
      </div>
      <h3 className="text-base font-bold text-slate-700 mb-1">Could not load hostels</h3>
      <p className="text-sm text-slate-400 mb-5">Check your connection and try again.</p>
      <button type="button" onClick={onRetry}
        className="px-5 py-2.5 text-sm font-semibold text-white bg-orange-500 rounded-xl
          hover:bg-orange-600 transition-all focus:outline-none
          focus-visible:ring-2 focus-visible:ring-orange-400">
        Try again
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────────────────────
export default function HostelListingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const resultRef = useRef(null);

  /* ── Data ── */
  const [hostels,  setHostels]  = useState([]);
  const [campuses, setCampuses] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [apiError, setApiError] = useState(false);

  /* ── UI ── */
  const [visibleCount,     setVisibleCount]      = useState(PAGE_SIZE);
  const [mobileOpen,       setMobileOpen]        = useState(false);
  const [costHostel,       setCostHostel]        = useState(null);  // hostel object for dialog

  /* ── Filters (seeded from URL on mount) ── */
  const [filters, setFilters] = useState(() => {
    const typeParam = searchParams.get("type") ?? "";
    const rentMinParam = searchParams.get("rentMin") ?? "";
    const rentMaxParam = searchParams.get("rentMax") ?? "";
    const roomTypeParam = searchParams.get("roomType") ?? "";
    const parseArrayParam = (key) => {
      const value = searchParams.get(key);
      if (!value) return [];
      try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return value.split(",").filter(Boolean);
      }
    };
    return {
      ...DEFAULT_FILTERS,
      city:       searchParams.get("city")     ?? "",
      campus:     searchParams.get("campus")   ?? "",
      gender:     searchParams.get("gender")   ?? "any",
      nameSearch: searchParams.get("name")     ?? "",
      // Restore array filters from comma-separated URL params
      hostelType: typeParam     ? typeParam.split(",").filter(Boolean) : [],
      roomTypes:  roomTypeParam ? roomTypeParam.split(",").filter(Boolean) : [],
      rentMin:    rentMinParam  ? rentMinParam : "",
      rentMax:    rentMaxParam  ? rentMaxParam : "",
      seatsOnly:  searchParams.get("seatsOnly") === "true",
      messFilter: searchParams.get("messFilter") ?? "any",
      maxMessCharge: searchParams.get("maxMessCharge") ?? "",
      mealFreq: parseArrayParam("mealFreq").map(Number).filter((value) => [1, 2, 3].includes(value)),
      amenities: parseArrayParam("amenities").map(String),
      includedOnly: searchParams.get("includedOnly") === "true",
      maxDeposit: searchParams.get("maxDeposit") ?? "",
      radius: Number(searchParams.get("radius")) || DEFAULT_FILTERS.radius,
    };
  });
  const [viewMode, setViewMode] = useState(() =>
    searchParams.get("viewMode") === "list" ? "list" : "grid"
  );
  const [sortBy, setSortBy] = useState(() =>
    SORT_OPTIONS.some((option) => option.id === searchParams.get("sortBy"))
      ? searchParams.get("sortBy")
      : "newest"
  );
  const [heroSearchResetKey, setHeroSearchResetKey] = useState(0);

  /* ── Sync filters and listing preferences → URL (300ms debounce) ── */
  const syncRef = useRef(null);
  useEffect(() => {
    clearTimeout(syncRef.current);
    syncRef.current = setTimeout(() => {
      const p = new URLSearchParams();
      if (filters.city)                     p.set("city",     filters.city);
      if (filters.campus)                   p.set("campus",   filters.campus);
      if (filters.gender !== "any")         p.set("gender",   filters.gender);
      if (filters.nameSearch)               p.set("name",     filters.nameSearch);
      if (filters.hostelType.length)        p.set("type",     filters.hostelType.join(","));
      if (filters.rentMin)                  p.set("rentMin",  String(filters.rentMin));
      if (filters.rentMax)                  p.set("rentMax",  String(filters.rentMax));
      if (filters.roomTypes.length)         p.set("roomType", filters.roomTypes.join(","));
      if (filters.seatsOnly)                p.set("seatsOnly", "true");
      if (filters.messFilter !== "any")     p.set("messFilter", filters.messFilter);
      if (filters.maxMessCharge)            p.set("maxMessCharge", String(filters.maxMessCharge));
      if (filters.mealFreq.length)          p.set("mealFreq", JSON.stringify(filters.mealFreq));
      if (filters.amenities.length)         p.set("amenities", JSON.stringify(filters.amenities));
      if (filters.includedOnly)             p.set("includedOnly", "true");
      if (filters.maxDeposit)               p.set("maxDeposit", String(filters.maxDeposit));
      if (filters.radius !== DEFAULT_FILTERS.radius) p.set("radius", String(filters.radius));
      if (sortBy !== "newest")              p.set("sortBy", sortBy);
      if (viewMode !== "grid")              p.set("viewMode", viewMode);
      setSearchParams(p, { replace: true });
    }, 300);
    return () => clearTimeout(syncRef.current);
  }, [filters, sortBy, viewMode, setSearchParams]);

  /* ── Load hostels ── */
  // loadHostels is kept as a useCallback only for the retry button's stable ref.
  // The initial fetch on mount runs in its own effect with an inline async fn
  // so the linter does not flag synchronous setState calls inside an effect body.
  const loadHostels = useCallback(async () => {
    setLoading(true);
    setApiError(false);
    try {
      const r = await fetch(`${API}/api/hostels/public`);
      if (!r.ok) throw new Error();
      const d = await r.json();
      setHostels(Array.isArray(d.hostels) ? d.hostels : []);
    } catch {
      setApiError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  /* ── Load campuses ── */
  useEffect(() => {
    fetch(`${API}/api/campuses`)
      .then((r) => r.json())
      .then((d) => {
        const list = Array.isArray(d) ? d : (d.campuses ?? []);
        setCampuses(
          list
            .filter((c) => c?.name && c.name.trim())
            .map((c) => {
              const rawName = c.name.trim();
              const uniName = (c.university_name ?? "").trim();
              const displayName =
                uniName &&
                !rawName.toLowerCase().includes(uniName.toLowerCase()) &&
                rawName.length <= 24
                  ? `${uniName} – ${rawName}`
                  : rawName;
              return {
                id:   c.id,
                name: displayName,
                city: c.city ?? "",
                lat:  c.lat  ?? null,
                lng:  c.lng  ?? null,
              };
            })
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoading(true);
      setApiError(false);
      try {
        const r = await fetch(`${API}/api/hostels/public`);
        if (!r.ok) throw new Error();
        const d = await r.json();
        if (!cancelled) setHostels(Array.isArray(d.hostels) ? d.hostels : []);
      } catch {
        if (!cancelled) setApiError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => { cancelled = true; };
  }, []);

  /* ── Selected campus (for radius + sort) ── */
  const selectedCampus = useMemo(
    () => campuses.find((c) => c.id === filters.campus) ?? null,
    [campuses, filters.campus]
  );

  /* ── Rent bounds + security deposit range from live data ── */
  const rentBounds = useMemo(() => {
    const rents    = hostels
      .flatMap((h) => [h.rent_min, h.rent_max])
      .filter((r) => r != null && Number(r) > 0)
      .map(Number);
    const deposits = hostels
      .map((h) => Number(h.security_fee) || 0)
      .filter((d) => d > 0);
    return {
      min:        rents.length    ? Math.min(...rents)    : 0,
      max:        rents.length    ? Math.max(...rents)    : 100000,
      minDeposit: deposits.length ? Math.min(...deposits) : 0,
      maxDeposit: deposits.length ? Math.max(...deposits) : 0,
    };
  }, [hostels]);

  /* ── All unique amenity names from live data — normalised to Title Case ── */
  const allAmenityNames = useMemo(() => {
    const names = new Map(); // titleCase → canonical label
    hostels.forEach((h) => {
      // prefer amenities_full (has charge data), fall back to amenities string[]
      const src = Array.isArray(h.amenities_full) && h.amenities_full.length
        ? h.amenities_full
        : (Array.isArray(h.amenities) ? h.amenities : []);

      src.forEach((item) => {
        const raw = typeof item === "string" ? item : item?.name;
        if (!raw || !raw.trim()) return;
        const key = toTitle(raw);
        if (!names.has(key)) names.set(key, key);
      });
    });
    return [...names.values()].sort();
  }, [hostels]);

  /* ── FILTER + SORT PIPELINE ── */
  const filtered = useMemo(() => {
    return hostels.filter((h) => {
      /* Name search */
      if (filters.nameSearch &&
        !h.name.toLowerCase().includes(filters.nameSearch.toLowerCase()))
        return false;

      /* City — prefer explicit city fields when present so university names in location don't false-match */
      if (filters.city) {
        const cityFields = [h.city, h.campus_city].filter(Boolean);
        const haystack = (cityFields.length ? cityFields : [h.location, h.address])
          .filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(filters.city.toLowerCase())) return false;
      }

      /* Hostel type — OR within group, DB value "campus"/"private" */
      if (filters.hostelType.length &&
        !filters.hostelType.includes(h.hostel_type))
        return false;

      /* Both-gender hostels accept either a boys or girls search. */
      if (filters.gender !== "any") {
        const g = h.gender ? h.gender.toLowerCase() : null;
        if (g !== filters.gender && g !== "both") return false;
      }

      /* Room type — OR within selected types, case-insensitive match.
         Hostels without room type data cannot be confirmed as a match. */
      if (filters.roomTypes.length > 0) {
        const hTypes = Array.isArray(h.room_types) ? h.room_types : [];
        const normalise = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const hNorm = hTypes.map(normalise);
        const anyMatch = filters.roomTypes.some((sel) =>
          hNorm.includes(normalise(sel))
        );
        if (!anyMatch) return false;
      }

      /* Seats available
         null  = campus_hostels with no inventory data
         0     = confirmed full
         When toggle is ON the student wants confirmation → exclude null too */
      if (filters.seatsOnly) {
        if (h.seats_available === null || !(Number(h.seats_available) > 0)) return false;
      }

      /* Rent — activate only when user has moved the slider away from the
         data bounds.  Storing "" initially means "not set" but after one
         slider interaction the value becomes a number.  Compare against
         bounds so campus_hostels with rent_min=null are not excluded when
         the slider is still at its default full-range position. Once the
         range is restrictive, hostels without matching rent data are excluded.
         When a room type is selected, compare only against that room type's rent. */
      const rentActive =
        (filters.rentMin !== "" && Number(filters.rentMin) > rentBounds.min) ||
        (filters.rentMax !== "" && Number(filters.rentMax) < rentBounds.max);

      if (rentActive) {
        const lo = filters.rentMin !== "" ? Number(filters.rentMin) : 0;
        const hi = filters.rentMax !== "" ? Number(filters.rentMax) : Infinity;
        const normalise = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const prices = filters.roomTypes.length > 0
          ? (Array.isArray(h.room_type_rents) ? h.room_type_rents : [])
            .filter((room) =>
              filters.roomTypes.some((selected) =>
                normalise(selected) === normalise(room.room_type)
              )
            )
            .map((room) => Number(room.monthly_rent))
            .filter((rent) => Number.isFinite(rent) && rent > 0)
          : [h.rent_min, h.rent_max].filter((rent) => rent != null).map(Number)
            .filter((rent) => Number.isFinite(rent) && rent > 0);

        if (!prices.length) return false;
        const rMin = Math.min(...prices);
        const rMax = Math.max(...prices);
        if (rMax < lo || rMin > hi) return false;
      }

      /* Mess — only confirmed availability can match "with" or "without". */
      if (filters.messFilter !== "any") {
        const messAvail = h.mess_available; // true | false | null
        if (messAvail == null) return false;
        if (filters.messFilter === "with" && messAvail !== true) return false;
        if (filters.messFilter === "without" && messAvail !== false) return false;

        if (filters.messFilter === "with" && filters.maxMessCharge !== "") {
          const messCharge = Number(h.mess_charges);
          if (h.mess_charges == null || !Number.isFinite(messCharge) ||
            messCharge > Number(filters.maxMessCharge)) return false;
        }
        if (filters.messFilter === "with" && filters.mealFreq.length > 0) {
          const freqMap = { one: 1, two: 2, three: 3 };
          const hFreq = freqMap[h.mess_frequency];
          if (hFreq == null || !filters.mealFreq.includes(hFreq)) return false;
        }
      }

      /* Amenities — AND across all selected, case-insensitive Title Case match */
      if (filters.amenities.length > 0) {
        // Use amenities_full (has charge data) when present; fall back to amenities[]
        const srcList = Array.isArray(h.amenities_full) && h.amenities_full.length
          ? h.amenities_full
          : (Array.isArray(h.amenities) ? h.amenities.map((n) => ({ name: n, amount: null })) : []);

        const hAmenities = srcList.map((item) => ({
          name:   toTitle(typeof item === "string" ? item : item?.name ?? ""),
          amount: typeof item === "string" ? null : (item?.amount ?? null),
        })).filter((x) => x.name);

        const allMatch = filters.amenities.every((sel) => {
          const selTitle = toTitle(sel);
          const match = hAmenities.find((a) => a.name === selTitle);
          if (!match) return false;
          if (filters.includedOnly) {
            // Blank is explicitly marked as included in registered hostel listings;
            // null means the source did not provide charge information.
            if (match.amount === "") return true;
            if (match.amount == null) return false;
            const amt = Number(match.amount);
            return Number.isFinite(amt) && amt === 0;
          }
          return true;
        });
        if (!allMatch) return false;
      }

      /* A max-deposit filter requires a disclosed, valid deposit amount. */
      if (filters.maxDeposit !== "") {
        const securityFee = Number(h.security_fee);
        if (h.security_fee == null || !Number.isFinite(securityFee) ||
          securityFee > Number(filters.maxDeposit)) return false;
      }

      /* Use the requested radius whenever both locations are known. If either
         location is missing, only a direct campus association can confirm a match. */
      if (filters.campus) {
        const campusIdMatch = h.campus_id && h.campus_id === filters.campus;
        const campusHasCoordinates = selectedCampus?.lat != null && selectedCampus?.lng != null;
        const hostelHasCoordinates = h.lat != null && h.lng != null;

        if (campusHasCoordinates && hostelHasCoordinates) {
          const dist = haversine(
            Number(selectedCampus.lat), Number(selectedCampus.lng),
            Number(h.lat),              Number(h.lng)
          );
          if (dist > filters.radius) return false;
        } else if (!campusIdMatch) {
          return false;
        } else if (campusHasCoordinates && h.nearby_distance) {
          const kmMatch = String(h.nearby_distance).match(/(\d+(?:\.\d+)?)\s*km/i);
          if (kmMatch && Number(kmMatch[1]) > filters.radius) return false;
        }
      }

      return true;
    });
  }, [hostels, filters, selectedCampus, rentBounds]);

  /* ── Sort ── */
  const sorted = useMemo(() => {
    const list = [...filtered];
    if (sortBy === "rent-low")
      list.sort((a, b) => (Number(a.rent_min) || Infinity) - (Number(b.rent_min) || Infinity));
    else if (sortBy === "rent-high")
      list.sort((a, b) => (Number(b.rent_min) || -Infinity) - (Number(a.rent_min) || -Infinity));
    else if (sortBy === "seats")
      list.sort((a, b) => (Number(b.seats_available) || 0) - (Number(a.seats_available) || 0));
    else if (sortBy === "nearest" && selectedCampus?.lat && selectedCampus?.lng) {
      list.sort((a, b) => {
        const dA = a.lat ? haversine(Number(selectedCampus.lat), Number(selectedCampus.lng), Number(a.lat), Number(a.lng)) : Infinity;
        const dB = b.lat ? haversine(Number(selectedCampus.lat), Number(selectedCampus.lng), Number(b.lat), Number(b.lng)) : Infinity;
        return dA - dB;
      });
    }
    return list;
  }, [filtered, sortBy, selectedCampus]);

  /* ── Collapse to first page on filter change ── */
  const filterSig = JSON.stringify({ filters, sortBy });
  const [lastSig, setLastSig] = useState(filterSig);
  if (lastSig !== filterSig) { setLastSig(filterSig); setVisibleCount(PAGE_SIZE); }

  const visible = sorted.slice(0, visibleCount);

  /* ── Handlers ── */
  const handleReset = () => {
    setFilters(DEFAULT_FILTERS);
    setSortBy("newest");
    setHeroSearchResetKey((key) => key + 1);
  };

  const updateHeroFilters = ({ campusId, city, name }) => {
    setFilters((p) => ({
      ...p,
      // Use explicit undefined check so clearing a field (empty string) works correctly
      campus:     campusId !== undefined ? campusId : p.campus,
      radius:     campusId !== undefined && campusId !== p.campus ? DEFAULT_FILTERS.radius : p.radius,
      city:       city     !== undefined ? city     : p.city,
      nameSearch: name     !== undefined ? name     : p.nameSearch,
    }));
  };

  const handleHeroSearch = (search) => {
    updateHeroFilters(search);
    setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const activeFilterCount = [
    filters.hostelType.length,
    filters.gender !== "any",
    filters.seatsOnly,
    filters.rentMin || filters.rentMax,
    filters.roomTypes.length,
    filters.messFilter !== "any",
    filters.maxMessCharge,
    filters.mealFreq.length,
    filters.amenities.length,
    filters.includedOnly,
    filters.maxDeposit,
    filters.campus,
    filters.city,
    filters.nameSearch,
  ].filter(Boolean).length;

  /* ── Active room type for cost dialog (first selected, or null) ── */
  const activeRoomType = filters.roomTypes[0] ?? null;

  return (
    <div className="bg-gray-50 min-h-screen font-sans">

      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <section className="relative min-h-[480px] sm:min-h-[560px] flex items-center justify-center overflow-hidden">
        <video autoPlay loop muted playsInline preload="auto"
          className="absolute w-full h-full object-cover">
          <source src={heroVideo} type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/50 to-black/70"
          aria-hidden="true" />

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <div className="text-center text-white mb-10">
            <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest
              uppercase bg-white/15 backdrop-blur-sm border border-white/20 text-white/90
              px-4 py-1.5 rounded-full mb-5">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-400 inline-block" aria-hidden="true" />
              Explore Hostels Near Your Campus
            </span>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold mb-4 leading-tight drop-shadow-lg
              text-white/80">
              Find your{" "}
              <span className="text-orange-400">perfect hostel.</span>
            </h1>
            <p className="text-white/80 text-sm sm:text-base max-w-xl mx-auto leading-relaxed drop-shadow">
              Filter by campus, city, rent, or amenities and compare options side by side.
            </p>
          </div>

          <HeroSearchBar
            key={heroSearchResetKey}
            campuses={campuses}
            filters={filters}
            onSearch={handleHeroSearch}
            onFiltersChange={updateHeroFilters}
          />
        </div>
      </section>

      {/* ── PAGE BODY ─────────────────────────────────────────────────────── */}
      <div ref={resultRef}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 scroll-mt-20">

        {/* Mobile filter trigger */}
        <div className="lg:hidden mb-5">
          <button type="button" onClick={() => setMobileOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border
              border-slate-200 bg-white text-slate-600 hover:border-orange-400 hover:text-orange-500
              transition-all shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
            <Filter size={15} />
            Filters
            {activeFilterCount > 0 && (
              <span className="ml-0.5 inline-flex items-center justify-center w-5 h-5 text-[10px]
                font-bold text-white bg-orange-500 rounded-full">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex gap-8 items-start">

          {/* ── SIDEBAR (desktop) ── */}
          <div className="hidden lg:block">
            <FilterSidebar
              filters={filters}
              setFilters={setFilters}
              onReset={handleReset}
              matchCount={filtered.length}
              campuses={campuses}
              rentBounds={rentBounds}
              allAmenityNames={allAmenityNames}
            />
          </div>

          {/* ── RESULTS ── */}
          <main className="flex-1 min-w-0" aria-live="polite" aria-label="Hostel results">

            <Toolbar
              total={sorted.length}
              showing={Math.min(visibleCount, sorted.length)}
              sortBy={sortBy} setSortBy={setSortBy}
              viewMode={viewMode} setViewMode={setViewMode}
              hasCampus={!!filters.campus}
            />

            <ActiveChips
              filters={filters}
              campuses={campuses}
              setFilters={setFilters}
              onClear={handleReset}
            />

            {/* States */}
            {loading ? (
              <div className={viewMode === "grid"
                ? "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6"
                : "space-y-4"}>
                {Array.from({ length: 6 }).map((_, i) => (
                  <SkeletonCard key={i} viewMode={viewMode} />
                ))}
              </div>
            ) : apiError ? (
              <ErrorState onRetry={loadHostels} />
            ) : sorted.length === 0 ? (
              <EmptyState onReset={handleReset} />
            ) : (
              <>
                <div className={viewMode === "grid"
                  ? "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6"
                  : "space-y-4"}>
                  {visible.map((hostel) => (
                    <HostelCard
                      key={hostel.id}
                      hostel={hostel}
                      returnSearch={searchParams.toString() ? `?${searchParams.toString()}` : ""}
                      viewMode={viewMode}
                      isSelected={false}
                      onSelect={() => {}}
                      showCostButton={
                        filters.roomTypes.length > 0 ||
                        filters.messFilter === "with" ||
                        filters.maxDeposit !== "" ||
                        filters.amenities.length > 0
                      }
                      onCostClick={(h) => setCostHostel(h)}
                    />
                  ))}
                </div>

                {/* Pagination */}
                {sorted.length > visibleCount ? (
                  <div className="flex flex-col items-center gap-2 mt-10">
                    <button type="button" onClick={() => setVisibleCount((p) => p + PAGE_SIZE)}
                      className="px-7 py-3 text-sm font-semibold text-white bg-orange-500 rounded-xl
                        hover:bg-orange-600 active:scale-95 transition-all shadow-md
                        focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
                      View All Hostels{" "}
                      <span className="font-normal opacity-90">
                        ({sorted.length - visibleCount} more)
                      </span>
                    </button>
                    <p className="text-xs text-gray-400">
                      Showing {Math.min(visibleCount, sorted.length)} of {sorted.length} hostels
                    </p>
                  </div>
                ) : visibleCount > PAGE_SIZE && sorted.length > PAGE_SIZE ? (
                  <div className="flex justify-center mt-8">
                    <button type="button"
                      onClick={() => { setVisibleCount(PAGE_SIZE); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                      className="px-6 py-2.5 text-sm font-medium text-orange-600 border border-orange-300
                        rounded-xl hover:bg-orange-50 transition-all
                        focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
                      Show Less
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </main>
        </div>
      </div>

      {/* ── MOBILE DRAWER ── */}
      <MobileDrawer open={mobileOpen} onClose={() => setMobileOpen(false)}
        matchCount={filtered.length} onReset={handleReset}>
        <FilterSidebar
          filters={filters}
          setFilters={setFilters}
          onReset={handleReset}
          matchCount={filtered.length}
          campuses={campuses}
          rentBounds={rentBounds}
          allAmenityNames={allAmenityNames}
        />
      </MobileDrawer>

      {/* ── COST DIALOG ── */}
      {costHostel && (
        <CostDialog
          hostel={costHostel}
          selectedRoomType={activeRoomType}
          activeFilters={filters}
          onClose={() => setCostHostel(null)}
        />
      )}
    </div>
  );
}
