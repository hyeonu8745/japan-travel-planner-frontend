// Display geometry only; no external route lookup for transit.
export function transitArc([from, to]) {
  const lngScale = Math.max(.1, Math.cos((from.lat + to.lat) / 2 * Math.PI / 180));
  const dx = (to.lng - from.lng) * lngScale, dy = to.lat - from.lat;
  const control = { lat: (from.lat + to.lat) / 2 + dx * .24, lng: (from.lng + to.lng) / 2 - dy * .24 / lngScale };
  return Array.from({ length: 33 }, (_, index) => {
    const t = index / 32, remaining = 1 - t;
    return {
      lat: remaining * remaining * from.lat + 2 * remaining * t * control.lat + t * t * to.lat,
      lng: remaining * remaining * from.lng + 2 * remaining * t * control.lng + t * t * to.lng,
    };
  });
}

// Anchor to half of the drawn route length, rather than half of its vertices.
export function pathMidpoint(path) {
  if (path.length < 2) return path[0];
  const lengths = path.slice(1).map((point, index) => {
    const from = path[index];
    const scale = Math.cos((from.lat + point.lat) / 2 * Math.PI / 180);
    return Math.hypot(point.lat - from.lat, (point.lng - from.lng) * scale);
  });
  let remaining = lengths.reduce((total, length) => total + length, 0) / 2;
  for (let index = 0; index < lengths.length; index++) {
    if (remaining <= lengths[index]) {
      const fraction = lengths[index] ? remaining / lengths[index] : 0;
      const from = path[index], to = path[index + 1];
      return { lat: from.lat + (to.lat - from.lat) * fraction, lng: from.lng + (to.lng - from.lng) * fraction };
    }
    remaining -= lengths[index];
  }
  return path.at(-1);
}

export function pixelPathDistance(point, path) {
  let distance = Infinity;
  for (let index = 1; index < path.length; index++) {
    const a = path[index - 1], b = path[index];
    const dx = b.x - a.x, dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const fraction = lengthSquared ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared)) : 0;
    distance = Math.min(distance, Math.hypot(point.x - a.x - fraction * dx, point.y - a.y - fraction * dy));
  }
  return distance;
}

const transitPalette = [
  "#118d74", "#b927ac", "#59890b", "#1b59da", "#8f1e22", "#0c922f",
  "#6b16b1", "#8f7d1e", "#0d889c", "#c8197d", "#3e8f1e", "#1412e2",
  "#9a3c13", "#1e8f61", "#a50fb8", "#738811", "#1e5a8f", "#d0113e",
  "#129119", "#622bca", "#a06b0d", "#118d84", "#a42388", "#4b8e0b",
  "#132e9a", "#b93527", "#0c9240", "#9d1bda", "#827f1c", "#0f88b3",
  "#b1165b", "#308f1e", "#210da0", "#c86419", "#1e8f70", "#de12db",
  "#648811", "#2762b9", "#b80f22", "#129129", "#541e8f", "#9c7a0d",
  "#128a91", "#ca2b93", "#3a8e0b", "#1925c8", "#a44023", "#0c9251",
];

export function transitLineColor(segment, index = 0) {
  if (/^#[\da-f]{6}$/i.test(segment.colour)) return segment.colour;
  const name = segment.line?.trim();
  let hash = 0;
  for (const char of name || "") hash = (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0;
  return transitPalette[(name ? hash : index) % transitPalette.length];
}

export function routeColor(mode, index) {
  if (mode === "TRANSIT") return transitPalette[index % transitPalette.length];
  return ["#dc2626", "#2563eb", "#9333ea", "#059669", "#db2777", "#0891b2", "#854d0e", "#4f46e5"][index % 8];
}
