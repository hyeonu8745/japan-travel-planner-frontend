import { apiRequest } from "./client";

export function createTrip(trip) {
  return apiRequest("/api/trips", { method: "POST", body: trip });
}

export function getMyTrips(options) {
  return apiRequest("/api/trips", options);
}

export function getTrip(tripId, options) {
  return apiRequest(`/api/trips/${tripId}`, options);
}

export function updateTrip(tripId, trip) {
  return apiRequest(`/api/trips/${tripId}`, { method: "PUT", body: trip });
}

export function deleteTrip(tripId) {
  return apiRequest(`/api/trips/${tripId}`, { method: "DELETE" });
}
