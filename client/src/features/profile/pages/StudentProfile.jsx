/**
 * StudentProfile.jsx  — /profile
 *
 * Fixed 4-section layout for ALL target levels (ADP / BS / MS / MPhil / PhD):
 *   1. Personal Information
 *   2. Academic Records
 *   3. Entry Test Scores
 *   4. Admission Preferences
 *
 * Completion % is recomputed entirely on the client whenever:
 *   - the target level changes
 *   - any section reports a successful save
 * This avoids a round-trip to the server and makes level-switching instant.
 *
 * The backend /completeness endpoint is still called once on mount so the
 * persisted % stays in sync with the DB.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import "react-toastify/dist/ReactToastify.css";

import {
  fetchProfile,
  fetchCompleteness,
  saveProfile,
  fetchAcademicRecords,
  fetchTestScores,
  fetchPreferences,
} from "../api/studentProfile.js";
import {
  computeCompletionClient,
  LEVELS,
} from "../config/profileRequirements.js";
import { fileUrl } from "../../../shared/api/client.js";
import { useAuth } from "../../auth/AuthContext.jsx";

import ProfileSummaryCard      from "../components/ProfileSummaryCard.jsx";
import UnsavedWarning          from "../components/UnsavedWarning.jsx";
import PersonalInfoSection     from "../components/sections/PersonalInfoSection.jsx";
import AcademicRecordsSection  from "../components/sections/AcademicRecordsSection.jsx";
import EntryTestSection        from "../components/sections/EntryTestSection.jsx";
import AdmissionPreferencesSection from "../components/sections/AdmissionPreferencesSection.jsx";

// ── Sections — fixed 4, same for every level ──────────────────────────────────
const SECTIONS = [
  { id: "personal",    label: "Personal Information" },
  { id: "academic",    label: "Academic Records" },
  { id: "tests",       label: "Entry Test Scores" },
  { id: "preferences", label: "Admission Preferences" },
];

export default function StudentProfile() {
  const { updateUser } = useAuth();

  // ── Core data ──────────────────────────────────────────────────────────────
  const [profile,      setProfile]      = useState(null);
  const [academicRecs, setAcademicRecs] = useState([]);
  const [testScores,   setTestScores]   = useState([]);
  const [preferences,  setPreferences]  = useState(null);
  const [completeness, setCompleteness] = useState(null); // { percentage, sections, ... }

  const [loading,       setLoading]       = useState(true);
  const [activeSection, setActiveSection] = useState("personal");
  const [anyEditOpen,   setAnyEditOpen]   = useState(false);

  // Track the currently displayed level separately so switching is instant
  // (doesn't wait for a profile save round-trip)
  const [activeLevel, setActiveLevel] = useState("BS");

  // ── Initial load ───────────────────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    Promise.all([
      fetchProfile(),
      fetchAcademicRecords(),
      fetchTestScores(),
      fetchPreferences(),
      fetchCompleteness(), // syncs DB persistence on mount
    ]).then(([profRes, acadRes, testRes, prefRes, _compRes]) => {
      if (!alive) return;
      const prof = profRes.ok ? profRes.data : null;
      const acad = acadRes.ok ? acadRes.data : [];
      const test = testRes.ok ? testRes.data : [];
      const pref = prefRes.ok ? prefRes.data : null;

      setProfile(prof);
      setAcademicRecs(acad);
      setTestScores(test);
      setPreferences(pref);

      const level = prof?.target_level || "BS";
      setActiveLevel(level);
      setCompleteness(computeCompletionClient(prof, acad, test, pref, level));
    }).catch((err) => {
      console.error("[StudentProfile] initial load failed:", err);
    }).finally(() => {
      if (alive) setLoading(false);
    });
    return () => { alive = false; };
  }, []);

  // ── Recompute completeness whenever active level changes ──────────────────
  // This is instant — no network call.
  useEffect(() => {
    if (!profile && academicRecs.length === 0) return; // not loaded yet
    setCompleteness(computeCompletionClient(profile, academicRecs, testScores, preferences, activeLevel));
  }, [activeLevel]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Intersection observer: highlight active nav section ───────────────────
  useEffect(() => {
    if (loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length) setActiveSection(visible[0].target.id);
      },
      { rootMargin: "-20% 0px -70% 0px", threshold: 0 }
    );
    SECTIONS.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [loading]);

  // ── After any section save: refresh all data + recompute ──────────────────
  const handleSectionSaved = useCallback(async () => {
    setAnyEditOpen(false);
    const [profRes, acadRes, testRes, prefRes] = await Promise.all([
      fetchProfile(),
      fetchAcademicRecords(),
      fetchTestScores(),
      fetchPreferences(),
    ]);
    const prof = profRes.ok  ? profRes.data  : profile;
    const acad = acadRes.ok  ? acadRes.data  : academicRecs;
    const test = testRes.ok  ? testRes.data  : testScores;
    const pref = prefRes.ok  ? prefRes.data  : preferences;

    setProfile(prof);
    setAcademicRecs(acad);
    setTestScores(test);
    setPreferences(pref);
    setCompleteness(computeCompletionClient(prof, acad, test, pref, activeLevel));

    // Also ping backend to persist the % to DB (fire-and-forget)
    fetchCompleteness().catch(() => {});
  }, [profile, academicRecs, testScores, preferences, activeLevel]);

  // ── Target level change ───────────────────────────────────────────────────
  const handleLevelChange = useCallback(async (newLevel) => {
    // 1. Update the displayed level immediately (instant UI feedback)
    setActiveLevel(newLevel);
    // 2. Update profile locally so the summary card reflects the new level
    setProfile((p) => p ? { ...p, target_level: newLevel } : p);
    // 3. Recompute completion for the new level (uses latest fetched data)
    setCompleteness(
      computeCompletionClient(
        { ...(profile || {}), target_level: newLevel },
        academicRecs,
        testScores,
        preferences,
        newLevel
      )
    );
    // 4. Persist to DB in background — don't await, don't block UI
    saveProfile({ target_level: newLevel }).then(() => {
      fetchCompleteness().catch(() => {});
    }).catch(() => {});
  }, [profile, academicRecs, testScores, preferences]);

  // ── Avatar saved ──────────────────────────────────────────────────────────
  const handleAvatarSaved = useCallback(async (url) => {
    const profRes = await fetchProfile();
    if (profRes.ok && profRes.data) {
      setProfile(profRes.data);
      updateUser({ avatar: fileUrl(url) });
      setCompleteness(
        computeCompletionClient(profRes.data, academicRecs, testScores, preferences, activeLevel)
      );
    }
  }, [updateUser, academicRecs, testScores, preferences, activeLevel]);

  const handleEditChange = useCallback((isOpen) => {
    setAnyEditOpen(isOpen);
  }, []);

  // ── Loading state ─────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-500">Loading your profile…</p>
        </div>
      </div>
    );
  }

  const pct = completeness?.percentage ?? 0;
  const isProfileComplete = pct >= 100;

  return (
    <div className="min-h-screen bg-gray-50">
      <UnsavedWarning when={anyEditOpen} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Summary Card */}
        <div className="mb-6">
          <ProfileSummaryCard
            profile={profile}
            completeness={completeness}
            activeLevel={activeLevel}
            onLevelChange={handleLevelChange}
            onAvatarSaved={handleAvatarSaved}
          />
        </div>

        {/* Mobile section tabs */}
        <div className="lg:hidden mb-4 overflow-x-auto -mx-4 px-4">
          <div className="flex gap-2 w-max pb-1">
            {SECTIONS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors
                  ${activeSection === id
                    ? "bg-orange-500 text-white border-orange-500"
                    : "bg-white text-slate-600 border-slate-200"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Desktop layout: sticky left nav + main column */}
        <div className="flex gap-6 items-start">

          {/* Sticky left nav — desktop only */}
          <aside className="hidden lg:block w-52 xl:w-60 flex-shrink-0 sticky top-24 self-start">
            <nav className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Sections</p>
              </div>
              <ul className="py-1">
                {SECTIONS.map(({ id, label }) => {
                  const sectionPts = completeness?.sections?.[id];
                  const maxPts = { personal: 25, academic: 40, tests: 25, preferences: 10 }[id];
                  const done = sectionPts != null && maxPts != null && sectionPts >= maxPts;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })}
                        className={`w-full flex items-center gap-2.5 text-left px-4 py-2.5 text-sm transition-colors
                          ${activeSection === id
                            ? "text-orange-600 bg-orange-50 font-semibold border-r-2 border-orange-500"
                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-800"}`}
                      >
                        {/* Completion dot */}
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 border
                          ${done
                            ? "bg-green-500 border-green-500"
                            : activeSection === id
                              ? "bg-orange-400 border-orange-400"
                              : "bg-slate-200 border-slate-300"}`}
                        />
                        <span className="flex-1 leading-tight">{label}</span>
                        {done && (
                          <svg className="w-3.5 h-3.5 text-green-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Apply button — enabled only at 100% */}
              <div className="px-3 pb-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={!isProfileComplete}
                  title={isProfileComplete ? "Apply to University" : `Complete your profile to apply (${pct}% done)`}
                  className={`w-full px-3 py-2 rounded-xl text-xs font-semibold transition-colors
                    ${isProfileComplete
                      ? "bg-orange-500 text-white hover:bg-orange-600 cursor-pointer"
                      : "bg-slate-100 text-slate-400 cursor-not-allowed"}`}
                >
                  {isProfileComplete ? "Apply to University →" : `${pct}% — Profile Incomplete`}
                </button>
              </div>
            </nav>
          </aside>

          {/* Main content */}
          <main className="flex-1 min-w-0 space-y-5">
            <PersonalInfoSection
              profile={profile}
              onProfileSaved={handleSectionSaved}
              onEditChange={handleEditChange}
            />

            <AcademicRecordsSection
              targetLevel={activeLevel}
              onSaved={handleSectionSaved}
              onEditChange={handleEditChange}
            />

            <EntryTestSection
              targetLevel={activeLevel}
              onSaved={handleSectionSaved}
              onEditChange={handleEditChange}
            />

            <AdmissionPreferencesSection
              onSaved={handleSectionSaved}
              onEditChange={handleEditChange}
            />

            {/* Mobile Apply button */}
            <div className="lg:hidden">
              <button
                type="button"
                disabled={!isProfileComplete}
                className={`w-full py-3 rounded-2xl text-sm font-semibold transition-colors
                  ${isProfileComplete
                    ? "bg-orange-500 text-white hover:bg-orange-600"
                    : "bg-slate-100 text-slate-400 cursor-not-allowed"}`}
              >
                {isProfileComplete ? "Apply to University →" : `Complete profile to apply (${pct}%)`}
              </button>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
