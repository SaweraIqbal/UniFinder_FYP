import { useState, useEffect } from "react";
import { ArrowUp } from "lucide-react";
const heroVideo = "/video3.mp4";
import SearchBar from "../../../shared/components/SearchBar";
import StatsSection from "../components/StatsSection";
import Features from "../components/Features";
import HowItWorks from "../components/HowItWorks";
import CompareUniversities from "../components/CompareUniversities";
import Universities from "../components/Universities";
import Hostels from "../components/Hostels";

import ProblemFuture from "../components/ProblemFuture";
import { useLocation } from "react-router-dom";

export default function LandingPage() {
  const location = useLocation();
  const [searchValues, setSearchValues] = useState({
    program: "",
    city: "",
    university: "",
  });

  const [showScrollTop, setShowScrollTop] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const totalHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const progress = totalHeight > 0
        ? Math.min(100, Math.max(0, (window.scrollY / totalHeight) * 100))
        : 0;
      setScrollProgress(progress);
      setShowScrollTop(window.scrollY > 400);
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(
    function () {
      var hash = window.location.hash;
      if (hash) {
        var el = document.querySelector(hash);
        if (el) {
          const timeoutId = setTimeout(function () {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 100);
          return () => clearTimeout(timeoutId);
        }
      }
    },
    [location],
  );
  return (
    <div className="bg-white min-h-screen relative text-slate-900 font-sans">
      <div className="fixed top-0 left-0 right-0 h-1 bg-gray-200 z-[60] pointer-events-none">
        <div
          className="h-full bg-gradient-to-r from-orange-500 via-amber-500 to-yellow-400 transition-all duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      <section className="relative min-h-[420px] sm:min-h-[520px] lg:min-h-[640px] flex justify-center bg-slate-950">
        <video
          autoPlay
          loop
          muted
          playsInline
          className="absolute w-full h-full object-cover"
        >
          <source src={heroVideo} type="video/mp4" />
        </video>

        {/* stronger overlay so text is always legible */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/50 to-black/70" />

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-16 flex flex-col justify-center items-center">
          <div className="text-center text-white mb-8 sm:mb-12">
            {/* eyebrow */}
            <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-widest uppercase bg-white/15 backdrop-blur-sm border border-white/20 text-white/90 px-4 py-1.5 rounded-full mb-5">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-400 inline-block" />
              Your next chapter starts here
            </span>
            <h1 className="text-white/80 text-3xl sm:text-4xl md:text-5xl font-bold mb-4 leading-tight drop-shadow-lg">
              Find the university that feels like{" "}
              <span className="text-orange-400">your future.</span>
            </h1>
            <p className="text-white/80 text-sm sm:text-base max-w-xl mx-auto leading-relaxed drop-shadow">
              Explore programs and campuses, compare your options, and find the right fit.
            </p>
          </div>

          <SearchBar
            searchValues={searchValues}
            onSearchChange={setSearchValues}
          />
        </div>
      </section>

      <Universities />
      <Hostels />
      <Features />
      <HowItWorks />
      <CompareUniversities />

      <ProblemFuture />

      {showScrollTop && (
        <button
          onClick={scrollToTop}
          aria-label="Scroll to top"
          className="fixed bottom-6 right-6 z-40 p-3.5 rounded-full bg-orange-500 hover:bg-orange-600 text-white shadow-xl shadow-orange-500/30 transition-all duration-300 hover:scale-110 active:scale-95"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      <StatsSection />
    </div>
  );
}

