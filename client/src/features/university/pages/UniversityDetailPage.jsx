import { useEffect, useState } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { WifiOff, ArrowLeft } from "lucide-react";
import HeroSection        from "../../../shared/components/heroSection";
import UniversityStats    from "../components/universityStats";
import UniversityInfo     from "../components/universityInfo";
import UniversityCampuses from "../components/universityCampuses";
import ContactAdmissions  from "../components/ContactAdmissions";
import { getUniversityById } from "../api/university";

export default function UniversityDetailPage() {
  const { id: routeId } = useParams();
  const [params]  = useSearchParams();
  const navigate  = useNavigate();
  const id = routeId || params.get("id");

  const [university, setUniversity] = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState(null);

  useEffect(() => {
    if (!id) {
      setError("No university ID provided.");
      setLoading(false);
      return;
    }

    setUniversity(null);
    setLoading(true);
    setError(null);

    let cancelled = false;
    getUniversityById(id)
      .then((data) => {
        if (cancelled) return;
        if (data) {
          setUniversity(data);
        } else {
          setError("University not found.");
        }
      })
      .catch(() => {
        if (!cancelled) setError("service_unavailable");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-gray-400">Loading university...</p>
        </div>
      </div>
    );
  }

  if (error === "service_unavailable") {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6 gap-4">
        <div className="w-20 h-20 rounded-2xl bg-red-50 flex items-center justify-center">
          <WifiOff size={36} strokeWidth={1.5} color="#ef4444" />
        </div>
        <h2 className="text-lg font-semibold text-gray-700">Service Unavailable</h2>
        <p className="text-sm text-gray-400 max-w-xs">
          Unable to reach the server. Please check your connection and try again.
        </p>
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm font-semibold text-orange-500 hover:text-orange-600 transition-colors"
        >
          <ArrowLeft size={16} /> Go back
        </button>
      </div>
    );
  }

  if (error || !university) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-6 gap-4">
        <h2 className="text-lg font-semibold text-gray-700">University not found</h2>
        <p className="text-sm text-gray-400">The university you are looking for does not exist or was removed.</p>
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm font-semibold text-orange-500 hover:text-orange-600 transition-colors"
        >
          <ArrowLeft size={16} /> Go back
        </button>
      </div>
    );
  }

  return (
    <main className="overflow-x-hidden bg-gray-50 text-gray-900 text-base font-normal">
      <HeroSection university={university} />
      <UniversityStats
        university={university}
        className="-mt-12 sm:-mt-14 relative z-20 pb-4"
      />
      <UniversityInfo university={university} />
      <UniversityCampuses universityId={university?.id} />
      <ContactAdmissions university={university} />
    </main>
  );
}

