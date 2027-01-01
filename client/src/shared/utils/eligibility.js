// minPct is saved as "60", "60%" or free text such as "60% or CGPA 2.5/4.0".
export function formatMinPct(value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  return /^\d+(\.\d+)?$/.test(text) ? `${Number(text)}%` : text;
}
