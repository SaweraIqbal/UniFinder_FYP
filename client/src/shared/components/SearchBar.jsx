import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, MapPin, X } from "lucide-react";
import { listUniversities, searchDistinctPrograms } from "../../features/university/api/university";
import { PAKISTAN_CITIES, FEATURED_CITIES } from "../data/pakistan_cities";

/* ─────────────────────────────────────────────────────────────────────────────
   SHARED MICRO-COMPONENTS
───────────────────────────────────────────────────────────────────────────── */

const ChevronIcon = ({ isOpen }) => (
  <ChevronDown
    className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
      isOpen ? "rotate-180 text-orange-500" : "text-gray-400"
    }`}
  />
);

const CheckIcon = () => (
  <Check className="w-4 h-4 text-orange-500 shrink-0" strokeWidth={2.5} />
);

/** Tiny circular clear button that appears when a field has a value. */
function ClearButton({ onClick }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()} // keep focus on input
      onClick={onClick}
      className="ml-1 w-5 h-5 rounded-full bg-gray-100 hover:bg-orange-100
                 flex items-center justify-center transition-colors shrink-0 group"
    >
      <X className="w-3 h-3 text-gray-400 group-hover:text-orange-500 transition-colors" />
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   SHARED DROPDOWN SHELL
   Every panel (program / city / university) uses this exact same container so
   they all look identical.
───────────────────────────────────────────────────────────────────────────── */

/**
 * Custom-scrollbar CSS injected once.  Keeps the thumb 4 px wide, rounded,
 * and never overlapping the rounded corners of the container.
 */
const SCROLLBAR_CSS = `
  .sb-thin::-webkit-scrollbar { width: 4px; }
  .sb-thin::-webkit-scrollbar-track { background: transparent; }
  .sb-thin::-webkit-scrollbar-thumb {
    background: #CBD5E1;
    border-radius: 9999px;
  }
  .sb-thin::-webkit-scrollbar-thumb:hover { background: #94A3B8; }
  .sb-thin { scrollbar-width: thin; scrollbar-color: #CBD5E1 transparent; }
`;

function DropdownShell({ children, style }) {
  return (
    <>
      <style>{SCROLLBAR_CSS}</style>
      {/* 8-px invisible bridge so the mouse can travel from pill to panel */}
      <div className="absolute top-full left-0 right-0 h-2 z-40" />
      <div
        style={style}
        className="absolute top-[calc(100%+10px)] left-0 z-50
                   bg-white rounded-2xl border border-gray-100
                   shadow-[0_8px_30px_rgba(0,0,0,0.12)]
                   overflow-hidden"
      >
        {children}
      </div>
    </>
  );
}

/** Section header used inside every dropdown. */
function SectionHeader({ children }) {
  return (
    <div className="px-4 pt-3 pb-1 text-[10px] font-semibold tracking-widest
                    uppercase text-gray-400 select-none">
      {children}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   GENERIC OPTION LIST  (city + university share this)
───────────────────────────────────────────────────────────────────────────── */

function OptionList({ options, selected, onSelect, icon: Icon }) {
  if (options.length === 0) {
    return (
      <p className="px-4 py-4 text-sm text-gray-400 text-center">No results</p>
    );
  }
  return (
    <ul className="py-1 sb-thin overflow-y-auto max-h-60 pr-1">
      {options.map((opt, i) => {
        const isActive = selected === opt;
        return (
          <li
            key={i}
            onMouseDown={(e) => { e.preventDefault(); onSelect(opt); }}
            className={`mx-2 mb-0.5 flex items-center gap-2.5 px-3 py-2.5 rounded-xl
                        cursor-pointer text-sm transition-colors select-none
                        ${isActive
                          ? "bg-orange-50 text-orange-600 font-medium"
                          : "text-gray-700 hover:bg-gray-50"}`}
          >
            {Icon && (
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${
                  isActive ? "text-orange-400" : "text-gray-300"
                }`}
              />
            )}
            <span className="flex-1 truncate">{opt}</span>
            {isActive && <CheckIcon />}
          </li>
        );
      })}
    </ul>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   PROGRAM AUTOCOMPLETE
───────────────────────────────────────────────────────────────────────────── */

/** Graduation-cap SVG (not in lucide-react bundle used here). */
function GradCapIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
         className={className}>
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
      <path d="M6 12v5c3.33 1.67 8.67 1.67 12 0v-5" />
    </svg>
  );
}

function ProgramAutocomplete({
  id, value, options, loading, error,
  isOpen, onChange, onOpen, onSelect, mobile = false,
}) {
  const [activeIndex, setActiveIndex] = useState(-1);
  const listId = `${id}-list`;

  const highlightedIndex =
    activeIndex >= 0 && activeIndex < options.length
      ? activeIndex
      : options.length ? 0 : -1;

  const handleKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!options.length) return;
      const dir = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((cur) => {
        const base = cur >= 0 && cur < options.length ? cur : 0;
        return (base + dir + options.length) % options.length;
      });
    } else if (e.key === "Enter" && isOpen && highlightedIndex >= 0 && options[highlightedIndex]) {
      e.preventDefault();
      onSelect(options[highlightedIndex]);
    } else if (e.key === "Escape" && isOpen) {
      e.preventDefault();
      onOpen(false);
    }
  };

  /* shared option renderer */
  const renderOptions = () => {
    if (loading) {
      return (
        <div className="flex items-center gap-2 px-4 py-4 text-sm text-gray-400">
          <span className="w-4 h-4 border-2 border-orange-300 border-t-orange-500
                           rounded-full animate-spin shrink-0" />
          Searching programs…
        </div>
      );
    }
    if (error) {
      return <p className="px-4 py-4 text-sm text-red-500">{error}</p>;
    }
    if (!options.length) {
      return (
        <p className="px-4 py-4 text-sm text-gray-400 text-center">
          Type to search programs
        </p>
      );
    }
    return (
      <ul id={listId} role="listbox"
          className="py-1 sb-thin overflow-y-auto max-h-64 pr-1">
        {options.map((opt, idx) => {
          const isHL = idx === highlightedIndex;
          return (
            <li
              id={`${id}-option-${idx}`}
              key={`${opt.label}-${opt.level}`}
              role="option"
              aria-selected={isHL}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseDown={(e) => { e.preventDefault(); onSelect(opt); }}
              className={`mx-2 mb-0.5 flex items-center gap-3 px-3 py-2.5
                          rounded-xl cursor-pointer transition-colors select-none
                          ${isHL ? "bg-orange-50" : "hover:bg-gray-50"}`}
            >
              {/* grad cap icon */}
              <GradCapIcon
                className={`w-4 h-4 shrink-0 ${
                  isHL ? "text-orange-400" : "text-gray-300"
                }`}
              />
              {/* label */}
              <span className={`flex-1 text-sm font-medium leading-tight ${
                isHL ? "text-orange-600" : "text-gray-800"
              }`}>
                {opt.label}
              </span>
              {/* meta badge */}
              {(opt.level || opt.campus_count) && (
                <span className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap
                                  ${isHL
                                    ? "bg-orange-100 text-orange-600"
                                    : "bg-gray-100 text-gray-500"}`}>
                  {opt.level}
                  {opt.campus_count ? ` · ${opt.campus_count}` : ""}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    );
  };

  /* ── mobile: inline panel ── */
  if (mobile) {
    return (
      <div className="relative w-full">
        <input
          id={id} type="text" role="combobox"
          aria-autocomplete="list" aria-expanded={isOpen}
          aria-controls={listId}
          aria-activedescendant={
            isOpen && highlightedIndex >= 0
              ? `${id}-option-${highlightedIndex}` : undefined
          }
          autoComplete="off" value={value}
          onChange={(e) => { setActiveIndex(0); onChange(e.target.value); }}
          onFocus={() => { setActiveIndex(0); onOpen(true); }}
          onKeyDown={handleKeyDown}
          placeholder="e.g. Computer Science…"
          className="w-full text-sm text-gray-900 placeholder:text-gray-400
                     bg-transparent outline-none"
        />
        {isOpen && (
          <div className="border-t border-gray-100 mt-1">
            {renderOptions()}
          </div>
        )}
      </div>
    );
  }

  /* ── desktop: floating panel ── */
  return (
    <div className="relative w-full">
      <input
        id={id} type="text" role="combobox"
        aria-autocomplete="list" aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={
          isOpen && highlightedIndex >= 0
            ? `${id}-option-${highlightedIndex}` : undefined
        }
        autoComplete="off" value={value}
        onChange={(e) => { setActiveIndex(0); onChange(e.target.value); }}
        onFocus={() => { setActiveIndex(0); onOpen(true); }}
        onKeyDown={handleKeyDown}
        placeholder="e.g. Computer Science…"
        className="w-full text-sm text-gray-900 placeholder:text-gray-400
                   bg-transparent outline-none"
      />
      {isOpen && (
        <DropdownShell style={{ width: "360px" }}>
          <SectionHeader>Programs</SectionHeader>
          {renderOptions()}
          {/* footer hint */}
          <div className="px-4 py-2 mt-0.5 border-t border-gray-50
                          text-[11px] text-gray-400">
            Use ↑ ↓ to navigate, Enter to select
          </div>
        </DropdownShell>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   DESKTOP CITY FIELD
───────────────────────────────────────────────────────────────────────────── */

function CityField({ value, onChange, setActiveDropdown, isOpen, onOpen }) {
  const inputRef = useRef(null);
  const q = value.trim().toLowerCase();
  const filtered = q
    ? PAKISTAN_CITIES.filter((c) => c.toLowerCase().includes(q))
    : FEATURED_CITIES;

  const handleSelect = (city) => {
    onChange(city);
    setActiveDropdown(null);
    inputRef.current?.blur();
  };

  return (
    <div className="relative h-full flex flex-col justify-center px-5 py-2.5">
      <span className={`text-[10px] font-bold uppercase tracking-wider mb-0.5
                        transition-colors ${isOpen ? "text-orange-500" : "text-gray-400"}`}>
        City
      </span>
      <div className="flex items-center gap-1.5 w-full">
        <MapPin className={`w-3.5 h-3.5 shrink-0 transition-colors ${
          isOpen ? "text-orange-400" : "text-gray-300"
        }`} />
        <input
          ref={inputRef} type="text" value={value}
          onChange={(e) => { onChange(e.target.value); onOpen(); }}
          onFocus={onOpen}
          placeholder="Select or type…"
          className="flex-1 min-w-0 text-sm text-gray-900 placeholder:text-gray-400
                     bg-transparent outline-none"
        />
        {value
          ? <ClearButton onClick={(e) => {
              e.stopPropagation(); onChange(""); setActiveDropdown(null);
            }} />
          : <ChevronIcon isOpen={isOpen} />
        }
      </div>

      {isOpen && filtered.length > 0 && (
        <DropdownShell style={{ width: "300px" }}>
          <SectionHeader>{q ? "Cities" : "Popular Cities"}</SectionHeader>
          <OptionList options={filtered} selected={value}
                      onSelect={handleSelect} icon={MapPin} />
        </DropdownShell>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   MOBILE CITY FIELD
───────────────────────────────────────────────────────────────────────────── */

function MobileCityField({ value, onChange, setActiveDropdown, isOpen, onOpen, hasBorder }) {
  const inputRef = useRef(null);
  const q = value.trim().toLowerCase();
  const filtered = q
    ? PAKISTAN_CITIES.filter((c) => c.toLowerCase().includes(q))
    : FEATURED_CITIES;

  const handleSelect = (city) => {
    onChange(city);
    setActiveDropdown(null);
    inputRef.current?.blur();
  };

  return (
    <div className={hasBorder ? "border-b border-gray-100" : ""}>
      <div className="px-4 py-3.5 flex items-center gap-3">
        <MapPin className={`w-4 h-4 shrink-0 ${isOpen ? "text-orange-400" : "text-gray-300"}`} />
        <div className="flex-1 min-w-0">
          <span className={`block text-[10px] font-bold uppercase tracking-wider mb-0.5
                            transition-colors ${isOpen ? "text-orange-500" : "text-gray-400"}`}>
            City
          </span>
          <input
            ref={inputRef} type="text" value={value}
            onChange={(e) => { onChange(e.target.value); onOpen(); }}
            onFocus={onOpen}
            placeholder="Select or type city…"
            className="w-full text-sm text-gray-900 placeholder:text-gray-400
                       bg-transparent outline-none"
          />
        </div>
        {value && (
          <ClearButton onClick={() => { onChange(""); setActiveDropdown(null); }} />
        )}
      </div>
      {isOpen && filtered.length > 0 && (
        <div className="border-t border-gray-100">
          <SectionHeader>{q ? "Cities" : "Popular Cities"}</SectionHeader>
          <OptionList options={filtered} selected={value}
                      onSelect={handleSelect} icon={MapPin} />
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   UNIVERSITY ICON
───────────────────────────────────────────────────────────────────────────── */

function UniIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
         className={className}>
      <rect x="2" y="7" width="20" height="14" rx="1" />
      <path d="M16 21V7a4 4 0 0 0-8 0v14" />
      <path d="M12 2v5" />
      <path d="M6 11h1m4 0h1m4 0h1" />
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   DESKTOP UNIVERSITY FIELD
───────────────────────────────────────────────────────────────────────────── */

function UniversityField({
  value, options, onChange, isOpen, onOpen, setActiveDropdown,
}) {
  const inputRef = useRef(null);
  const q = value.trim().toLowerCase();
  const filtered = q
    ? options.filter((u) => u.toLowerCase().includes(q))
    : options;

  const handleSelect = (uni) => {
    onChange(uni);
    setActiveDropdown(null);
    inputRef.current?.blur();
  };

  return (
    <div className="relative h-full flex flex-col justify-center px-5 py-2.5">
      <span className={`text-[10px] font-bold uppercase tracking-wider mb-0.5
                        transition-colors ${isOpen ? "text-orange-500" : "text-gray-400"}`}>
        University
      </span>
      <div className="flex items-center gap-1.5 w-full">
        <UniIcon className={`w-3.5 h-3.5 shrink-0 transition-colors ${
          isOpen ? "text-orange-400" : "text-gray-300"
        }`} />
        <input
          ref={inputRef} type="text" value={value}
          onChange={(e) => { onChange(e.target.value); onOpen(); }}
          onFocus={onOpen}
          placeholder="Type to search…"
          className="flex-1 min-w-0 text-sm text-gray-900 placeholder:text-gray-400
                     bg-transparent outline-none"
        />
        {value
          ? <ClearButton onClick={(e) => {
              e.stopPropagation(); onChange(""); setActiveDropdown(null);
            }} />
          : <ChevronIcon isOpen={isOpen} />
        }
      </div>

      {isOpen && (
        <DropdownShell style={{ width: "380px" }}>
          {filtered.length === 0
            ? <p className="px-4 py-4 text-sm text-gray-400 text-center">No universities found</p>
            : <>
                <SectionHeader>{q ? "Universities" : "All Universities"}</SectionHeader>
                <OptionList options={filtered} selected={value}
                            onSelect={handleSelect} icon={UniIcon} />
              </>
          }
        </DropdownShell>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   MOBILE UNIVERSITY FIELD
───────────────────────────────────────────────────────────────────────────── */

function MobileUniversityField({
  value, options, onChange, isOpen, onOpen, setActiveDropdown, hasBorder,
}) {
  const inputRef = useRef(null);
  const q = value.trim().toLowerCase();
  const filtered = q
    ? options.filter((u) => u.toLowerCase().includes(q))
    : options;

  const handleSelect = (uni) => {
    onChange(uni);
    setActiveDropdown(null);
    inputRef.current?.blur();
  };

  return (
    <div className={hasBorder ? "border-b border-gray-100" : ""}>
      <div className="px-4 py-3.5 flex items-center gap-3">
        <UniIcon className={`w-4 h-4 shrink-0 ${isOpen ? "text-orange-400" : "text-gray-300"}`} />
        <div className="flex-1 min-w-0">
          <span className={`block text-[10px] font-bold uppercase tracking-wider mb-0.5
                            transition-colors ${isOpen ? "text-orange-500" : "text-gray-400"}`}>
            University
          </span>
          <input
            ref={inputRef} type="text" value={value}
            onChange={(e) => { onChange(e.target.value); onOpen(); }}
            onFocus={onOpen}
            placeholder="Type to search…"
            className="w-full text-sm text-gray-900 placeholder:text-gray-400
                       bg-transparent outline-none"
          />
        </div>
        {value && (
          <ClearButton onClick={() => { onChange(""); setActiveDropdown(null); }} />
        )}
      </div>
      {isOpen && filtered.length > 0 && (
        <div className="border-t border-gray-100">
          <SectionHeader>{q ? "Universities" : "All Universities"}</SectionHeader>
          <OptionList options={filtered} selected={value}
                      onSelect={handleSelect} icon={UniIcon} />
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   PROGRAM FIELD ROW  (declared at module level to satisfy lint rule
   react-hooks/static-components — components must not be created inside render)
───────────────────────────────────────────────────────────────────────────── */

function ProgramFieldRow({
  fieldId, dropdownKey, activeDropdown,
  programDisplay, programs, programLoading, programError,
  onProgramChange, onProgramFocus, onProgramSelect,
  onClearProgram,
}) {
  return (
    <>
      <span className={`text-[10px] font-bold uppercase tracking-wider mb-0.5
                        transition-colors select-none
                        ${activeDropdown === dropdownKey ? "text-orange-500" : "text-gray-400"}`}>
        Program
      </span>
      <div className="flex items-center gap-1.5 w-full">
        <GradCapIcon className={`w-3.5 h-3.5 shrink-0 transition-colors ${
          activeDropdown === dropdownKey ? "text-orange-400" : "text-gray-300"
        }`} />
        <ProgramAutocomplete
          id={fieldId}
          value={programDisplay}
          options={programs}
          loading={programLoading}
          error={programError}
          isOpen={activeDropdown === dropdownKey}
          onChange={onProgramChange}
          onOpen={onProgramFocus}
          onSelect={onProgramSelect}
          mobile={dropdownKey === "program-mobile"}
        />
        {programDisplay
          ? <ClearButton onClick={onClearProgram} />
          : <ChevronIcon isOpen={activeDropdown === dropdownKey} />
        }
      </div>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   MAIN SEARCH BAR
───────────────────────────────────────────────────────────────────────────── */

function SearchBar({
  searchValues,
  onSearchChange,
  resultsPath = "/homepage",
  onProgramSelected,
}) {
  const navigate = useNavigate();
  const { program, city, university } = searchValues;

  const [selectedProgramLabel, setSelectedProgramLabel] = useState("");
  const [activeDropdown, setActiveDropdown] = useState(null);
  const wrapperRef = useRef(null);
  const [universities, setUniversities] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [programLoading, setProgramLoading] = useState(false);
  const [programError, setProgramError] = useState("");
  const programDebounceRef = useRef(null);
  const programRequestRef = useRef(0);

  /* load university names once */
  useEffect(() => {
    (async () => {
      try {
        const data = await listUniversities();
        if (Array.isArray(data))
          setUniversities([...new Set(data.map((u) => u.name).filter(Boolean))]);
      } catch {
        // non-critical
      }
    })();
  }, []);

  const fetchPrograms = useCallback((q) => {
    if (programDebounceRef.current) clearTimeout(programDebounceRef.current);
    const rid = ++programRequestRef.current;
    setProgramError("");
    setPrograms([]);
    programDebounceRef.current = setTimeout(async () => {
      setProgramLoading(true);
      try {
        const results = await searchDistinctPrograms({ q: q.trim(), limit: 10 });
        if (rid === programRequestRef.current) setPrograms(results);
      } catch (err) {
        if (rid === programRequestRef.current && err.name !== "AbortError") {
          setPrograms([]);
          setProgramError(err.message || "Could not load suggestions.");
        }
      } finally {
        if (rid === programRequestRef.current) setProgramLoading(false);
      }
    }, 200);
  }, []);

  /* cleanup debounce on unmount */
  useEffect(() => () => {
    if (programDebounceRef.current) clearTimeout(programDebounceRef.current);
    programRequestRef.current += 1;
  }, []);

  /* close all dropdowns on outside click */
  useEffect(() => {
    const h = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target))
        setActiveDropdown(null);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  /* ── handlers ── */

  const handleSearch = () =>
    navigate(resultsPath, { state: { program, city, university } });

  const toProgramSelection = (opt) => ({
    label: opt.label,
    level: opt.level || "",
    category: (opt.level || "").toLowerCase(),
  });

  const handleProgramSelect = (option) => {
    const selection = toProgramSelection(option);
    if (onProgramSelected) {
      setSelectedProgramLabel(option.label);
      onSearchChange((prev) => ({ ...prev, program: "" }));
      onProgramSelected(selection);
      setActiveDropdown(null);
      return;
    }
    // const params = new URLSearchParams({ program: option.label });
    // params.set("level", option.level || "");
    // navigate(`/search?${params.toString()}`);
    navigate("/homepage", {
      state: { program: "", city, university, programSelections: [selection] },
    });
  };

  const handleProgramFocus = (name) => (open) => {
    setActiveDropdown(open ? name : null);
    if (open) fetchPrograms(program);
  };

  const handleProgramChange = (name) => (val) => {
    setSelectedProgramLabel("");
    onSearchChange((prev) => ({ ...prev, program: val }));
    fetchPrograms(val);
    setActiveDropdown(name);
  };

  const clearProgram = () => {
    setSelectedProgramLabel("");
    onSearchChange((prev) => ({ ...prev, program: "" }));
    setActiveDropdown(null);
  };

  const programDisplay = selectedProgramLabel || program;

  /* active segment makes the whole pill ring slightly orange */
  const anyActive = activeDropdown !== null;

  /* ───────────────────────────────────────────────────────────────────────
     RENDER
  ─────────────────────────────────────────────────────────────────────── */
  return (
    <div ref={wrapperRef} className="w-full max-w-4xl mx-auto">

      {/* ════════════════════ DESKTOP PILL (md+) ════════════════════════ */}
      <div
        className={`hidden md:flex items-stretch bg-white rounded-full border p-1
                    transition-all duration-200
                    ${anyActive
                      ? "shadow-[0_4px_24px_rgba(249,115,22,0.18)] border-orange-200"
                      : "shadow-xl shadow-black/10 border-gray-100"
                    }`}
      >

        {/* ── PROGRAM ── */}
        <div
          onClick={() => setActiveDropdown("program")}
          className={`relative flex-1 min-w-0 flex flex-col
                      rounded-l-full cursor-text
                      transition-colors duration-150
                      ${activeDropdown === "program"
                        ? "bg-orange-50/70"
                        : "hover:bg-gray-50"}`}
        >
          {/* inner wrapper — identical px/py to CityField & UniversityField */}
          <div className="flex-1 flex flex-col justify-center px-5 py-2.5">
            <label htmlFor="program-input" className="cursor-text">
              <ProgramFieldRow
                fieldId="program-input"
                dropdownKey="program"
                activeDropdown={activeDropdown}
                programDisplay={programDisplay}
                programs={programs}
                programLoading={programLoading}
                programError={programError}
                onProgramChange={handleProgramChange("program")}
                onProgramFocus={handleProgramFocus("program")}
                onProgramSelect={handleProgramSelect}
                onClearProgram={clearProgram}
              />
            </label>
          </div>
        </div>

        {/* divider */}
        <div className={`w-px my-2 shrink-0 transition-colors duration-150 ${
          activeDropdown === "program" || activeDropdown === "city"
            ? "bg-transparent" : "bg-gray-200"
        }`} />

        {/* ── CITY ── */}
        <div

className={`relative flex-1 min-w-0 flex flex-col cursor-text
                      transition-colors duration-150
                      ${activeDropdown === "city"
                        ? "bg-orange-50/70"
                        : "hover:bg-gray-50"}`}
        >
          <CityField
            value={city}
            onChange={(v) => onSearchChange((p) => ({ ...p, city: v }))}
            isOpen={activeDropdown === "city"}
            onOpen={() => setActiveDropdown("city")}
            setActiveDropdown={setActiveDropdown}
          />
        </div>

        {/* divider */}
        <div className={`w-px my-2 shrink-0 transition-colors duration-150 ${
          activeDropdown === "city" || activeDropdown === "university"
            ? "bg-transparent" : "bg-gray-200"
        }`} />
        {/* ── UNIVERSITY ── */}
        <div
          className={`relative flex-1 min-w-0 flex flex-col cursor-text
                      transition-colors duration-150
                      ${activeDropdown === "university"
                        ? "bg-orange-50/70"
                        : "hover:bg-gray-50"}`}
        >
          <UniversityField
            value={university}
            options={universities}
            onChange={(v) => onSearchChange((p) => ({ ...p, university: v }))}
            isOpen={activeDropdown === "university"}
            onOpen={() => setActiveDropdown("university")}
            setActiveDropdown={setActiveDropdown}
          />
        </div>

        {/* ── CTA ── */}
        <button
          onClick={handleSearch}
          className="ml-1 shrink-0 flex items-center gap-2
                     bg-orange-500 hover:bg-orange-600 active:scale-[0.97]
                     text-white text-sm font-bold
                     py-3 px-7 rounded-full whitespace-nowrap
                     transition-all duration-150
                     shadow-md shadow-orange-500/30
                     hover:shadow-lg hover:shadow-orange-500/40"
        >
          Explore Now
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* ════════════════════ MOBILE CARD (< md) ════════════════════════ */}
      <div className="flex flex-col md:hidden bg-white rounded-2xl
                      shadow-xl shadow-black/10 border border-gray-100 overflow-hidden">

        {/* Program row */}
        <div
          className={`border-b border-gray-100 px-4 py-3.5
                      transition-colors duration-150
                      ${activeDropdown === "program-mobile" ? "bg-orange-50/50" : ""}`}
        >
          <label htmlFor="program-input-mobile">
            <ProgramFieldRow
              fieldId="program-input-mobile"
              dropdownKey="program-mobile"
              activeDropdown={activeDropdown}
              programDisplay={programDisplay}
              programs={programs}
              programLoading={programLoading}
              programError={programError}
              onProgramChange={handleProgramChange("program-mobile")}
              onProgramFocus={handleProgramFocus("program-mobile")}
              onProgramSelect={handleProgramSelect}
              onClearProgram={clearProgram}
            />
          </label>
        </div>

        {/* City row */}
        <MobileCityField
          value={city}
          onChange={(v) => onSearchChange((p) => ({ ...p, city: v }))}
          isOpen={activeDropdown === "city"}
          onOpen={() => setActiveDropdown("city")}
          setActiveDropdown={setActiveDropdown}
          hasBorder
        />

        {/* University row */}
        <MobileUniversityField
          value={university}
          options={universities}
          onChange={(v) => onSearchChange((p) => ({ ...p, university: v }))}
          isOpen={activeDropdown === "university"}
          onOpen={() => setActiveDropdown("university")}
          setActiveDropdown={setActiveDropdown}
          hasBorder={false}
        />

        {/* CTA */}
        <div className="px-4 pt-3 pb-4">
          <button
            onClick={handleSearch}
            className="w-full flex items-center justify-center gap-2
                       bg-orange-500 hover:bg-orange-600 active:scale-[0.98]
                       text-white text-sm font-bold
                       py-3.5 rounded-xl
                       transition-all duration-150
                       shadow-md shadow-orange-400/30"
          >
            Explore Now
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

    </div>
  );
}

export default SearchBar;
