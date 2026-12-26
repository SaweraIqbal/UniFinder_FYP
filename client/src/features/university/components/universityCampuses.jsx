import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Home, MapPin, WifiOff } from "lucide-react";
import { API } from "../../../shared/api/client";

const CAMPUS_DEFAULT_IMAGE =
  "https://images.unsplash.com/photo-1562774053-701939374585?w=900&auto=format&fit=crop&q=80";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getAdmissionStatus(campus) {

  const override = campus?.admission_status_override;
  if (override === "open")    return { type: "open" };
  if (override === "closed")  return { type: "closed" };
  if (override === "unknown") return { type: "unknown" };

  if (campus?.admission_open && campus?.admission_close) {
    const open  = startOfDay(campus.admission_open);
    const close = startOfDay(campus.admission_close);

    if (!Number.isNaN(open.getTime()) && !Number.isNaN(close.getTime())) {
      const today = startOfDay(new Date());

      if (today > close) return { type: "closed" };

      if (today >= open) {
        const daysRemaining = Math.floor((close - today) / MS_PER_DAY);
        if (daysRemaining <= 14) return { type: "urgent", days: daysRemaining };
        return { type: "open" };
      }

      return { type: "upcoming" };
    }
  }

  const staticStatus = campus?.admissionStatus;
  if (staticStatus === "open")   return { type: "open" };
  if (staticStatus === "closed") return { type: "closed" };

  return { type: "unknown" };
}

function AdmissionBadge({ campus }) {
  const status = getAdmissionStatus(campus);

  if (status.type === "open") {
    return (
      <span className="inline-flex items-center gap-1 bg-green-500 text-white text-[11px] font-medium rounded-full px-2.5 py-0.5">
        <span className="w-1.5 h-1.5 rounded-full bg-white/80 inline-block" />
        Admissions Open
      </span>
    );
  }

  if (status.type === "urgent") {
    const label = status.days === 0 ? "Closes Today" :
                  status.days === 1 ? "1 Day Left"   : `${status.days} Days Left`;
    return (
      <span className="inline-flex items-center gap-1 bg-amber-500 text-white text-[11px] font-semibold rounded-full px-2.5 py-0.5">
        <span className="w-1.5 h-1.5 rounded-full bg-white/80 inline-block" />
        {label}
      </span>
    );
  }

  if (status.type === "upcoming") {
    return (
      <span className="inline-flex items-center gap-1 bg-blue-500 text-white text-[11px] font-medium rounded-full px-2.5 py-0.5">
        <span className="w-1.5 h-1.5 rounded-full bg-white/80 inline-block" />
        Opening Soon
      </span>
    );
  }

  if (status.type === "closed") {
    return (
      <span className="inline-flex items-center gap-1 bg-gray-400 text-white text-[11px] font-medium rounded-full px-2.5 py-0.5">
        Admissions Closed
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-400 text-[11px] font-medium rounded-full px-2.5 py-0.5">
      Status Not Set
    </span>
  );
}

function CampusCard({ campus, onViewDetails }) {
  const img = campus.cover_image || CAMPUS_DEFAULT_IMAGE;
  const location = [campus.city, campus.province].filter(Boolean).join(", ");

  return (
    <article className="bg-white rounded-xl overflow-hidden border border-gray-100 hover:border-orange-200 hover:shadow-lg hover:-translate-y-1 transition-all duration-200 flex flex-col group">
      <div className="relative h-44 overflow-hidden">
        <img
          src={img}
          alt={campus.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
          onError={(e) => {
            e.currentTarget.src = CAMPUS_DEFAULT_IMAGE;
          }}
        />
        <span className="absolute top-2.5 left-2.5 bg-slate-900/80 text-white text-xs font-medium px-2.5 py-1 rounded-full backdrop-blur-sm">
          {campus.is_main ? "Main Campus" : (campus.campus_type || "City Campus")}
        </span>
      </div>

      <div className="p-4 flex flex-col flex-1">
        <h3
          className="font-semibold text-gray-800 text-[15px] mb-1.5 leading-snug line-clamp-2"
          title={campus.name}
        >
          {campus.name}
        </h3>

        {location && (
          <div className="flex items-center gap-1.5 text-gray-500 text-xs mb-2 min-w-0">
            <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-orange-400" aria-hidden="true" />
            <span className="truncate">{location}</span>
          </div>
        )}

        <div className="flex items-center gap-1.5 flex-wrap mb-4">
          {campus.students && (
            <span className="text-gray-500 text-xs">
              {campus.students} Students
            </span>
          )}
          <AdmissionBadge campus={campus} />
        </div>

        <button
          onClick={() => onViewDetails(campus.id)}
          className="mt-auto w-full py-2 border border-orange-500 text-orange-500 text-sm font-medium rounded-xl hover:bg-orange-500 hover:text-white transition-all duration-150 active:scale-95"
        >
          View Campus Details
        </button>
      </div>
    </article>
  );
}

export default function UniversityCampuses({ universityId }) {
  const navigate = useNavigate();

  const [campuses,  setCampuses]  = useState([]);
  const [fetched,   setFetched]   = useState(false);
  const [apiError,  setApiError]  = useState(false);

  useEffect(() => {
    if (!universityId) return;
    setCampuses([]);
    setFetched(false);
    setApiError(false);

    // Bug 8 fix: use an active flag so a stale response from a previous
    // universityId can never overwrite data fetched for the current one
    let active = true;

    fetch(`${API}/api/campuses/university/${encodeURIComponent(universityId)}`)
      .then((r) => {
        if (!r.ok) throw new Error("non-ok");
        return r.json();
      })
      .then((data) => {
        if (!active) return;
        setCampuses(Array.isArray(data) ? data : []);
        setFetched(true);
      })
      .catch(() => {
        if (!active) return;
        setApiError(true);
        setFetched(true);
      });

    return () => { active = false; };
  }, [universityId]);

  const normalizeLive = (c) => {
    const type = (c.campus_type || "").toLowerCase();
    const isMain =
      c.is_main === 1 || c.is_main === true ||
      type === "main" || type === "main campus";

    let coverImg = c.cover_image || c.university_banner || null;
    if (coverImg && !/^https?:\/\//i.test(coverImg)) {
      coverImg = `${API}${coverImg}`;
    }

    return {
      ...c,
      name:        c.name || c.campusName || "Campus",
      cover_image: coverImg,
      is_main:     isMain,
      campus_type: isMain ? "Main Campus" : (c.campus_type || "City Campus"),
    };
  };

  const displayCampuses = campuses.map(normalizeLive);

  if (!fetched) return null;

  if (apiError) {
    return (
      <section className="py-12 bg-gray-50" aria-label="Explore campuses">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="text-2xl font-bold text-gray-800 mb-4">Explore Our Campuses</h2>
          <div className="bg-white border border-dashed border-red-200 rounded-2xl py-14 flex flex-col items-center justify-center text-center gap-2">
            <WifiOff size={40} strokeWidth={1.5} color="#ef4444" aria-hidden="true" />
            <p className="text-red-500 text-sm font-semibold mt-1">Service Unavailable</p>
            <p className="text-slate-400 text-xs">Unable to load campus data. Please try again later.</p>
          </div>
        </div>
      </section>
    );
  }

  if (fetched && displayCampuses.length === 0) {
    return (
      <section className="py-12 bg-gray-50" aria-label="Explore campuses">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="text-2xl font-bold text-gray-800 mb-4">Explore Our Campuses</h2>
          <div className="bg-white border border-dashed border-slate-200 rounded-2xl py-14 flex flex-col items-center justify-center text-center gap-2">
            <Home size={40} strokeWidth={1.5} color="#f97316" aria-hidden="true" />
            <p className="text-slate-500 text-sm mt-1">No campus information available yet.</p>
          </div>
        </div>
      </section>
    );
  }


  const handleViewDetails = (campusId) => {
    navigate(`/campus-detail?id=${campusId}`);
  };

  return (
    <section
      className="py-12 bg-gray-50"
      aria-label="Explore campuses"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="mb-6">
          <h2 className="text-xl font-semibold text-gray-800">
            Explore Our Campuses
          </h2>
          <p className="text-sm text-gray-500 mt-1">{displayCampuses.length} campus{displayCampuses.length !== 1 ? "es" : ""} available</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayCampuses.map((campus) => (
            <CampusCard
              key={campus.id}
              campus={campus}
              onViewDetails={handleViewDetails}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
