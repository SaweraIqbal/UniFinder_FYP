const DEFAULT_LAT = 30.3753;
const DEFAULT_LNG = 69.3451;

const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";

/**
 * Renders a read-only Google Maps Embed iframe.
 *
 * When VITE_GOOGLE_MAPS_API_KEY is set it uses the Maps Embed API
 * (maps.googleapis.com) which removes the "for development purposes only"
 * watermark. When the key is absent it falls back to the free embed URL so
 * the map still renders (with the watermark).
 */
export default function GoogleMapPreview({
  lat,
  lng,
  query = "",
  address = "",
  zoom = 16,
  className = "",
  title = "Location map",
}) {
  const numLat = parseFloat(lat);
  const numLng = parseFloat(lng);
  const hasCoords = Number.isFinite(numLat) && Number.isFinite(numLng);
  const textQuery = String(query || address || "").trim();

  let src;

  if (KEY) {
    // ── Keyed Maps Embed API (no watermark) ───────────────────────────────
    const base = "https://www.google.com/maps/embed/v1/";
    if (hasCoords) {
      src =
        `${base}place?key=${KEY}` +
        `&q=${numLat},${numLng}` +
        `&zoom=${zoom}`;
    } else if (textQuery) {
      src =
        `${base}place?key=${KEY}` +
        `&q=${encodeURIComponent(textQuery)}` +
        `&zoom=${zoom}`;
    } else {
      src =
        `${base}view?key=${KEY}` +
        `&center=${DEFAULT_LAT},${DEFAULT_LNG}` +
        `&zoom=5`;
    }
  } else {
    // ── Keyless fallback (shows "for development purposes only" watermark) ─
    if (hasCoords) {
      src = `https://maps.google.com/maps?q=${numLat},${numLng}&t=&z=${zoom}&ie=UTF8&iwloc=&output=embed`;
    } else if (textQuery) {
      src = `https://maps.google.com/maps?q=${encodeURIComponent(textQuery)}&t=&z=${zoom}&ie=UTF8&iwloc=&output=embed`;
    } else {
      src = `https://maps.google.com/maps?q=${DEFAULT_LAT},${DEFAULT_LNG}&t=&z=5&ie=UTF8&iwloc=&output=embed`;
    }
  }

  return (
    <iframe
      key={src}
      title={title}
      src={src}
      className={className}
      style={{ border: 0 }}
      loading="lazy"
      allowFullScreen
      referrerPolicy="no-referrer-when-downgrade"
    />
  );
}
