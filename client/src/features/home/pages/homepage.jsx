import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { ADMISSION_STATUS_LABEL, getAdmissionStatus } from "../../../shared/utils/admissionStatus";
import { useNavigate, useLocation } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Filter,
  GraduationCap,
  Heart,
  Info,
  LayoutGrid,
  List,
  MapPin,
  Search,
  SquareCheck,
  X,
} from "lucide-react";
const heroVideo = "/video4.mp4";
import SearchBar from "../../../shared/components/SearchBar";
import { API } from "../../../shared/api/client";
import { getProgramHierarchy } from "../../university/api/university";
import { getCampusFilterOptions } from "../../campus/api/campus";

const RIPHAH_CAMPUS_IMAGES = [
  {
    match: /\bi\s*14\b|hajj complex/,
    image: "https://riphah.edu.pk/islamabad/i14/images/visual-01.jpg",
  },
  {
    match: /al mizan|almizan|rawalpindi|peshawar road/,
    image: "https://riphah.edu.pk/islamabad/al-mizan/images/visual-01.jpg",
  },
  {
    match: /\bg\s*7\b|7th avenue/,
    image: "https://riphah.edu.pk/islamabad/g7/images/visual-01.jpg",
  },
  {
    match: /gulberg green/,
    image: "https://riphah.edu.pk/islamabad/gulberg-green/images/visual-01.jpg",
  },
  {
    match: /raiwind/,
    image: "https://riphah.edu.pk/lahore/raiwind/images/visual-01.jpg",
  },
  {
    match: /gulberg/,
    image: "https://riphah.edu.pk/lahore/gulberg/images/visual-01.jpg",
  },
  {
    match: /\bqie\b|quaid e azam industrial/,
    image: "https://riphah.edu.pk/lahore/qie/images/visual-01.jpg",
  },
  {
    match: /malakand|kanju|swat/,
    image: "https://riphah.edu.pk/malakand/images/visual-01.jpg",
  },
  {
    match: /faisalabad|satiana/,
    image:
      "https://riphahfsd.edu.pk/wp-content/uploads/2025/08/RIUF-Hero-Section-Image-V1.1.png",
  },
  {
    match: /sahiwal|multan bypass/,
    image:
      "https://riphahsahiwal.edu.pk/wp-content/uploads/2026/10/Neoclassical-Red-Brick-Building-and-Gardens-1.png",
  },
  {
    match: /peshawar|warsak/,
    image: "https://riphahpsh.edu.pk/assets/images/slider/hero-slide-1.webp",
  },
  {
    match: /gujranwala|gondalwala/,
    image: "https://riphahgrw.edu.pk/assets/img/about/about-thumb2-1.jpg",
  },
  {
    match: /\bislamabad\b/,
    image: "https://riphah.edu.pk/islamabad/i14/images/visual-01.jpg",
  },
  {
    match: /\blahore\b/,
    image: "https://riphah.edu.pk/lahore/raiwind/images/visual-01.jpg",
  },
];

function getRiphahCampusImage(campus) {
  const campusName = `${campus.name || campus.campusName || ""} ${campus.city || ""}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  return RIPHAH_CAMPUS_IMAGES.find(({ match }) => match.test(campusName))?.image || null;
}

// Canonical values so data typed in different ways still matches the filter options.
function canonicalProvince(province) {
  const p = String(province || "").trim().toLowerCase();
  if (/islamabad|ict|capital/.test(p)) return "Islamabad Capital Territory";
  if (/^kpk?$|khyber|pakhtunkhwa|nwfp/.test(p)) return "Khyber Pakhtunkhwa";
  if (/punjab/.test(p)) return "Punjab";
  if (/sindh|sind/.test(p)) return "Sindh";
  if (/balochistan|baluchistan/.test(p)) return "Balochistan";
  if (/azad|ajk|kashmir/.test(p)) return "Azad Jammu & Kashmir";
  if (/gilgit|^gb$/.test(p)) return "Gilgit-Baltistan";
  // Return the stored value as-is — province column is set at campus registration
  return province?.trim() || "";
}

function canonicalGender(g) {
  const v = String(g || "").trim().toLowerCase();
  if (!v) return "Co-Education"; // NULL / empty → treat as co-ed (safe default for Pakistani universities)
  if (/co-?ed|coeducation|mixed|both/.test(v)) return "Co-Education";
  if (/women|female|girl/.test(v)) return "Women Only";
  if (/\bmen\b|male|boy/.test(v)) return "Men Only";
  return g;
}

function normalizeLiveCampus(c) {
  const rawType = (c.campus_type || "").trim();
  const isMain =
    c.is_main === 1 || c.is_main === true ||
    rawType.toLowerCase() === "main" ||
    rawType.toLowerCase() === "main campus";

  const normaliseCampusType = (t) => {
    const lower = t.toLowerCase();
    if (lower.includes("main"))     return "Main Campus";
    if (lower.includes("sub"))      return "Sub Campus";
    if (lower.includes("regional")) return "Regional Campus";
    if (lower.includes("city"))     return "City Campus";
    return t || "City Campus";
  };

  const universityName = c.university_name || c.universityName || "";
  const riphahImage = universityName.toLowerCase().includes("riphah")
    ? getRiphahCampusImage(c)
    : null;
  let coverImg = c.cover_image || riphahImage || c.university_banner || null;
  if (coverImg && !/^https?:\/\//i.test(coverImg)) {
    coverImg = `${API}${coverImg}`;
  }

  const admissionStatus = getAdmissionStatus(c).type;

  // API returns [{name, level, degree_type, fee_numeric}] or plain strings.
  const rawPrograms = Array.isArray(c.programs) ? c.programs : [];
  const programObjects = rawPrograms.map((p) =>
    typeof p === "string"
      ? { name: p, level: "", degree_type: "", fee_numeric: 0, min_marks: null, entry_tests: [] }
      : {
          name: p.name || "",
          level: p.level || "",
          degree_type: p.degree_type || "",
          fee_numeric: Number(p.fee_numeric) || 0,                       // 0 = unknown
          min_marks: p.min_marks === null || p.min_marks === undefined ? null : Number(p.min_marks),
          entry_tests: Array.isArray(p.entry_tests) ? p.entry_tests : [], // [] = unknown
        }
  );
  // Plain name array for hero search text matching
  const programNames = programObjects.map((p) => p.name).filter(Boolean);

  const feeMin = Number(c.fee_min) || 0;
  const feeMax = Number(c.fee_max) || feeMin;

  let shifts = [];
  if (Array.isArray(c.shifts) && c.shifts.length) {
    shifts = c.shifts;
  } else {
    if (c.shift_morning) shifts.push("Morning");
    if (c.shift_evening) shifts.push("Evening");
    if (c.shift_weekend) shifts.push("Weekend");
  }

  const universityType = (() => {
    const raw = (c.sector || c.university_type || c.universityType || "").trim();
    // Normalize DB values to the two canonical labels the filter + badge use
    if (/^public$|^govt|^semi-govt/i.test(raw)) return "Public";
    if (/^pvt|^private/i.test(raw))             return "Private";
    return raw;
  })();

  return {
    ...c,
    id:               c.id,
    campusName:       c.name           || c.campusName    || "Campus",
    universityName:   c.university_name || c.universityName || "",
    universityId:     c.university_id   || c.universityId   || "",
    city:             c.city            || "",
    province:         canonicalProvince(c.province),
    area:             c.area            || "",
    coverImage:       coverImg,
    cover_image:      coverImg,
    universityType,
    campusCategory:   isMain ? "Main Campus" : normaliseCampusType(rawType),
    admissionStatus,
    genderType:       canonicalGender(c.gender_policy || c.genderType),
    programObjects,   // [{name, level, degree_type, fee_numeric}] -- used by level/program filters
    programs:         programNames,    // plain strings -- used by hero search text match
    feePerSemester:   feeMin,
    fee_min:          feeMin,
    fee_max:          feeMax,
    hostelAvailable:  !!c.hostel_available,
    hostelGenders:    Array.isArray(c.hostel_genders) ? c.hostel_genders : [], // ["Boys","Girls"]
    scholarshipAvailable: !!(c.scholarship_available || c.scholarships_available),
    shifts,
    entryTests:       Array.isArray(c.entry_tests) ? c.entry_tests : [],
    minMarksRequired: Number(c.min_marks) > 0 ? Number(c.min_marks) : null,    // null = unknown
    students:         c.students  || null,
    is_main:          isMain,
  };
}

// programMatchesLevel
// Maps a sidebar Level button label to a DB programs.level / degree_type value.
function programMatchesLevel(prog, lvl) {
  const dbLevel    = (prog.level        || "").toLowerCase().trim();
  const degreeType = (prog.degree_type  || "").toLowerCase().trim();
  const name       = (prog.name         || "").toLowerCase().trim();

  if (lvl === "Undergraduate") {
    if (["undergraduate", "ug"].includes(dbLevel)) return true;
    const ugDegrees = ["bs", "bba", "be", "b.sc", "bsc", "llb", "pharm-d", "pharmd", "dpt", "mbbs", "bds", "dvm", "b.arch", "bscn", "bsn"];
    if (ugDegrees.includes(degreeType)) return true;
    if (ugDegrees.some(d => name.startsWith(d + " "))) return true;
    if (name.includes("bachelor")) return true;
    return false;
  }
  if (lvl === "MS / MPhil") {
    if (["ms", "mphil", "ms_mphil"].includes(dbLevel)) return true;
    const msDegrees = ["ms", "mphil", "m.phil", "mba", "m.sc", "msc", "llm", "mph", "m.ed", "m.arch"];
    if (msDegrees.includes(degreeType)) return true;
    if (msDegrees.some(d => name.startsWith(d + " "))) return true;
    if (name.includes("master") || name === "mba") return true;
    return false;
  }
  if (lvl === "PhD") {
    if (dbLevel === "phd") return true;
    if (degreeType === "phd") return true;
    if (name.startsWith("phd ") || name === "phd" || name.includes("doctor of philosophy")) return true;
    return false;
  }
  if (lvl === "Associate Degree") {
    if (dbLevel.includes("associate") || dbLevel === "adp") return true;
    if (degreeType === "adp" || degreeType.includes("associate")) return true;
    if (name.includes("associate degree")) return true;
    return false;
  }
  if (lvl === "Diploma") {
    if (dbLevel.includes("diploma")) return true;
    if (degreeType.includes("diploma") || degreeType === "pgd") return true;
    if (name.includes("diploma")) return true;
    return false;
  }
  return false;
}

// programMatchesToolbarLabel
// Fuzzy-matches a DB program object against a canonical backend program label.
// DB stores: { name:"Computer Science", degree_type:"BS", level:"Undergraduate" }
// Label:     "BS Computer Science (BSCS)"
function programSelectionKey(selection) {
  if (typeof selection === "string") return selection.toLowerCase();
  return [
    selection.category || selection.level || "",
    selection.degree_type || "",
    selection.label || "",
  ].join("|").toLowerCase();
}

function programCategory(program) {
  const degreeType = (program.degree_type || "").trim().toLowerCase();
  const name = (program.name || "").trim().toLowerCase();
  if (["adp", "ad", "associate degree"].includes(degreeType) || /^adp(?:\s|$)/.test(name)) {
    return "adp";
  }
  return (program.level || "Other").trim().toLowerCase();
}

function programMatchesToolbarLabel(prog, selection) {
  const dbName     = (prog.name        || "").toLowerCase();
  const degType    = (prog.degree_type || "").toLowerCase();
  const dbLevel    = (prog.level       || "").toLowerCase();
  const selectedProgram = typeof selection === "string"
    ? { label: selection }
    : selection;
  const selectedDegreeType = (selectedProgram.degree_type || "").toLowerCase();
  const selectedCategory = (selectedProgram.category || selectedProgram.level || "").toLowerCase();
  if (selectedDegreeType && degType !== selectedDegreeType) return false;
  if (selectedCategory && programCategory(prog) !== selectedCategory) return false;

  const label = selectedProgram.label;
  const labelLower = label.toLowerCase();

  // 1. Label contains the db name as a whole phrase, not just as a substring
  // of a larger compound name. Use word boundaries.
  // e.g. label "BS Computer Science" should match db "computer science" ✓
  // but label "BS Computer Science" should NOT match db "science" alone ✗
  if (dbName.length > 3 && labelLower.includes(dbName)) {
    // Extra guard: ensure dbName is not a mere substring of a longer word in the label
    // by checking word boundary on both ends
    const idx = labelLower.indexOf(dbName);
    const before = idx === 0 ? true : !/[a-z]/.test(labelLower[idx - 1]);
    const after  = idx + dbName.length >= labelLower.length ? true : !/[a-z]/.test(labelLower[idx + dbName.length]);
    if (before && after) return true;
  }

  // 2. Strip degree-type prefix + abbreviation from label, then compare.
  // Use word-boundary matching so "computer science" does NOT match
  // "mathematics with computer science" — the stripped label must be the
  // whole subject, not just a substring of a longer program name.
  const stripped = labelLower
    .replace(/^\s*(bs|ms|phd|bba|be|mba|b\.sc|m\.sc|llm|llb|dpt|adp|pharmd|pharm-d|mphil|m\.phil|m\.ed)\s+/i, "")
    .replace(/\s*\([^)]*\)\s*/g, "")
    .trim();
  // exact match after stripping
  if (stripped.length > 3 && stripped === dbName) return true;
  // label is more specific than dbName (e.g. label "data science specialization" vs db "data science")
  if (stripped.length > 3 && stripped.includes(dbName) && dbName.length > 3) return true;

  // 3. Degree-type prefix match — label starts with degree type and contains dbName as a whole phrase
  const firstWord = labelLower.split(/\s+/)[0];
  if (firstWord === degType) {
    const idx = labelLower.indexOf(dbName);
    if (idx !== -1) {
      const before = idx === 0 ? true : !/[a-z]/.test(labelLower[idx - 1]);
      const after  = idx + dbName.length >= labelLower.length ? true : !/[a-z]/.test(labelLower[idx + dbName.length]);
      if (before && after) return true;
    }
  }

  // 4. Level-aware PhD / MS fallback
  const wholePhrase = (haystack, needle) => {
    const idx = haystack.indexOf(needle);
    if (idx === -1) return false;
    const before = idx === 0 ? true : !/[a-z]/.test(haystack[idx - 1]);
    const after  = idx + needle.length >= haystack.length ? true : !/[a-z]/.test(haystack[idx + needle.length]);
    return before && after;
  };
  if (dbLevel === "phd" && labelLower.startsWith("phd") && wholePhrase(labelLower, dbName)) return true;
  if (["ms", "mphil"].includes(dbLevel) && (labelLower.startsWith("ms ") || labelLower.startsWith("ms\t")) && wholePhrase(labelLower, dbName)) return true;

  return false;
}
const ADMISSION_STYLE = {
  open: "bg-green-100 text-green-800",
  closing_soon: "bg-amber-100 text-amber-800",
  upcoming: "bg-indigo-100 text-indigo-700",
  closed: "bg-slate-100 text-slate-600",
  unknown: "bg-blue-100 text-blue-700",
};
const UNI_TYPE_STYLE = {
  "Public":  "bg-teal-100 text-teal-700",
  "Private": "bg-purple-100 text-purple-700",
};
const SORT_OPTIONS = [
  { id: "alpha", label: "Alphabetical (A\u2013Z)" },
  { id: "fee-low", label: "Fee: Low to High" },
  { id: "fee-high", label: "Fee: High to Low" },
];

function matchesQuery(node, query) {
  const q = query.toLowerCase();
  if (typeof node === "string") return node.toLowerCase().includes(q);
  if (node.label.toLowerCase().includes(q)) return true;
  if (node.children) return node.children.some((c) => matchesQuery(c, q));
  return false;
}

function TreeNode({ node, depth, selected, onSelect, query }) {
  const isLeaf = typeof node === "string";
  const label = isLeaf ? node : node.label;
  const hasChildren = !isLeaf && node.children && node.children.length > 0;

  const isSelectableLeaf = isLeaf || !hasChildren;
  const [open, setOpen] = useState(depth === 0);

  if (query && !matchesQuery(node, query)) return null;

  if (isSelectableLeaf) {
    const selection = isLeaf ? { label } : node;
    const isSelected = selected.some(
      (item) => programSelectionKey(item) === programSelectionKey(selection),
    );
    return (
      <button
        onClick={() => onSelect(selection)}
        className={`w-full text-left py-1.5 rounded-lg text-sm transition flex items-center justify-between ${
          isSelected
            ? "bg-orange-50 text-orange-600 font-medium"
            : "text-gray-600 hover:bg-gray-100"
        }`}
        style={{ paddingLeft: `${depth * 14 + 12}px`, paddingRight: "12px" }}
      >
        <span>{label}</span>
        {isSelected && (
          <span className="text-orange-400 text-xs shrink-0 ml-2">
            &#10003;
          </span>
        )}
      </button>
    );
  }

  const autoOpen = Boolean(query && matchesQuery(node, query));

  return (
    <div>
      <button
        onClick={() => hasChildren && setOpen((o) => !o)}
        className="w-full flex items-center gap-1.5 py-1.5 rounded-lg text-sm font-semibold text-gray-800 hover:bg-gray-100 transition"
        style={{ paddingLeft: `${depth * 14 + 12}px`, paddingRight: "12px" }}
      >
        {hasChildren ? (
          <ChevronRight
            className={`w-3 h-3 shrink-0 text-gray-400 transition-transform ${
              open || autoOpen ? "rotate-90" : ""
            }`}
            strokeWidth={2.5}
          />
        ) : (
          <span className="w-3 shrink-0" />
        )}
        <span>{label}</span>
      </button>
      {(open || autoOpen) && hasChildren && (
        <div>
          {node.children.map((child, i) => (
            <TreeNode
              key={i}
              node={child}
              depth={depth + 1}
              selected={selected}
              onSelect={onSelect}
              query={query}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ProgramPicker({ selected, onToggle }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [programTree, setProgramTree] = useState([]);
  const [hasLoadedPrograms, setHasLoadedPrograms] = useState(false);
  const [loadingPrograms, setLoadingPrograms] = useState(false);
  const [programLoadError, setProgramLoadError] = useState("");
  const programRequestInFlight = useRef(false);
  const ref = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const loadPrograms = () => {
    if (hasLoadedPrograms || programRequestInFlight.current) return;
    programRequestInFlight.current = true;
    setLoadingPrograms(true);
    setProgramLoadError("");

    getProgramHierarchy()
      .then((groups) => {
        if (!Array.isArray(groups)) {
          throw new Error("The program hierarchy response was invalid.");
        }
        setProgramTree(groups);
        setHasLoadedPrograms(true);
      })
      .catch((error) => {
        setProgramLoadError(error.message || "Could not load programs.");
      })
      .finally(() => {
        programRequestInFlight.current = false;
        setLoadingPrograms(false);
      });
  };

  const triggerLabel =
    selected.length === 0
      ? "Degree & Program"
      : selected.length === 1
        ? "1 Program Selected"
        : `${selected.length} Programs Selected`;

  return (
    <div className="relative" ref={ref}>
      {/* Trigger - same height/border/radius as other toolbar buttons */}
      <button
        type="button"
        onClick={() => {
          const willOpen = !open;
          setOpen(willOpen);
          if (willOpen) loadPrograms();
        }}
        className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border transition-all whitespace-nowrap flex-1 ${
          selected.length > 0
            ? "bg-orange-50 text-orange-600 border-orange-200 shadow-sm"
            : "bg-white text-gray-600 border-gray-200 hover:border-orange-300 hover:text-orange-500"
        }`}
      >
        <GraduationCap className="w-4 h-4 shrink-0" />
        {triggerLabel}
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* Popover panel - styled like Sort dropdown */}
      {open && (
        <div className="absolute left-0 top-full mt-2 w-[360px] sm:w-[420px] bg-white rounded-xl shadow-lg border border-gray-100 z-30 overflow-hidden">

          <div className="p-3 border-b border-gray-100">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search programs, e.g. BSCS"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent"
              />
            </div>
          </div>
          {/* Tree - scrollable */}
          <div className="max-h-72 overflow-y-auto p-2">
            {loadingPrograms && (
              <p className="px-3 py-4 text-sm text-gray-500">Loading programs...</p>
            )}
            {programLoadError && (
              <div className="px-3 py-4 text-sm text-red-600">
                <p>{programLoadError}</p>
                <button
                  type="button"
                  onClick={loadPrograms}
                  className="mt-2 font-semibold text-orange-600"
                >
                  Try again
                </button>
              </div>
            )}
            {!loadingPrograms && !programLoadError && programTree.length === 0 && (
              <p className="px-3 py-4 text-sm text-gray-500">No programs are currently available.</p>
            )}
            {programTree.map((node, i) => (
              <TreeNode
                key={node.label || i}
                node={node}
                depth={0}
                selected={selected}
                onSelect={onToggle}
                query={query}
              />
            ))}
          </div>

          <div className="flex items-center justify-between px-4 py-2.5 border-t border-gray-100 bg-gray-50">
            <span className="text-xs text-gray-500">
              {selected.length} selected
            </span>
            <button
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-orange-500 hover:text-orange-600"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ProgramChip({ label, onRemove }) {
  return (
    <span className="inline-flex items-center gap-1.5 bg-orange-50 text-orange-700 text-xs font-medium pl-3 pr-2 py-1.5 rounded-full border border-orange-100">
      {label}
      <button
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        className="w-4 h-4 flex items-center justify-center rounded-full hover:bg-orange-200 transition"
      >
        <X className="w-2.5 h-2.5" strokeWidth={3} />
      </button>
    </span>
  );
}

function AdvancedFilters({ filters, setFilters, onResetAll, matchCount, filterOptions = { provinces: [] } }) {
  const toggleFilterArray = (key, val) =>
    setFilters((prev) => ({
      ...prev,
      [key]: prev[key]?.includes(val)
        ? prev[key].filter((x) => x !== val)
        : [...(prev[key] || []), val],
    }));

  const minMarksValue = filters.minMarks !== undefined ? filters.minMarks : 40;
  const sliderPercentage = ((minMarksValue - 40) / (100 - 40)) * 100;

  return (
    <div className="w-[300px] bg-white rounded-2xl border border-gray-200 p-5 shadow-sm font-sans select-none text-slate-700">

      <div className="flex items-center justify-between pb-3.5 mb-5 border-b border-gray-100">
        <h3 className="text-base font-semibold text-slate-800">Filters</h3>
        <button
          type="button"
          onClick={onResetAll}
          className="text-xs font-semibold text-[#f97316] hover:text-orange-600 transition-colors cursor-pointer"
        >
          Reset All
        </button>
      </div>

      <div className="space-y-5 text-sm">

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            Location
          </span>
          <div className="flex flex-wrap gap-1.5">
            {filterOptions.provinces.map(({ province }) => {
              const isSelected = filters.provinces?.includes(province);
              return (
                <button
                  key={province}
                  type="button"
                  onClick={() => toggleFilterArray("provinces", province)}
                  className={`text-xs px-2.5 py-1 rounded-lg border transition-all text-left leading-tight ${
                    isSelected
                      ? "bg-[#f97316] border-[#f97316] text-white font-medium shadow-xs"
                      : "bg-slate-50 border-gray-200 text-slate-600 hover:bg-slate-100 hover:border-gray-300 font-normal"
                  }`}
                >
                  {province}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            Level
          </span>
          <div
            role="radiogroup"
            aria-label="Level"
            className="flex flex-wrap gap-1.5"
          >
            {[
              "Undergraduate",
              "MS / MPhil",
              "PhD",
              "Associate Degree",
              "Diploma",
            ].map((lvl) => {
              const isSelected = filters.level === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      level: prev.level === lvl ? "" : lvl,
                    }))
                  }
                  className={`text-xs px-2.5 py-1 rounded-lg border transition-all text-left leading-tight ${
                    isSelected
                      ? "bg-[#f97316] border-[#f97316] text-white font-medium shadow-xs"
                      : "bg-slate-50 border-gray-200 text-slate-600 hover:bg-slate-100 hover:border-gray-300 font-normal"
                  }`}
                >
                  {lvl}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            University Type
          </span>
          <div className="flex gap-2">
            {["Public", "Private"].map((type) => {
              const isSelected = filters.universityType?.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleFilterArray("universityType", type)}
                  className={`px-3.5 py-1 text-xs rounded-lg border transition-all ${
                    isSelected
                      ? "bg-[#f97316] border-[#f97316] text-white font-medium shadow-xs"
                      : "bg-slate-50 border-gray-200 text-slate-600 hover:bg-slate-100 hover:border-gray-300 font-normal"
                  }`}
                >
                  {type}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            Campus Category
          </span>
          <div className="flex flex-wrap gap-1.5">
            {["Main Campus", "Sub Campus", "Regional Campus", "City Campus"].map((cat) => {
              const isSelected = filters.campusType?.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleFilterArray("campusType", cat)}
                  className={`px-2.5 py-1 text-xs rounded-lg border transition-all ${
                    isSelected
                      ? "bg-[#f97316] border-[#f97316] text-white font-medium shadow-xs"
                      : "bg-slate-50 border-gray-200 text-slate-600 hover:bg-slate-100 hover:border-gray-300 font-normal"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            Admission Status
          </span>
          <div className="space-y-2">
            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="admissionStatus"
                value="any"
                checked={filters.admissionStatus === "any" || !filters.admissionStatus}
                onChange={() => setFilters((p) => ({ ...p, admissionStatus: "any" }))}
                className="w-4 h-4 text-orange-500 accent-orange-500 focus:ring-orange-400 cursor-pointer"
              />
              <span>Any</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="admissionStatus"
                value="open"
                checked={filters.admissionStatus === "open"}
                onChange={() => setFilters((p) => ({ ...p, admissionStatus: "open" }))}
                className="w-4 h-4 text-orange-500 accent-[#f97316] focus:ring-orange-400 cursor-pointer"
              />
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span>Open</span>
              </span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="admissionStatus"
                value="closing_soon"
                checked={filters.admissionStatus === "closing_soon"}
                onChange={() => setFilters((p) => ({ ...p, admissionStatus: "closing_soon" }))}
                className="w-4 h-4 text-orange-500 accent-[#f97316] focus:ring-orange-400 cursor-pointer"
              />
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                <span>Closing Soon</span>
              </span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="admissionStatus"
                value="upcoming"
                checked={filters.admissionStatus === "upcoming"}
                onChange={() => setFilters((p) => ({ ...p, admissionStatus: "upcoming" }))}
                className="w-4 h-4 text-orange-500 accent-[#f97316] focus:ring-orange-400 cursor-pointer"
              />
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
                <span>Opening Soon</span>
              </span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="radio"
                name="admissionStatus"
                value="closed"
                checked={filters.admissionStatus === "closed"}
                onChange={() => setFilters((p) => ({ ...p, admissionStatus: "closed" }))}
                className="w-4 h-4 text-orange-500 accent-[#f97316] focus:ring-orange-400 cursor-pointer"
              />
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
                <span>Closed</span>
              </span>
            </label>

            <div>
              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="admissionStatus"
                  value="unknown"
                  checked={filters.admissionStatus === "unknown"}
                  onChange={() => setFilters((p) => ({ ...p, admissionStatus: "unknown" }))}
                  className="w-4 h-4 text-orange-500 accent-[#f97316] focus:ring-orange-400 cursor-pointer"
                />
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full border border-slate-300 bg-transparent shrink-0" />
                  <span className="text-slate-400">Unknown</span>
                </span>
              </label>
              <span className="text-[10px] text-slate-400 pl-[26px] block mt-0.5">
                status not yet published
              </span>
            </div>
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            Gender Policy
          </span>
          <div className="space-y-2">
            {["Any", "Co-Education", "Women Only", "Men Only"].map((g) => {
              const isChecked =
                g === "Any"
                  ? filters.genderPolicy === "any" || !filters.genderPolicy
                  : filters.genderPolicy === g;
              return (
                <label key={g} className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="genderPolicy"
                    value={g}
                    checked={isChecked}
                    onChange={() =>
                      setFilters((p) => ({
                        ...p,
                        genderPolicy: g === "Any" ? "any" : g,
                      }))
                    }
                    className="w-4 h-4 text-orange-500 accent-[#f97316] focus:ring-orange-400 cursor-pointer"
                  />
                  <span>{g}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            Shift
          </span>
          <div className="flex gap-1.5 flex-wrap">
            {["Morning", "Evening", "Weekend"].map((s) => {
              const isSelected = filters.shifts?.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleFilterArray("shifts", s)}
                  className={`px-3 py-1 text-xs rounded-lg border transition-all ${
                    isSelected
                      ? "bg-[#f97316] border-[#f97316] text-white font-medium shadow-xs"
                      : "bg-slate-50 border-gray-200 text-slate-600 hover:bg-slate-100 hover:border-gray-300 font-normal"
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            My Marks
          </span>
          <div className="flex justify-between items-center text-xs font-medium text-slate-700 mb-1.5">
            <span>My Intermediate %</span>
            <span className="text-[#f97316] font-semibold">{minMarksValue}%</span>
          </div>
          <input
            type="range"
            min="40"
            max="100"
            value={minMarksValue}
            onChange={(e) =>
              setFilters((p) => ({ ...p, minMarks: Number(e.target.value) }))
            }
            style={{
              background: `linear-gradient(to right, #f97316 0%, #f97316 ${sliderPercentage}%, #e2e8f0 ${sliderPercentage}%, #e2e8f0 100%)`,
              accentColor: "#f97316",
            }}
            className="w-full h-1.5 rounded-lg appearance-none cursor-pointer"
          />
          <div className="flex justify-between text-[11px] text-slate-400 mt-1">
            <span>40%</span>
            <span>100%</span>
          </div>
          {matchCount !== undefined && (
            <p className="text-xs text-green-700 font-medium mt-1.5 flex items-center gap-1">
              <span>{minMarksValue === 40 ? `All ${matchCount} campuses match` : `${matchCount} campuses match`}</span>
            </p>
          )}
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
            Tuition Fee / Semester (PKR)
          </span>
          <p className={`text-xs mb-2 ${(!filters.minFee && !filters.maxFee) ? "text-slate-400" : "text-orange-500 font-medium"}`}>
            {(!filters.minFee && !filters.maxFee)
              ? "Any fee"
              : `${filters.minFee ? "From PKR " + Number(filters.minFee).toLocaleString() : "Up to"} \u2013 ${filters.maxFee ? "PKR " + Number(filters.maxFee).toLocaleString() : "any"}`}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {/* Min Fee */}
            <div className="relative">
              <select
                value={filters.minFee || ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setFilters((p) => ({
                    ...p,
                    minFee: val,
                    // if new min > current max, clear max
                    maxFee: p.maxFee && val && Number(val) >= Number(p.maxFee) ? "" : p.maxFee,
                  }));
                }}
                className={`w-full appearance-none bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 pr-6 text-xs transition cursor-pointer focus:outline-none focus:border-orange-500 ${
                  !filters.minFee ? "text-slate-400" : "text-slate-700 font-medium"
                }`}
              >
                <option value="">Min fee</option>
                <option value="20000">20k</option>
                <option value="30000">30k</option>
                <option value="50000">50k</option>
                <option value="75000">75k</option>
                <option value="100000">1 Lakh</option>
                <option value="150000">1.5 Lakh</option>
                <option value="200000">2 Lakh</option>
                <option value="300000">3 Lakh</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Max Fee */}
            <div className="relative">
              <select
                value={filters.maxFee || ""}
                onChange={(e) => {
                  const val = e.target.value;
                  setFilters((p) => ({
                    ...p,
                    maxFee: val,
                    // if new max < current min, clear min
                    minFee: p.minFee && val && Number(val) <= Number(p.minFee) ? "" : p.minFee,
                  }));
                }}
                className={`w-full appearance-none bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 pr-6 text-xs transition cursor-pointer focus:outline-none focus:border-orange-500 ${
                  !filters.maxFee ? "text-slate-400" : "text-slate-700 font-medium"
                }`}
              >
                <option value="">Max fee</option>
                <option value="30000">30k</option>
                <option value="50000">50k</option>
                <option value="75000">75k</option>
                <option value="100000">1 Lakh</option>
                <option value="150000">1.5 Lakh</option>
                <option value="200000">2 Lakh</option>
                <option value="300000">3 Lakh</option>
                <option value="500000">5 Lakh</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            Entry Test
          </span>
          <div className="grid grid-cols-2 gap-y-2 gap-x-2">
            {[
              "No Test Required",
              "ECAT",
              "MDCAT",
              "ETEA",
              "NTS/NAT",
              "LAT",
              "University's Own",
              "SAT Accepted",
            ].map((test) => (
              <label key={test} className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.entryTests?.includes(test) || false}
                  onChange={() => toggleFilterArray("entryTests", test)}
                  className="w-3.5 h-3.5 rounded border-gray-300 text-orange-500 focus:ring-orange-400 accent-[#f97316] cursor-pointer shrink-0"
                />
                <span className="truncate">{test}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            Hostel
          </span>
          <div className="space-y-2">
            {["Any", "Boys Hostel", "Girls Hostel"].map((h) => {
              const isChecked =
                h === "Any"
                  ? filters.hostel === "any" || !filters.hostel
                  : filters.hostel === h;
              return (
                <label key={h} className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="radio"
                    name="hostel"
                    value={h}
                    checked={isChecked}
                    onChange={() =>
                      setFilters((p) => ({
                        ...p,
                        hostel: h === "Any" ? "any" : h,
                      }))
                    }
                    className="w-4 h-4 text-orange-500 accent-[#f97316] focus:ring-orange-400 cursor-pointer"
                  />
                  <span>{h}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2.5">
            Scholarship
          </span>
          <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={!!filters.scholarshipAvailable}
              onChange={(e) =>
                setFilters((p) => ({
                  ...p,
                  scholarshipAvailable: e.target.checked,
                }))
              }
              className="w-3.5 h-3.5 rounded border-gray-300 text-orange-500 focus:ring-orange-400 accent-[#f97316] cursor-pointer"
            />
            <span>Scholarship Available</span>
          </label>
        </div>
      </div>
    </div>
  );
}

const MobileFilters = AdvancedFilters;

const INITIAL_FILTERS = {
  provinces: [],
  cities: [],
  level: "",
  universityType: [],
  campusType: [],
  admissionStatus: "any",
  genderPolicy: "any",
  shifts: [],
  minMarks: 40,
  minFee: "",
  maxFee: "",
  entryTests: [],
  hostel: "any",
  scholarshipAvailable: false,
};

function readJsonSearchParam(searchParams, key, fallback) {
  const value = searchParams.get(key);
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state || {};
  const queryParams = new URLSearchParams(location.search);
  // Ref to the campus grid section so the search bar can scroll the user to
  // the (re)filtered cards instead of navigating away.
  const campusSectionRef = useRef(null);

  const [filters, setFilters] = useState(() => {
    const saved = readJsonSearchParam(queryParams, "filters", {});
    const restored = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    const result = { ...INITIAL_FILTERS, ...restored };
    ["provinces", "cities", "universityType", "campusType", "shifts", "entryTests"]
      .forEach((key) => {
        if (!Array.isArray(result[key])) result[key] = INITIAL_FILTERS[key];
      });
    return result;
  });
  // filterOptions is loaded once by CampusGrid and lifted here so both the
  // desktop sidebar and the mobile overlay receive the same live data.
  const [filterOptions, setFilterOptions] = useState({ provinces: [] });

  // Seeded from the landing page when a program was picked in its search bar.
  const [selectedPrograms, setSelectedPrograms] = useState(() => {
    const saved = readJsonSearchParam(queryParams, "programs", null);
    return Array.isArray(saved)
      ? saved
      : Array.isArray(locationState.programSelections) ? locationState.programSelections : [];
  });
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [searchValues, setSearchValues] = useState(() => {
    const saved = readJsonSearchParam(queryParams, "search", null);
    return saved && typeof saved === "object"
      ? {
          program: typeof saved.program === "string" ? saved.program : "",
          city: typeof saved.city === "string" ? saved.city : "",
          university: typeof saved.university === "string" ? saved.university : "",
        }
      : {
          program: locationState.program || "",
          city: locationState.city || "",
          university: locationState.university || "",
        };
  });
  const [viewMode, setViewMode] = useState(() =>
    queryParams.get("viewMode") === "list" ? "list" : "grid"
  );
  const [sortBy, setSortBy] = useState(() => queryParams.get("sortBy") || "");
  const [selectMode, setSelectMode] = useState(() =>
    queryParams.has("selectMode") ? queryParams.get("selectMode") === "true" : Boolean(locationState.openCompare)
  );
  const [selectedIds, setSelectedIds] = useState(() => {
    const saved = readJsonSearchParam(queryParams, "selectedIds", null);
    const ids = Array.isArray(saved) ? saved : locationState.preselectedIds;
    return Array.isArray(ids) ? ids.slice(0, 3) : [];
  });

  // Keep the current search state in the URL so returning from another page
  // restores the same filters, search, and campus-grid preferences.
  useEffect(() => {
    const params = new URLSearchParams();
    if (JSON.stringify(filters) !== JSON.stringify(INITIAL_FILTERS)) {
      params.set("filters", JSON.stringify(filters));
    }
    if (selectedPrograms.length) params.set("programs", JSON.stringify(selectedPrograms));
    if (searchValues.program || searchValues.city || searchValues.university) {
      params.set("search", JSON.stringify(searchValues));
    }
    if (sortBy) params.set("sortBy", sortBy);
    if (viewMode !== "grid") params.set("viewMode", viewMode);
    if (selectMode) params.set("selectMode", "true");
    if (selectedIds.length) params.set("selectedIds", JSON.stringify(selectedIds));

    const search = params.toString();
    navigate(
      { pathname: location.pathname, search: search ? `?${search}` : "", hash: location.hash },
      { replace: true, state: null },
    );
  }, [
    filters,
    selectedPrograms,
    searchValues,
    sortBy,
    viewMode,
    selectMode,
    selectedIds,
    navigate,
    location.pathname,
    location.hash,
  ]);

  const handleProgramToggle = (selection) =>
    setSelectedPrograms((prev) =>
      prev.some((item) => programSelectionKey(item) === programSelectionKey(selection))
        ? prev.filter((item) => programSelectionKey(item) !== programSelectionKey(selection))
        : [...prev, selection],
    );

  const handleProgramRemove = (selection) =>
    setSelectedPrograms((prev) =>
      prev.filter((item) => programSelectionKey(item) !== programSelectionKey(selection)),
    );

  // Called when a program is picked in the hero search bar: apply the exact
  // same structured filter the "Degree & Program" toolbar uses (adds the
  // selection to selectedPrograms) and scroll to the cards on THIS page —
  // no navigation to a separate results page.
  const handleProgramSelected = (selection) => {
    setSelectedPrograms((prev) =>
      prev.some((item) => programSelectionKey(item) === programSelectionKey(selection))
        ? prev
        : [...prev, selection],
    );
    window.setTimeout(() => {
      campusSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const handleResetAll = () => {
    setFilters(INITIAL_FILTERS);
    setSelectedPrograms([]);
    setSearchValues({ program: "", city: "", university: "" });
  };

  return (
    <div className="bg-gray-50 min-h-screen">

      <section className="relative min-h-[420px] sm:min-h-[520px] md:min-h-[600px] flex items-center justify-center">
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          className="absolute w-full h-full object-cover"
        >
          <source src={heroVideo} type="video/mp4" />
        </video>
        {/* stronger overlay so text is always legible */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/50 to-black/70" />
        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 py-10">
          <div className="text-center text-white mb-8 sm:mb-12">
            {/* eyebrow */}
            <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase bg-white/15 backdrop-blur-sm border border-white/20 text-white/90 px-4 py-1.5 rounded-full mb-5">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-400 inline-block" />
              Explore campuses across Pakistan
            </span>
            <h1 className="text-white/80 text-3xl sm:text-4xl md:text-5xl font-bold mb-4 leading-tight drop-shadow-lg">
              Discover your{" "}
              <span className="text-orange-400">perfect campus.</span>
            </h1>
            <p className="text-white/80 text-sm sm:text-base max-w-xl mx-auto leading-relaxed drop-shadow">
              Filter by program, city, or university and compare side by side.
            </p>
          </div>
          <SearchBar
            onShowAdvancedFilters={() => setShowAdvancedFilters(true)}
            searchValues={searchValues}
            onSearchChange={setSearchValues}
            onProgramSelected={handleProgramSelected}
          />
        </div>
      </section>

      <section
        ref={campusSectionRef}
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 scroll-mt-20"
      >

        <div className="lg:hidden mb-4">
          <button
            onClick={() => setMobileFiltersOpen(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border bg-white text-gray-600 border-gray-200 hover:border-orange-300 hover:text-orange-500 transition-all"
          >
            <Filter className="w-4 h-4" />
            Filters
          </button>
        </div>

        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="absolute inset-0 bg-black/40"
              onClick={() => setMobileFiltersOpen(false)}
            />
            <div className="absolute right-0 top-0 bottom-0 w-80 max-w-full bg-white overflow-y-auto shadow-2xl">
              <div className="flex items-center justify-between p-4 border-b border-gray-100 sticky top-0 bg-white z-10">
                <h3 className="text-lg font-bold text-gray-800">Filters</h3>
                <button
                  onClick={() => setMobileFiltersOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-gray-100 transition"
                >
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>
              <div className="p-4">
                <MobileFilters
                  filters={filters}
                  setFilters={setFilters}
                  onResetAll={handleResetAll}
                  filterOptions={filterOptions}
                />
              </div>
            </div>
          </div>
        )}

        <CampusGrid
          filters={filters}
          setFilters={setFilters}
          selectedPrograms={selectedPrograms}
          onProgramToggle={handleProgramToggle}
          onProgramRemove={handleProgramRemove}
          searchProgram={searchValues.program}
          searchCity={searchValues.city}
          searchUniversity={searchValues.university}
          onResetAll={handleResetAll}
          showFilters={showAdvancedFilters}
          onFilterOptionsLoad={setFilterOptions}
          viewMode={viewMode}
          setViewMode={setViewMode}
          sortBy={sortBy}
          setSortBy={setSortBy}
          selectMode={selectMode}
          setSelectMode={setSelectMode}
          selectedIds={selectedIds}
          setSelectedIds={setSelectedIds}
        />
      </section>
      {/* <PublicHostelsSection /> */}
    </div>
  );
}

function CampusCardSkeleton() {
  return (
    <div className="bg-white border border-gray-100 rounded-xl overflow-hidden animate-pulse flex flex-col h-full">
      <div className="h-48 bg-gray-200 flex-shrink-0" />
      <div className="p-4 flex flex-col flex-1 gap-2">
        <div className="h-4 bg-gray-200 rounded w-3/4" />
        <div className="h-3 bg-gray-100 rounded w-1/2" />
        <div className="h-3 bg-gray-100 rounded w-2/5 mt-1" />
        <div className="mt-auto h-8 bg-gray-100 rounded-lg" />
      </div>
    </div>
  );
}

function CampusGrid({
  filters,
  setFilters,
  showFilters,
  selectedPrograms,
  onProgramToggle,
  onProgramRemove,
  searchProgram,
  searchCity,
  searchUniversity,
  onResetAll,
  onFilterOptionsLoad,
  viewMode,
  setViewMode,
  sortBy,
  setSortBy,
  selectMode,
  setSelectMode,
  selectedIds,
  setSelectedIds,
}) {
  const navigate = useNavigate();
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef(null);
  const MAX_SELECT = 3;

  // ── Initial campus card limit ("View All" reveals the rest) ────────────
  // 15–21 cards in the normal view; "View All Campuses" below the grid
  // expands to show every remaining campus.
  const INITIAL_CAMPUS_LIMIT = 18;
  const [visibleCount, setVisibleCount] = useState(INITIAL_CAMPUS_LIMIT);

  const [liveCampuses, setLiveCampuses] = useState([]);
  const [apiLoading, setApiLoading] = useState(true);
  const [apiError, setApiError] = useState(false);
  const [filterOptions, setFilterOptions] = useState({ provinces: [] });

  // Load province/city filter options once from the DB on mount
  useEffect(() => {
    getCampusFilterOptions()
      .then((data) => {
        setFilterOptions(data);
        onFilterOptionsLoad?.(data);
      })
      .catch(() => {}); // non-critical — sidebar degrades gracefully with empty list
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchCampuses = useCallback(() => {
    setApiLoading(true);
    setApiError(false);
    const qs = new URLSearchParams();
    if (searchCity)       qs.set("city",       searchCity);
    if (searchUniversity) qs.set("university",  searchUniversity);
    if (searchProgram)    qs.set("program",     searchProgram);

    fetch(`${API}/api/campuses?${qs.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error("Campus list request failed");
        return r.json();
      })
      .then((data) => {
        setLiveCampuses(Array.isArray(data) ? data.map(normalizeLiveCampus) : []);
      })
      .catch(() => {
        setLiveCampuses([]);
        setApiError(true);
      })
      .finally(() => setApiLoading(false));
  }, [searchCity, searchUniversity, searchProgram]);

  useEffect(() => {
    fetchCampuses();
  }, [fetchCampuses]);

  const campuses = liveCampuses;

  useEffect(() => {
    const close = (e) => {
      if (sortRef.current && !sortRef.current.contains(e.target))
        setSortOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  // All comparisons run against the normalised campus objects produced by
  // normalizeLiveCampus().  Program-level checks use `c.programObjects`
  // (array of {name, level, degree_type, fee_numeric}) rather than the plain
  // `c.programs` string array so level, degree type and fees are reliable.
  const filtered = useMemo(() => {
    return campuses.filter((c) => {
      if (!c) return false;

      // ── Hero search re-filters (server already pre-filtered, but we verify
      //    client-side to handle any edge cases with partial matches) ──────────

      if (searchCity && c.city?.toLowerCase() !== searchCity.toLowerCase())
        return false;

      if (
        searchUniversity &&
        !c.universityName.toLowerCase().includes(searchUniversity.toLowerCase()) &&
        !c.campusName.toLowerCase().includes(searchUniversity.toLowerCase())
      )
        return false;

      // Hero program search: match against plain program names
      if (
        searchProgram &&
        !(c.programs || []).some((p) =>
          p.toLowerCase().includes(searchProgram.toLowerCase())
        )
      )
        return false;

      if (filters.provinces && filters.provinces.length > 0) {
        // c.province is already canonical (see canonicalProvince)
        if (!filters.provinces.includes(c.province)) return false;
      }

      if (filters.cities && filters.cities.length > 0) {
        if (!filters.cities.includes(c.city)) return false;
      }

      // Uses programObjects so we match against the DB level / degree_type,
      // not a fragile substring on the program name string.
      if (filters.level) {
        const hasLevel = (c.programObjects || []).some((p) =>
          programMatchesLevel(p, filters.level)
        );
        if (!hasLevel) return false;
      }

      if (filters.universityType && filters.universityType.length > 0) {
        const t = (c.universityType || "").trim();
        // universityType is normalized to "Public"/"Private" in normalizeLiveCampus
        if (!filters.universityType.includes(t)) return false;
      }

      if (filters.campusType && filters.campusType.length > 0) {
        if (!filters.campusType.includes(c.campusCategory)) return false;
      }

      if (filters.admissionStatus && filters.admissionStatus !== "any") {
        if (c.admissionStatus !== filters.admissionStatus) return false;
      }

      if (filters.genderPolicy && filters.genderPolicy !== "any") {
        if (c.genderType !== filters.genderPolicy) return false;
      }

      if (filters.shifts && filters.shifts.length > 0) {
        if (!c.shifts || !c.shifts.some((s) => filters.shifts.includes(s)))
          return false;
      }

      // Marks, fee and entry test are checked per PROGRAM:
      //   - a program is selected → only the matched programs count
      //   - no program selected   → any program of the campus counts
      // A campus matches when at least one program passes ALL active checks.
      // Unknown data (no marks / fee / test stored) never counts as a match
      // for an active filter, so the results always reflect real data.
      const marks     = Number(filters.minMarks) || 40;
      const hasMarks  = marks > 40;               // 40 = slider at its start = off
      const minFee    = Number(filters.minFee) || 0;
      const maxFee    = Number(filters.maxFee) || 0;
      const hasFee    = minFee > 0 || maxFee > 0;
      const tests     = filters.entryTests || [];
      const hasTests  = tests.length > 0;
      const hasProgramFilter = selectedPrograms.length > 0;

      const candidatePrograms = hasProgramFilter
        ? (c.programObjects || []).filter((prog) =>
            selectedPrograms.some((sel) => programMatchesToolbarLabel(prog, sel))
          )
        : c.programObjects || [];

      if (hasProgramFilter && candidatePrograms.length === 0) return false;

      if (hasMarks || hasFee || hasTests) {
        const anyProgramPasses = candidatePrograms.some((prog) => {
          if (hasMarks) {
            // null means data not stored — do not exclude the program, skip the check
            if (prog.min_marks !== null && prog.min_marks > marks) return false;
          }
          if (hasFee) {
            const fee = prog.fee_numeric || 0;
            if (fee === 0) return false; // no fee data — cannot match a range
            if (minFee > 0 && fee < minFee) return false;
            if (maxFee > 0 && fee > maxFee) return false;
          }
          if (hasTests) {
            const progTests = prog.entry_tests || [];
            // "No Test Required" is an explicit confirmation — unknown data (empty array)
            // must NOT satisfy it. For all other test types, unknown data is skipped.
            const hasNoTestFilter = tests.includes("No Test Required");
            if (hasNoTestFilter) {
              // Campus must explicitly confirm no test is needed
              if (!progTests.includes("No Test Required")) return false;
            } else {
              // empty array means data not stored — skip the check
              if (progTests.length > 0 && !progTests.some((t) => tests.includes(t))) return false;
            }
          }
          return true;
        });
        if (!anyProgramPasses) return false;
      }

      if (filters.hostel && filters.hostel !== "any") {
        if (!c.hostelAvailable) return false;
        // "Boys Hostel" / "Girls Hostel": require a listed hostel of that gender
        const wanted = filters.hostel.startsWith("Girls") ? "Girls" : "Boys";
        if (!(c.hostelGenders || []).includes(wanted)) return false;
      }

      if (filters.scholarshipAvailable) {
        if (!c.scholarshipAvailable) return false;
      }

      return true;
    });
  }, [campuses, filters, selectedPrograms, searchCity, searchUniversity, searchProgram]);

  const displayed = useMemo(() => {
    const list = [...filtered];
    if (sortBy === "alpha")
      list.sort((a, b) => a.campusName.localeCompare(b.campusName));
    // Campuses without fee data always go last, whichever direction is picked
    if (sortBy === "fee-low")
      list.sort((a, b) => (a.fee_min || Infinity) - (b.fee_min || Infinity));
    if (sortBy === "fee-high")
      list.sort((a, b) => (b.fee_min || -Infinity) - (a.fee_min || -Infinity));
    return list;
  }, [filtered, sortBy]);

  // Whenever the filters change, collapse the grid back to the initial
  // limited view so the user re-browses the top results first.
  // (Render-time state adjustment — the recommended alternative to an
  // effect that calls setState, per React docs.)
  const filterSignature = JSON.stringify({
    filters,
    programs: selectedPrograms.map(programSelectionKey),
    searchCity,
    searchUniversity,
    searchProgram,
    sortBy,
  });
  const [lastFilterSignature, setLastFilterSignature] = useState(filterSignature);
  if (lastFilterSignature !== filterSignature) {
    setLastFilterSignature(filterSignature);
    setVisibleCount(INITIAL_CAMPUS_LIMIT);
  }

  const visibleCampuses = useMemo(
    () => displayed.slice(0, visibleCount),
    [displayed, visibleCount],
  );

  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.id === sortBy)?.label || "Sort";

  const handleToggleSelectMode = () => {
    if (selectMode) {
      setSelectMode(false);
      setSelectedIds([]);
    } else {
      setSelectMode(true);
      setSelectedIds([]);
    }
  };

  const handleCardSelect = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_SELECT) return prev;
      return [...prev, id];
    });
  };

  const handleCompare = () => {
    navigate("/compare-campuses", {
      state: {
        selectedIds,
        filters,
        selectedPrograms,
        searchValues: {
          program:    searchProgram,
          city:       searchCity,
          university: searchUniversity,
        },
      },
    });
  };

  return (
    <div className="relative">
      {/* ---- Toolbar row - FULL WIDTH ---- */}
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <ProgramPicker selected={selectedPrograms} onToggle={onProgramToggle} />
        <div className="flex-1 min-w-[8px]" />
        <p className="text-sm text-gray-500 whitespace-nowrap">
          {apiLoading ? (
            <span className="text-gray-400">Loading campuses…</span>
          ) : apiError ? (
            <span className="text-red-600">Campus list unavailable</span>
          ) : (
            <>
              Showing{" "}
              <span className="font-semibold text-gray-700">
                {displayed.length > visibleCount
                  ? `${Math.min(visibleCount, displayed.length)} of ${displayed.length}`
                  : displayed.length}
              </span>{" "}
              {displayed.length === 1 ? "campus" : "campuses"}
            </>
          )}
        </p>
        <div className="flex items-center gap-2">

          <button
            type="button"
            onClick={handleToggleSelectMode}
            className={
              "flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border transition-all " +
              (selectMode
                ? "bg-orange-500 text-white border-orange-500 shadow-sm"
                : "bg-white text-gray-600 border-gray-200 hover:border-orange-300 hover:text-orange-500")
            }
          >
            <SquareCheck size={15} />
            {selectMode ? "Cancel" : "Select Campuses"}
          </button>

          <div className="relative" ref={sortRef}>
            <button
              type="button"
              onClick={() => setSortOpen((o) => !o)}
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              className={
                "flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg border transition-all " +
                (sortBy
                  ? "bg-white text-orange-500 border-orange-200 shadow-sm"
                  : "bg-white text-gray-600 border-gray-200 hover:border-gray-300")
              }
            >
              <ArrowUpDown size={16} />
              {activeSortLabel}
              <ChevronDown
                size={14}
                className={"transition-transform " + (sortOpen ? "rotate-180" : "")}
              />
            </button>
            {sortOpen && (
              <div
                role="listbox"
                className="absolute right-0 mt-2 w-52 bg-white border border-gray-100 rounded-xl shadow-lg py-1 z-20"
              >
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={sortBy === opt.id}
                    onClick={() => {
                      setSortBy(opt.id);
                      setSortOpen(false);
                    }}
                    className={
                      "w-full text-left px-4 py-2.5 text-sm transition " +
                      (sortBy === opt.id
                        ? "bg-orange-50 text-orange-600 font-medium"
                        : "text-gray-700 hover:bg-gray-50")
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center bg-gray-100 p-1 rounded-lg">
            <button
              onClick={() => setViewMode("grid")}
              title="Grid View"
              className={
                "p-2 rounded transition-all " +
                (viewMode === "grid"
                  ? "bg-white text-orange-500 shadow-sm"
                  : "text-gray-500 hover:text-gray-700")
              }
            >
              <LayoutGrid size={20} />
            </button>
            <button
              onClick={() => setViewMode("list")}
              title="List View"
              className={
                "p-2 rounded transition-all " +
                (viewMode === "list"
                  ? "bg-white text-orange-500 shadow-sm"
                  : "text-gray-500 hover:text-gray-700")
              }
            >
              <List size={20} />
            </button>
          </div>
        </div>
      </div>

      {selectedPrograms.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {selectedPrograms.map((p) => (
            <ProgramChip
              key={programSelectionKey(p)}
              label={p.label || p}
              onRemove={() => onProgramRemove(p)}
            />
          ))}
        </div>
      )}

      {selectMode && (
        <div className="flex items-center gap-2 mb-5 px-4 py-3 bg-orange-50 border border-orange-200 rounded-xl text-sm text-orange-700 font-medium">
          <Info size={16} className="flex-shrink-0" />
          Select 2&ndash;3 campuses to compare &nbsp;&middot;&nbsp;
          <span className="font-semibold">
            {selectedIds.length} / {MAX_SELECT} selected
          </span>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-8 items-start">

        {showFilters && (
          <aside className="hidden lg:block w-[300px] shrink-0 sticky top-24">
            <AdvancedFilters
              filters={filters}
              setFilters={setFilters}
              onResetAll={onResetAll}
              matchCount={filtered.length}
              filterOptions={filterOptions}
            />
          </aside>
        )}

        <main className="flex-1 min-w-0">
          {apiLoading ? (
            <div
              className={
                viewMode === "grid"
                  ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6"
                  : "space-y-4"
              }
            >
              {Array.from({ length: 6 }).map((_, i) => (
                <CampusCardSkeleton key={i} />
              ))}
            </div>
          ) : apiError ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <h3 className="text-lg font-semibold text-gray-700 mb-1">Could not load registered campuses.</h3>
              <p className="text-sm text-gray-400 mb-5">Check your connection and try again.</p>
              <button
                type="button"
                onClick={fetchCampuses}
                className="px-5 py-2 text-sm font-semibold text-white bg-orange-500 rounded-lg hover:bg-orange-600 transition-all"
              >
                Retry
              </button>
            </div>
          ) : displayed.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <h3 className="text-lg font-semibold text-gray-700 mb-1">
                No campuses match your filters.
              </h3>
              <button
                onClick={onResetAll}
                className="px-5 py-2 text-sm font-semibold text-white bg-orange-500 rounded-lg hover:bg-orange-600 transition-all cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div
              className={
                viewMode === "grid"
                  ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6"
                  : "space-y-4"
              }
            >
              {visibleCampuses.map((campus) => {
                const isSelected = selectedIds.includes(campus.id);
                const isDisabled =
                  selectMode && !isSelected && selectedIds.length >= MAX_SELECT;
                return (
                  <CampusCard
                    key={campus.id}
                    campus={campus}
                    selectMode={selectMode}
                    isSelected={isSelected}
                    isDisabled={isDisabled}
                    onSelect={handleCardSelect}
                  />
                );
              })}
            </div>
          )}

          {/* ---- "View All" below the limited campus cards ---- */}
          {!apiLoading && !apiError && displayed.length > visibleCount ? (
            <div className="flex flex-col items-center gap-2 mt-8">
              <button
                type="button"
                onClick={() => setVisibleCount(displayed.length)}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-orange-500 rounded-xl hover:bg-orange-600 active:scale-95 transition-all shadow-md"
              >
                View All Campuses
                <span className="ml-1.5 font-normal opacity-90">
                  ({displayed.length - visibleCount} more)
                </span>
              </button>
              <p className="text-xs text-gray-400">
                Showing {visibleCount} of {displayed.length} campuses
              </p>
            </div>
          ) : !apiLoading && visibleCount > INITIAL_CAMPUS_LIMIT && displayed.length > INITIAL_CAMPUS_LIMIT ? (
            <div className="flex justify-center mt-8">
              <button
                type="button"
                onClick={() => {
                  setVisibleCount(INITIAL_CAMPUS_LIMIT);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="px-6 py-2.5 text-sm font-medium text-orange-600 border border-orange-300 rounded-xl hover:bg-orange-50 transition-all"
              >
                Show Less
              </button>
            </div>
          ) : null}
        </main>
      </div>

      {selectMode && selectedIds.length >= 2 && (
        <div className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-gray-200 shadow-2xl">
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-orange-500 text-white text-sm font-bold">
                {selectedIds.length}
              </span>
              <p className="text-sm font-medium text-gray-700">
                {selectedIds.length} campuses selected
                <span className="ml-2 text-gray-400 text-xs font-normal">
                  (max {MAX_SELECT})
                </span>
              </p>
            </div>
            <button
              onClick={handleCompare}
              className="flex items-center gap-2 px-6 py-2.5 bg-orange-500 text-white text-sm font-semibold rounded-xl hover:bg-orange-600 active:scale-95 transition-all shadow-md"
            >
              Compare
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CampusCard({ campus, selectMode, isSelected, isDisabled, onSelect }) {
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  const [imgError, setImgError] = useState(false);
  const FALLBACK =
    "https://images.unsplash.com/photo-1562774053-701939374585?w=800&auto=format&fit=crop";

  const handleCardClick = () => {
    if (selectMode) {
      if (!isDisabled) onSelect(campus.id);
    } else {
      navigate(`/campus-detail?id=${campus.id}`);
    }
  };

  const handleSave = (e) => {
    e.stopPropagation();
    setSaved((v) => !v);
  };

  return (
    <div
      onClick={handleCardClick}
      className={[
        "bg-white border rounded-xl overflow-hidden transition-all duration-200 group flex flex-col h-full",
        selectMode ? "cursor-pointer" : "cursor-pointer hover:-translate-y-0.5",
        isSelected
          ? "border-orange-500 ring-2 ring-orange-400 shadow-lg"
          : "border-gray-100 hover:border-gray-200",
        isDisabled ? "opacity-40 pointer-events-none" : "",
      ].join(" ")}
    >

      <div className="relative h-48 overflow-hidden flex-shrink-0">
        <img
          src={imgError ? FALLBACK : campus.coverImage}
          alt={campus.campusName}
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover transition-transform duration-300 ${
            !selectMode ? "group-hover:scale-105" : ""
          }`}
        />

        {selectMode && isSelected && (
          <div className="absolute inset-0 bg-orange-500 bg-opacity-20 flex items-center justify-center">
            <div className="w-10 h-10 rounded-full bg-orange-500 flex items-center justify-center shadow-lg">
              <Check size={20} strokeWidth={3} color="white" />
            </div>
          </div>
        )}

        <div className="absolute top-2.5 left-2.5 flex flex-col gap-1">
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              ADMISSION_STYLE[campus.admissionStatus] ||
              "bg-gray-100 text-gray-600"
            }`}
          >
            {ADMISSION_STATUS_LABEL[campus.admissionStatus] || campus.admissionStatus}
          </span>
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              UNI_TYPE_STYLE[campus.universityType] ||
              "bg-gray-100 text-gray-600"
            }`}
          >
            {campus.universityType}
          </span>
        </div>

        <button
          onClick={handleSave}
          className="absolute top-2.5 right-2.5 w-8 h-8 flex items-center justify-center rounded-full bg-white/80 backdrop-blur-sm hover:bg-white transition-all shadow-sm"
          title={saved ? "Unsave" : "Save campus"}
        >
          <Heart
            size={16}
            fill={saved ? "#f97316" : "none"}
            stroke={saved ? "#f97316" : "#6b7280"}
          />
        </button>
      </div>

      <div className="p-4 flex flex-col flex-1">
        <h3
          className="font-bold text-[15px] text-gray-900 leading-tight mb-0.5 line-clamp-2"
          title={campus.campusName}
        >
          {campus.campusName}
        </h3>
        <button
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/universities/${campus.universityId}`);
          }}
          className="text-xs text-orange-500 hover:text-orange-600 hover:underline font-medium mb-3 block text-left truncate w-full"
          title={campus.universityName}
        >
          {campus.universityName}
        </button>

        <div className="space-y-1.5 mb-4">

          <div className="flex items-center gap-1.5 text-xs text-gray-500">
            <MapPin size={13} className="flex-shrink-0 text-gray-400" />
            <span className="truncate">
              {campus.city}
              {campus.area ? ` \u00b7 ${campus.area}` : ""}
            </span>
          </div>
        </div>

        {/* CTA - normal mode only */}
        {!selectMode && (
          <div className="mt-auto pt-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/campus-detail?id=${campus.id}`);
              }}
              className="w-full py-2 text-sm font-medium border border-orange-500 text-orange-500 rounded-lg hover:bg-orange-500 hover:text-white transition-all duration-150 active:scale-95"
            >
              View Details
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default HomePage;
