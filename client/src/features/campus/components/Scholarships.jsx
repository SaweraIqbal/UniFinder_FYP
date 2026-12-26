import { useMemo, useState } from "react";

export default function Scholarships({ scholarships = [] }) {
  const [selectedType, setSelectedType] = useState("All");
  const types = useMemo(() => ["All", ...new Set(scholarships.map((item) => item.type).filter(Boolean))], [scholarships]);
  const visible = useMemo(
    () => selectedType === "All" ? scholarships : scholarships.filter((item) => item.type === selectedType),
    [scholarships, selectedType],
  );

  return (
    <div className="max-w-6xl mx-auto px-5 md:px-6 lg:px-8 py-10">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-gray-800">Scholarships</h2>
        <p className="text-sm text-gray-500 mt-1">Funding programs published by this campus.</p>
      </div>

      {scholarships.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-5" aria-label="Filter scholarships by type">
          {types.map((type) => (
            <button key={type} type="button" onClick={() => setSelectedType(type)}
              aria-pressed={selectedType === type}
              className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition-all active:scale-95 ${
                selectedType === type
                  ? "bg-orange-500 border-orange-500 text-white"
                  : "bg-white border-gray-200 text-gray-600 hover:border-orange-300 hover:text-orange-600"
              }`}>
              {type}
            </button>
          ))}
        </div>
      )}

      {visible.length ? (
        <div className="space-y-3">
          {visible.map((item, index) => (
            <article
              key={`${item.name}-${index}`}
              className="bg-white rounded-xl border border-gray-100 p-4 hover:border-orange-200 hover:shadow-sm transition-all"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-semibold text-gray-800">{item.name}</h3>
                  {item.type && (
                    <span className="inline-block text-[10px] font-bold uppercase tracking-widest text-gray-400 mt-0.5">
                      {item.type}
                    </span>
                  )}
                </div>
                {item.coverage && (
                  <span className="shrink-0 text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-full whitespace-nowrap">
                    {item.coverage}
                  </span>
                )}
              </div>
              {item.criteria && (
                <p className="text-xs text-gray-600 mt-2 leading-relaxed">{item.criteria}</p>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="py-12 text-center text-sm text-gray-500">No scholarships have been published by this campus.</p>
      )}
    </div>
  );
}