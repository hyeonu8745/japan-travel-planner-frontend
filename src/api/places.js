import { apiRequest } from "./client.js";

export function searchPlaces(tripId, query, type, options) {
  const params = new URLSearchParams({ q: query, limit: "20" });
  if (type) params.set("type", type);
  return apiRequest(`/api/trips/${tripId}/places/search?${params}`, options);
}
export function resolvePlace(tripId, url, options) {
  return apiRequest(`/api/trips/${tripId}/places/from-link`, { ...options, method: "POST", body: { url } });
}
export function getMustSee(cities, options) {
  return apiRequest("/api/places/must-see?" + new URLSearchParams({ cities }), options);
}
export function getVisited(ids, options) {
  return apiRequest("/api/places/attractions?" + new URLSearchParams({ ids }), options);
}
export function addPlace(tripId, day, body) {
  return apiRequest(`/api/trips/${tripId}/itinerary/days/${day}/places`, { method: "POST", body });
}
export function editStop(tripId, id, action, body) {
  return apiRequest(`/api/trips/${tripId}/itinerary/stops/${id}/${action}`, { method: action === "transit-route" ? "PUT" : "POST", body });
}
