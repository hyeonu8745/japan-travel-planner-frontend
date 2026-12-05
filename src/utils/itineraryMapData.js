import { transitLineColor } from "./mapAppearance.js";
import { MODE_LABELS, hhmm } from "./itineraryFormat.js";

import { externalUrl, travelMapsUrl } from "./travelPresentation.js";
import { isDayTrip } from "./regionSelection.js";
import { displayName } from "./itineraryPresentation.js";

export const MAP_COLORS = { HOTEL: "#287365", AIRPORT: "#285b88", ATTRACTION: "#07182d", LUNCH: "#27a9dc", DINNER: "#7560a8", CAFE: "#a87848" };

function position(point) {
  if (point?.lat == null || point?.lng == null || point.lat === "" || point.lng === "") return null;
  const lat = Number(point.lat), lng = Number(point.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export function transitGeometry(travel) {
  if (travel?.mode !== "TRANSIT" || !travel.route?.segments?.length) return null;
  const legs = travel.route.segments.map((segment, index) => {
    if (!Array.isArray(segment.path) || segment.path.length < 2) return null;
    const points = segment.path.map(position);
    if (points.some((point) => !point)) return null;
    return { ...segment, points, color: transitLineColor(segment, index) };
  });
  return legs.every(Boolean) ? legs : null;
}

function needsWalk(from, to) {
  if (!from || !to) return false;
  const radians = Math.PI / 180;
  const north = (to.lat - from.lat) * radians;
  const east = (to.lng - from.lng) * radians * Math.cos((to.lat + from.lat) * radians / 2);
  return 6371000 * Math.hypot(north, east) >= 30;
}

export function buildMapDay(accommodation, day) {
  const hotelPosition = position(accommodation);
  const hotel = hotelPosition ? { key: "hotel", type: "HOTEL", name: accommodation.name || "숙소", position: hotelPosition } : null;
  const stops = [...(day?.stops ?? [])].sort((a, b) => a.order - b.order).map((stop) => ({
    key: `${day.dayNumber}-${stop.order}`, type: stop.type, order: stop.order, name: displayName(stop), originalName: stop.nameKo ? stop.name : null,
    position: position(stop), arrival: stop.arrival, departure: stop.departure, travel: stop.travel,
  }));
  const dayTrip = isDayTrip(day);
  const transferSegments = [];
  const transferWalks = [];
  const airports = new Map();
  if (day?.transfers?.length) {
    const firstTransit = transitGeometry(stops[0]?.travel);
    const firstStop = stops[0];
    const firstOrigin = firstStop?.travel?.mode === "WALK"
      ? firstStop.position : firstTransit?.[0].points[0];
    for (const transfer of day.transfers) {
      if (transfer.kind === "AIRPORT_TO_HOTEL" || transfer.kind === "HOTEL_TO_AIRPORT") {
        const legs = transitGeometry({mode: "TRANSIT", route: transfer.route});
        if (!legs) continue;
        const arrival = transfer.kind === "AIRPORT_TO_HOTEL";
        const path = [legs[0].points[0], legs.at(-1).points.at(-1)];
        const endpoint = arrival ? legs[0].path[0] : legs.at(-1).path.at(-1);
        const airportPosition = arrival ? path[0] : path[1];
        const name = endpoint.nameKo || endpoint.name || "공항";
        const key = `airport:${airportPosition.lat},${airportPosition.lng}`;
        airports.set(key, {key, type: "AIRPORT", name, position: airportPosition});
        const hotelName = hotel?.name ?? "숙소";
        transferSegments.push({
          key: transfer.kind + ":local", mode: "TRANSIT", transitLegs: legs, path,
          fromName: arrival ? name : hotelName, toName: arrival ? hotelName : name,
          minutes: transfer.minutes ?? null, directionsUrl: externalUrl(transfer.mapsUrl),
        });
        continue;
      }
      if (!["DAY_TRIP_GO", "DAY_TRIP_BACK"].includes(transfer.kind)) continue;
      const outbound = transfer.kind === "DAY_TRIP_GO";
      const local = transitGeometry({mode: "TRANSIT", route: transfer.route}) ?? [];
      const train = transitGeometry({mode: "TRANSIT", route: transfer.train?.route}) ?? [];
      const [firstRide, secondRide] = outbound ? [local, train] : [train, local];
      for (const ride of [firstRide, secondRide]) {
        if (!ride.length) continue;
        const rail = ride === train;
        const start = ride[0], end = ride.at(-1);
        transferSegments.push({
          key: transfer.kind + (rail ? ":train" : ":local"),
          mode: "TRANSIT", transitLegs: ride,
          fromName: rail ? transfer.train.from : outbound ? hotel?.name ?? "숙소" : transfer.train?.to ?? start.path[0].nameKo ?? "도착역",
          toName: rail ? transfer.train.to : outbound ? transfer.train?.from ?? end.path.at(-1).nameKo ?? "출발역" : hotel?.name ?? "숙소",
          minutes: rail ? transfer.train.minutes : null,
          directionsUrl: externalUrl(rail ? transfer.train.mapsUrl : transfer.mapsUrl),
          path: [start.points[0], end.points.at(-1)],
        });
      }
      // Missing rail geometry is an unknown ride, never a walk between cities.
      const connections = [
        // Stop.travel describes arrival at the stop. It cannot establish a walk
        // from the last attraction to the intercity station on the way home.
        [outbound ? hotelPosition : null, firstRide[0]?.points[0]],
        [firstRide.at(-1)?.points.at(-1), secondRide[0]?.points[0]],
        [secondRide.at(-1)?.points.at(-1), outbound ? firstOrigin : hotelPosition],
      ];
      for (const [index, [from, to]] of connections.entries()) {
        if (needsWalk(from, to)) {
          const localKey = transfer.kind + ":local", trainKey = transfer.kind + ":train";
          const owners = index === 1 ? [localKey, trainKey] : [(index === 0) === outbound ? localKey : trainKey];
          transferWalks.push({mode: "WALK", path: [from, to], owners});
        }
      }
    }
  }
  const route = [dayTrip ? null : hotel, ...stops];
  const segments = [];
  for (let index = 1; index < route.length; index++) {
    const from = route[index - 1], to = route[index];
    to.directionsUrl = travelMapsUrl(to.travel, from?.position, to.position);
    const transitLegs = transitGeometry(to.travel);
    const origin = from?.position ?? (isDayTrip(day) ? transitLegs?.[0].points[0] : null);
    if (origin && to?.position) segments.push({ key: to.key, mode: to.travel?.mode, minutes: to.travel?.minutes, fromOrder: from?.order ?? (isDayTrip(day) ? "도착역" : "숙소"), toOrder: to.order, fromName: from?.name ?? transitLegs?.[0].path[0].nameKo ?? transitLegs?.[0].path[0].name, toName: to.name, directionsUrl: to.directionsUrl, transitLegs, path: [origin, to.position] });
  }
  return { dayTrip, transferSegments, transferWalks, points: [hotel, ...stops, ...airports.values()].filter((point) => point?.position), segments, missingCount: stops.filter((stop) => !stop.position).length + (accommodation && !hotel ? 1 : 0) };
}

export function mapPointTitle(point) {
  if (point.type === "HOTEL") return `숙소 · ${point.name}`;
  if (point.type === "AIRPORT") return point.name;
  const travel = point.travel;
  const movement = travel && `${MODE_LABELS[travel.mode] ?? travel.mode} ${travel.minutes}분${travel.distanceMeters != null ? ` · ${travel.distanceMeters.toLocaleString()}m` : ""}`;
  return [ `${point.order}. ${point.name}`, point.originalName, `${hhmm(point.arrival)}–${hhmm(point.departure)}`, movement && `앞 장소에서 ${movement}` ].filter(Boolean).join("\n");
}
