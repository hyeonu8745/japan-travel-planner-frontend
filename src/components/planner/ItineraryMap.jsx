import { Component, useEffect, useMemo, useRef, useState } from "react";
import { APIProvider, Map, useMap, useMapsLibrary } from "@vis.gl/react-google-maps";
import { stationName } from "../../utils/travelPresentation";
import { transitArc, routeColor, pathMidpoint, pixelPathDistance } from "../../utils/mapAppearance";
import { createRouteCache } from "../../api/mapRoutes";
import { buildMapDay, MAP_COLORS, mapPointTitle } from "../../utils/itineraryMapData";

import { layoutMapPins, clusterMapPins, mapClusterLabel } from "../../utils/mapPinLayout";
import { Link } from "react-router-dom";

function MapMessage({ children }) {
  return <div className="google-map-message" role="status">{children}</div>;
}

class MapBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <MapMessage>지도를 표시하지 못했어요. 새로고침해 다시 시도해주세요.</MapMessage> : this.props.children;
  }
}

function DayMapGeometry({ model, selectedOrder, routeCache, onRouteFailures, onShowAll }) {
  const pinElements = useRef([]);
  const showAllCallback = useRef(onShowAll);
  useEffect(() => { showAllCallback.current = onShowAll; }, [onShowAll]);
  const selectMapStop = useRef(null);
  const map = useMap();
  const maps = useMapsLibrary("maps");
  const core = useMapsLibrary("core");
  useEffect(() => {
    if (!map || !maps || !core) return undefined;
    let active = true;
    onRouteFailures(0);
    const infoWindow = new maps.InfoWindow();
    const routePanel = document.createElement("div"); routePanel.className = "google-route-panel"; routePanel.hidden = true;
    routePanel.setAttribute("role", "region"); routePanel.setAttribute("aria-label", "선택한 이동 구간");
    maps.OverlayView.preventMapHitsAndGesturesFrom?.(routePanel);
    map.getDiv().append(routePanel);
    const showPanel = (content) => {
      infoWindow.close();
      const close = document.createElement("button"); close.type = "button"; close.className = "google-route-panel-close";
      close.textContent = "×"; close.setAttribute("aria-label", "경로 정보 닫기");
      close.addEventListener("click", () => { routePanel.hidden = true; emphasizeSegment(null); });
      routePanel.replaceChildren(close, content); routePanel.hidden = false;
    };
    pinElements.current = [];
    const clusterButtons = new globalThis.Map();
    const updatePinPositions = projection => {
      if (!projection) return;
      const records = pinElements.current;
      const pixels = records.map(({ point }) => projection.fromLatLngToDivPixel(new core.LatLng(point.position)));
      if (pixels.some(pixel => !pixel)) return;
      const collapsed = (map.getZoom() ?? 0) < 16;
      const groups = collapsed ? clusterMapPins(pixels.map((pixel, index) => ({ ...pixel, clusterable: records[index].point.order != null }))) : [];
      const clustered = new Set(groups.filter(group => group.length > 1).flat());
      const activeClusters = new Set();
      groups.filter(group => group.length > 1).forEach(group => {
        const key = group.join("-"); activeClusters.add(key);
        let button = clusterButtons.get(key);
        if (!button) {
          button = document.createElement("button"); button.type = "button"; button.className = "google-pin-cluster";
          const orders = group.map(index => records[index].order);
          button.textContent = mapClusterLabel(orders);
          button.setAttribute("aria-label", `가까운 장소 ${orders.join(", ")}번 · 확대해서 보기`);
          button.title = `${group.length}곳 · 눌러서 확대`;
          button.addEventListener("click", () => {
            const bounds = new core.LatLngBounds();
            group.forEach(index => bounds.extend(records[index].point.position));
            map.fitBounds(bounds, 90);
            if ((map.getZoom() ?? 0) < 16) map.setZoom(16);
          });
          maps.OverlayView.preventMapHitsAndGesturesFrom?.(button);
          records[group[0]].pin.parentNode?.append(button);
          clusterButtons.set(key, button);
        }
        button.style.left = `${group.reduce((sum, index) => sum + pixels[index].x, 0) / group.length}px`;
        button.style.top = `${group.reduce((sum, index) => sum + pixels[index].y, 0) / group.length}px`;
        button.classList.toggle("is-selected", group.some(index => records[index].pin.classList.contains("is-selected")));
      });
      clusterButtons.forEach((button, key) => { if (!activeClusters.has(key)) { button.remove(); clusterButtons.delete(key); } });
      const offsets = collapsed ? pixels.map(() => ({ dx: 0, dy: 0 })) : layoutMapPins(pixels);
      records.forEach(({ pin, leader, anchor }, index) => {
        pin.hidden = clustered.has(index);
        const pixel = pixels[index], { dx, dy } = offsets[index];
        pin.style.left = `${pixel.x + dx}px`; pin.style.top = `${pixel.y + dy}px`;
        const shifted = Math.hypot(dx, dy) > 1;
        leader.hidden = !shifted; anchor.hidden = !shifted;
        leader.style.left = anchor.style.left = `${pixel.x}px`;
        leader.style.top = anchor.style.top = `${pixel.y}px`;
        leader.style.width = `${Math.hypot(dx, dy)}px`;
        leader.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      });
    };
    // Custom OverlayView pins need no additional cloud Map ID.
    const overlays = model.points.map((point) => {
      const pin = document.createElement("div");
      pin.className = `google-trip-pin google-trip-pin-${point.type.toLowerCase()}`;
      pin.style.setProperty("--pin-color", MAP_COLORS[point.type] ?? MAP_COLORS.ATTRACTION);
      pin.title = mapPointTitle(point);
      pin.setAttribute("role", "button"); pin.setAttribute("aria-label", `${pin.title} · 지도 정보 열기`); pin.tabIndex = 0;
      const showInfo = () => {
        routePanel.hidden = true; emphasizeSegment(null);
        const content = document.createElement("div"); content.className = "google-route-info";
        const title = document.createElement("b"); title.textContent = mapPointTitle(point).split("\n")[0];
        const details = document.createElement("p"); details.textContent = mapPointTitle(point).split("\n").slice(1).join("\n");
        content.append(title, details);
        if (point.order != null) {
          if (point.directionsUrl) {
            const link = document.createElement("a"); link.className = "directions-button"; link.textContent = "길찾기";
            link.href = point.directionsUrl; link.target = "_blank"; link.rel = "noopener noreferrer"; content.append(link);
          } else {
            const note = document.createElement("span"); note.textContent = "출발지 좌표가 없어 길찾기를 열 수 없어요."; content.append(note);
          }
          if (point.travel?.mode === "TRANSIT") {
            const note = document.createElement("p"); note.className = "directions-transit-note"; note.textContent = "버스·철도·환승 안내는 Google 지도에서"; content.append(note);
          }
        }
        infoWindow.setContent(content); infoWindow.setPosition(point.position); infoWindow.open({ map, shouldFocus: false });
      };
      pin.addEventListener("click", showInfo);
      pin.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); showInfo(); }
      });
      maps.OverlayView.preventMapHitsAndGesturesFrom?.(pin);
      const badge = document.createElement("b");
      if (point.type === "HOTEL") badge.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11 12 3l9 8v10h-6v-7H9v7H3Z" fill="currentColor"/></svg>';
      else if (point.type === "AIRPORT") badge.textContent = "✈";
      else badge.textContent = String(point.order);
      const label = document.createElement("span"); label.textContent = point.name;
      if (point.type === "LUNCH" || point.type === "DINNER" || point.type === "CAFE") {
        const mealIcon = document.createElement("i"); mealIcon.className = "google-pin-meal-icon";
        mealIcon.innerHTML = point.type === 'CAFE' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h12v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Zm12 1h2a3 3 0 0 1 0 6h-2M7 3v2m4-2v2M3 22h15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2v7m3-7v7M2 2v7c0 3 6 3 6 0M5 12v10m11-20c-4 3-4 9 0 10V2Zm0 10v10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
        badge.append(mealIcon);
      }
      pin.append(badge, label);
      const leader = document.createElement("div"), anchor = document.createElement("div");
      leader.className = "google-pin-leader"; anchor.className = "google-pin-anchor";
      leader.setAttribute("aria-hidden", "true"); anchor.setAttribute("aria-hidden", "true");
      leader.style.setProperty("--pin-color", MAP_COLORS[point.type] ?? MAP_COLORS.ATTRACTION);
      anchor.style.setProperty("--pin-color", MAP_COLORS[point.type] ?? MAP_COLORS.ATTRACTION);
      pinElements.current.push({ pin, order: point.order, point, leader, anchor });
      const overlay = new maps.OverlayView();
      overlay.onAdd = () => overlay.getPanes().overlayMouseTarget.append(leader, anchor, pin);
      overlay.draw = () => updatePinPositions(overlay.getProjection());
      overlay.onRemove = () => { pin.remove(); leader.remove(); anchor.remove(); }; overlay.setMap(map);
      return overlay;
    });
    const updateNames = () => pinElements.current.forEach(({ pin }) => {
      pin.querySelector(":scope > span").hidden = (map.getZoom() ?? 0) < 16;
    });
    updateNames();
    const zoomListener = map.addListener("zoom_changed", () => { updateNames(); updatePinPositions(overlays[0]?.getProjection()); });
    const lineListeners = [];
    const transitLabels = [];
    const routeLabels = [];
    const outlines = [], casings = [], hitLines = [], routePaths = [], baseIcons = [], centerLines = [];
    const transitLayers = [], stationMarkers = [];
    const segments = [...model.segments, ...model.transferSegments];
    const walkLines = [];
    let highlightedKey = null;
    const styleWalk = ({line, segment}) => {
      const selected = segment.owners.includes(highlightedKey);
      const opacity = highlightedKey && !selected ? .3 : .85;
      line.setOptions({
        strokeOpacity: 0, zIndex: selected ? 1100 : 4,
        icons: [{
          icon: {path: core.SymbolPath.CIRCLE, scale: selected ? 2.4 : 1.8, fillColor: "#526d70", fillOpacity: opacity, strokeWeight: 0},
          offset: "0", repeat: "8px",
        }],
      });
    };
    const emphasizeSegment = (index) => {
      highlightedKey = segments[index]?.key ?? null;
      walkLines.forEach(styleWalk);
      lines.forEach((line, lineIndex) => {
        const selected = lineIndex === index, transit = segments[lineIndex].mode === "TRANSIT";
        if (segments[lineIndex].transitLegs) {
          transitLayers[lineIndex]?.forEach(({ line: layer, weight, opacity }) => layer.setOptions({ strokeWeight: selected ? weight + 2 : weight, strokeOpacity: index != null && !selected ? opacity * .35 : opacity }));
          return;
        }
        const drive = segments[lineIndex].mode === "DRIVE";
        const muted = index != null && !selected;
        const zIndex = selected ? 1000 : 10 + lineIndex * 4;
        line.setOptions({ strokeColor: muted ? "#8d9baa" : routeColor(segments[lineIndex].mode, lineIndex), strokeWeight: selected ? (drive ? 11 : 10) : muted ? (drive ? 6 : 5) : drive ? 9 : 7, strokeOpacity: transit ? 0 : muted ? .75 : 1, zIndex: zIndex + 2,
          icons: muted ? baseIcons[lineIndex].map((symbol) => ({ ...symbol, icon: { ...symbol.icon, strokeColor: "#8d9baa", fillColor: "#8d9baa" } })) : baseIcons[lineIndex] });
        outlines[lineIndex].setOptions({ strokeOpacity: transit ? 0 : selected ? .85 : muted ? .12 : .25, strokeWeight: selected ? (drive ? 19 : 17) : drive ? 15 : 13, zIndex, icons: selected && transit ? baseIcons[lineIndex].slice(0, 2).map(symbol => ({ ...symbol, icon: { ...symbol.icon, strokeColor: "#07182d", fillColor: "#07182d", strokeWeight: 5 } })) : [] });
        casings[lineIndex].setOptions({ strokeWeight: selected ? (drive ? 17 : 15) : drive ? 13 : 11, zIndex: zIndex + 1,
          icons: transit ? baseIcons[lineIndex].slice(0, 2).map(symbol => ({ ...symbol, icon: { ...symbol.icon, strokeColor: "#fff", fillColor: "#fff", strokeWeight: 4 } })) : [] });
        centerLines[lineIndex]?.setOptions({ strokeWeight: selected ? 2.5 : 2, strokeOpacity: muted ? .65 : 1, zIndex: zIndex + 3 });
      });
      routeLabels.forEach(({ label }, labelIndex) => label.classList.toggle("is-selected", labelIndex === index));
    };
    const selectAtPoint = (index, event) => {
      const projection = overlays[0]?.getProjection();
      if (!event?.latLng || !projection) { routeLabels[index].showDirections(); return; }
      const point = projection.fromLatLngToDivPixel(event.latLng);
      const candidates = routePaths.flatMap((path, routeIndex) => {
        const pixels = path.map((position) => projection.fromLatLngToDivPixel(new core.LatLng(position)));
        return point && pixels.every(Boolean) && pixelPathDistance(point, pixels) <= 16 ? [routeIndex] : [];
      });
      if (candidates.length < 2) { routeLabels[index].showDirections(); return; }
      const content = document.createElement("div"); content.className = "google-route-info google-route-picker";
      const heading = document.createElement("b"); heading.textContent = "겹친 경로 · 확인할 구간을 선택하세요"; content.append(heading);
      candidates.forEach((routeIndex) => {
        const button = document.createElement("button"); button.type = "button";
        button.textContent = routeLabels[routeIndex].summary;
        button.style.setProperty("--route-color", routeColor(segments[routeIndex].mode, routeIndex));
        button.addEventListener("click", routeLabels[routeIndex].showDirections); content.append(button);
      });
      showPanel(content);
    };
    const lines = segments.map((segment, index) => {
      const transit = segment.mode === "TRANSIT";
      const path = segment.transitLegs ? segment.transitLegs.flatMap(leg => leg.points) : transit ? transitArc(segment.path) : segment.path;
      const color = routeColor(segment.mode, index);
      let midpoint = pathMidpoint(path);
      // A repeating double chevron reads as a guidance lane without hiding turns.
      const arrow = { icon: { path: "M -2,2 0,0 2,2 M -2,6 0,4 2,6", fillOpacity: 0, strokeColor: "#fff", strokeOpacity: 1, strokeWeight: 2, scale: 1.5 }, offset: "36px", repeat: "84px" };
      const endpoints = ["0%", "100%"].map((offset, endpoint) => ({ icon: { path: core.SymbolPath.CIRCLE, fillColor: endpoint ? color : "#fff", fillOpacity: 1, strokeColor: "#07182d", strokeWeight: 1.5, strokeOpacity: 1, scale: 4 }, offset }));
      const driveArrow = { ...arrow, icon: { ...arrow.icon, path: "M -3,3 0,0 3,3", strokeWeight: 2.5, scale: 1.8 }, offset: "42px", repeat: "100px" };
      const icons = segment.transitLegs ? [] : transit ? [
        { icon: { path: core.SymbolPath.CIRCLE, fillColor: color, fillOpacity: 1, strokeColor: color, strokeOpacity: 1, strokeWeight: 1, scale: 2.6 }, offset: "0", repeat: "14px" },
        { icon: { path: "M -3,2 0,-1 3,2 M -3,6 0,3 3,6", fillOpacity: 0, strokeColor: color, strokeOpacity: 1, strokeWeight: 3, scale: 1.8 }, offset: "48px", repeat: "96px" },
      ] : [segment.mode === "DRIVE" ? driveArrow : arrow];
      if (!segment.transitLegs) icons.push(...endpoints);
      routePaths.push(path); baseIcons.push(icons);
      outlines.push(new maps.Polyline({ map, path, geodesic: false, strokeColor: "#07182d", strokeOpacity: 0, strokeWeight: 15, clickable: false, zIndex: 10 + index * 4 }));
      casings.push(new maps.Polyline({ map, path, geodesic: false, strokeColor: "#fff", strokeOpacity: transit ? 0 : .95, strokeWeight: 11, clickable: false, zIndex: 10 + index * 3,
        icons: transit ? icons.slice(0, 2).map(symbol => ({ ...symbol, icon: { ...symbol.icon, strokeColor: "#fff", fillColor: "#fff", strokeWeight: 4 } })) : [] }));
      const hitLine = new maps.Polyline({ map, path, geodesic: false, strokeColor: color, strokeOpacity: .01, strokeWeight: 30, clickable: true, zIndex: 2000 + index });
      hitLines.push(hitLine);
      const line = new maps.Polyline({ map, path, geodesic: false, strokeColor: color,
        strokeOpacity: transit ? 0 : 1, strokeWeight: 7, clickable: false, icons, zIndex: 11 + index * 3 });
      centerLines.push(segment.mode === "DRIVE" ? new maps.Polyline({ map, path, geodesic: false, strokeColor: "#fff", strokeOpacity: 1, strokeWeight: 2, clickable: false, zIndex: 12 + index * 3 }) : null);
      if (segment.transitLegs) {
        const layers = [];
        const add = (options, weight, opacity = 1) => {
          const layer = new maps.Polyline({ map, geodesic: false, clickable: false, ...options, strokeWeight: weight, strokeOpacity: opacity });
          layers.push({ line: layer, weight, opacity });
        };
        const walk = (from, to) => {
          if (!from || !to || (from.lat === to.lat && from.lng === to.lng)) return;
          add({ path: [from, to], strokeColor: "#778897", icons: [{ icon: { path: core.SymbolPath.CIRCLE, fillColor: "#778897", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 1, scale: 2.5 }, offset: "0", repeat: "10px" }], zIndex: 18 + index * 4 }, 0, 0);
        };
        const legs = segment.transitLegs;
        walk(segment.path[0], legs[0].points[0]);
        walk(legs.at(-1).points.at(-1), segment.path[1]);
        legs.forEach((leg) => {
          const weight = leg.mode === "bus" ? 7 : 9;
          add({ path: leg.points, strokeColor: "#fff", zIndex: 20 + index * 4 }, weight + 4);
          add({ path: leg.points, strokeColor: leg.color, zIndex: 21 + index * 4 }, weight);
          add({ path: leg.points, strokeColor: "#fff", zIndex: 22 + index * 4 }, 2);
        });
        transitLayers[index] = layers;
        const stops = [{ point: legs[0].path[0], location: legs[0].points[0], color: legs[0].color }];
        legs.forEach((leg, legIndex) => stops.push({ point: leg.path.at(-1), location: leg.points.at(-1), color: leg.color, transfer: legIndex < legs.length - 1 }));
        stops.forEach(({ point, location, color, transfer }) => {
          const dot = document.createElement("span");
          dot.className = "google-transit-station";
          dot.title = stationName(point.name, point.nameKo) || (transfer ? "환승역" : "역");
          dot.setAttribute("role", "img");
          dot.setAttribute("aria-label", dot.title);
          dot.style.borderColor = color;
          if (transfer) dot.classList.add("is-transfer");
          const marker = new maps.OverlayView();
          marker.onAdd = () => marker.getPanes().overlayMouseTarget.append(dot);
          marker.draw = () => {
            const pixel = marker.getProjection()?.fromLatLngToDivPixel(new core.LatLng(location));
            if (pixel) { dot.style.left = pixel.x + "px"; dot.style.top = pixel.y + "px"; }
          };
          marker.onRemove = () => dot.remove();
          marker.setMap(map);
          stationMarkers.push(marker);
        });
      }
      {
        const modeLabel = transit ? "대중교통" : segment.mode === "DRIVE" ? "차량" : "도보";
        const text = segment.minutes != null ? `${modeLabel} 약 ${segment.minutes}분` : `${modeLabel} 이동`;
        const orderLabel = segment.toOrder == null ? `${segment.fromName} → ${segment.toName}` : `${segment.fromOrder} → ${segment.toOrder}`;
        const showDirections = () => {
          emphasizeSegment(index);
          const content = document.createElement("div"); content.className = "google-route-info google-route-card";
          const title = document.createElement("div"); title.className = "google-route-heading";
          const badge = document.createElement("span"); badge.className = "google-route-order"; badge.textContent = orderLabel;
          const icon = document.createElement("img"); icon.src = `/assets/ui-v2/${transit ? "transit" : segment.mode === "DRIVE" ? "drive" : "walk"}.svg`; icon.alt = "";
          const duration = document.createElement("b"); duration.textContent = text;
          title.append(badge, icon, duration);
          const names = document.createElement("p"); names.className = "google-route-names"; names.textContent = `${segment.fromName} → ${segment.toName}`;
          const note = document.createElement("p"); note.className = "google-route-note"; note.textContent = segment.transitLegs ? "노선은 참고용이에요. 시간표·정확한 경로는 길찾기에서 확인하세요." : transit ? "표시된 곡선은 실제 노선이 아니에요. 버스·철도·환승 안내는 Google 지도에서 확인하세요." : "이동 시간은 일정 기준이에요. 자세한 경로는 Google 지도에서 확인하세요.";
          const link = document.createElement("a"); link.className = "directions-button"; link.textContent = "길찾기 ↗";
          link.href = segment.directionsUrl; link.target = "_blank"; link.rel = "noopener noreferrer";
          content.append(title, names, note);
          if (segment.directionsUrl) content.append(link);
          showPanel(content);
        };
        lineListeners.push(hitLine.addListener("click", (event) => selectAtPoint(index, event)));
        const label = document.createElement("button"); label.type = "button"; label.className = "google-transit-label";
        label.style.setProperty("--route-color", color); label.textContent = transit ? `대중교통 · ${orderLabel}` : orderLabel;
        label.title = `${orderLabel} 구간 길찾기 보기`; label.setAttribute("aria-label", `${segment.fromName}에서 ${segment.toName}까지 ${text} · 길찾기 보기`);
        label.addEventListener("click", showDirections);
        maps.OverlayView.preventMapHitsAndGesturesFrom?.(label);
        const labelEntry = { label, summary: `${orderLabel} · ${text}`, showDirections, updatePath: (updatedPath) => {
          midpoint = pathMidpoint(updatedPath);
          overlay.draw();
        } };
        routeLabels.push(labelEntry);
        const overlay = new maps.OverlayView();
        overlay.onAdd = () => overlay.getPanes().overlayMouseTarget.append(label);
        overlay.draw = () => {
          const pixel = overlay.getProjection()?.fromLatLngToDivPixel(new core.LatLng(midpoint));
          if (pixel) { label.style.left = `${pixel.x}px`; label.style.top = `${pixel.y}px`; }
        };
        overlay.onRemove = () => label.remove(); overlay.setMap(map); transitLabels.push(overlay);
      }
      return line;
    });
    emphasizeSegment(null);
    selectMapStop.current = (order) => {
      const index = segments.findIndex((segment) => order != null && (segment.toOrder === order || segment.key === order));
      const point = model.points.find((point) => order != null && point.order === order);
      if (index >= 0) routeLabels[index].showDirections();
      else { routePanel.hidden = true; emphasizeSegment(null); }
      if (point) map.panTo(point.position);
      else if (index >= 0 && segments[index].toOrder == null) {
        const bounds = new core.LatLngBounds();
        routePaths[index].forEach(position => bounds.extend(position));
        model.transferWalks.filter(walk => walk.owners.includes(order)).forEach(walk => walk.path.forEach(point => bounds.extend(point)));
        map.fitBounds(bounds, 60);
      }
    };
    // Deferral avoids starting paid calls for StrictMode's discarded effect.
    Promise.resolve().then(async () => {
      if (!active) return;
      const results = await Promise.all(segments.map(async (segment, index) => {
        const result = await routeCache.get(segment);
        if (active && segment.mode !== "TRANSIT") { routePaths[index] = result.path; lines[index].setPath(result.path); outlines[index].setPath(result.path); casings[index].setPath(result.path); centerLines[index]?.setPath(result.path); hitLines[index].setPath(result.path); routeLabels[index].updatePath(result.path); }
        return result;
      }));
      if (active) onRouteFailures(results.filter((result) => result.failed).length);
    });
    const localPins = model.points.filter(point => !model.dayTrip || point.order != null);
    const localPositions = localPins.map(point => point.position);
    const cityPath = model.segments.flatMap(segment => segment.transitLegs ?? []).flatMap(leg => leg.points);
    const fullPositions = [...model.points.map(point => point.position), ...cityPath, ...model.transferSegments.flatMap(segment => segment.transitLegs.flatMap(leg => leg.points))];
    let showTransfers = false;
    for (const segment of model.transferWalks) {
      const line = new maps.Polyline({map, path: segment.path, clickable: false, strokeOpacity: 0});
      const record = {line, segment};
      walkLines.push(record);
      styleWalk(record);
    }
    const fit = () => {
      const positions = showTransfers || !localPositions.length ? fullPositions :
        localPositions.length === 1 ? localPositions : [...localPositions, ...cityPath];
      if (!positions.length) return;
      const bounds = new core.LatLngBounds();
      positions.forEach(position => bounds.extend(position));
      if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
        map.setCenter(positions[0]); map.setZoom(16);
      } else map.fitBounds(bounds, 70);
    };
    fit();
    const resetSelection = (fitAll = false) => {
      infoWindow.close(); routePanel.hidden = true; emphasizeSegment(null);
      pinElements.current.forEach(({ pin }) => { pin.classList.remove("is-selected"); pin.setAttribute("aria-pressed", "false"); });
      showAllCallback.current?.();
      if (fitAll) fit();
    };
    const overviewButton = document.createElement("button"); overviewButton.type = "button";
    overviewButton.className = "google-map-overview"; overviewButton.textContent = "전체 경로 보기";
    overviewButton.addEventListener("click", () => {
      showTransfers = true;
      resetSelection(true);
    });
    maps.OverlayView.preventMapHitsAndGesturesFrom?.(overviewButton);
    map.getDiv().append(overviewButton);
    const blankClickListener = map.addListener("click", () => resetSelection());
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    observer?.observe(map.getDiv());
    return () => { active = false; selectMapStop.current = null; pinElements.current = []; observer?.disconnect(); zoomListener.remove(); clusterButtons.forEach(button => button.remove()); blankClickListener.remove(); overviewButton.remove(); walkLines.forEach(({line}) => line.setMap(null)); infoWindow.close(); routePanel.remove(); lineListeners.forEach((listener) => listener.remove()); transitLayers.flat().forEach(({ line }) => line.setMap(null)); stationMarkers.forEach(marker => marker.setMap(null)); transitLabels.forEach((overlay) => overlay.setMap(null)); overlays.forEach((overlay) => overlay.setMap(null)); [...lines, ...outlines, ...casings, ...hitLines, ...centerLines].filter(Boolean).forEach((line) => line.setMap(null)); };
  }, [map, maps, core, model, routeCache, onRouteFailures]);
  useEffect(() => {
    pinElements.current.forEach(({ pin, order }) => {
      const selected = order != null && order === selectedOrder;
      pin.classList.toggle("is-selected", selected);
      pin.setAttribute("aria-pressed", String(selected));
    });
    selectMapStop.current?.(selectedOrder);
  }, [selectedOrder, model, map, maps, core]);
  return null;
}

function FacilityPins({items}) {
  const map = useMap();
  const maps = useMapsLibrary("maps");
  const core = useMapsLibrary("core");
  useEffect(() => {
    if (!map || !maps || !core || !items?.length) return;
    const bounds = new core.LatLngBounds();
    const pins = items.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng)).map(place => {
      const position = new core.LatLng(place.lat, place.lng);
      bounds.extend(position);
      const label = document.createElement("span");
      label.className = "facility-map-pin";
      label.textContent = place.name || place.typeLabel || "편의 시설";
      const pin = new maps.OverlayView();
      pin.onAdd = () => pin.getPanes().floatPane.append(label);
      pin.draw = () => {
        const pixel = pin.getProjection()?.fromLatLngToDivPixel(position);
        if (!pixel) return;
        label.style.left = pixel.x + "px";
        label.style.top = pixel.y + "px";
      };
      pin.onRemove = () => label.remove();
      pin.setMap(map);
      return pin;
    });
    if (pins.length === 1) { map.panTo(bounds.getCenter()); map.setZoom(16); }
    else if (pins.length) map.fitBounds(bounds, 66);
    return () => pins.forEach(pin => pin.setMap(null));
  }, [map, maps, core, items]);
  return null;
}
function GoogleDayMap({ facilities, apiKey, model, selectedOrder, onShowAll }) {
  const [routeCache] = useState(() => createRouteCache());
  const [routeFailures, setRouteFailures] = useState(0);
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    const previous = window.gm_authFailure;
    const authFailure = () => { setStatus("error"); if (typeof previous === "function") previous(); };
    window.gm_authFailure = authFailure;
    const timeout = window.setTimeout(() => setStatus((current) => current === "loading" ? "timeout" : current), 15000);
    return () => {
      window.clearTimeout(timeout);
      if (window.gm_authFailure === authFailure) {
        if (previous) window.gm_authFailure = previous;
        else delete window.gm_authFailure;
      }
    };
  }, []);
  return <>
    <APIProvider apiKey={apiKey} language="ko" region="JP" onLoad={() => setStatus((previous) => previous === "error" ? previous : "ready")} onError={() => setStatus("error")}>
      <MapBoundary>
        <Map defaultCenter={model.points[0]?.position ?? model.transferSegments[0]?.path[0] ?? facilities?.[0]} defaultZoom={13} maxZoom={18} gestureHandling={window.matchMedia("(any-pointer: fine)").matches ? "greedy" : "cooperative"}
          mapTypeControl={false} streetViewControl={false} fullscreenControl zoomControl style={{ width: "100%", height: "100%" }}>
          <FacilityPins items={facilities}/>
          {(model.points.length > 0 || model.transferSegments.length > 0) && <DayMapGeometry model={model} selectedOrder={selectedOrder} routeCache={routeCache} onRouteFailures={setRouteFailures} onShowAll={onShowAll} />}
        </Map>
      </MapBoundary>
    </APIProvider>
    {routeFailures > 0 && <div className="google-route-fallback" role="status">경로를 불러오지 못한 {routeFailures}개 구간은 직선으로 표시해요.</div>}
    {status === "loading" && <MapMessage>Google 지도를 불러오고 있어요...</MapMessage>}
    {status === "error" && <MapMessage>지도를 불러오지 못했어요. 브라우저용 지도 키와 허용 주소, 네트워크 연결을 확인해주세요.</MapMessage>}
    {status === "timeout" && <MapMessage>지도 로딩이 지연되고 있어요. 네트워크 연결을 확인하거나 새로고침해주세요.</MapMessage>}
  </>;
}

function RouteKey({ mode, color, label, approximate = false }) {
  return <span className="route-key-sample">
    <svg width="29" height="12" viewBox="0 0 29 12" aria-hidden="true">
      <path d="M1 6H28" fill="none" stroke={color} strokeWidth={approximate ? 3 : 7} strokeDasharray={approximate ? "2 4" : undefined} />
      {!approximate && mode !== "WALK" && <path d="M1 6H28" stroke="white" strokeWidth="2" />}
      {mode === "TRANSIT" && !approximate
        ? <circle cx="14" cy="6" r="4" fill="white" stroke={color} strokeWidth="2"/>
        : !approximate && <path d="m12 3 3 3-3 3" fill="none" stroke="white" strokeWidth="1.6"/>}
    </svg>{label}
  </span>;
}

export default function ItineraryMap({ facilityControls, facilities, accommodation, day, selectedOrder = null, onShowAll }) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim();
  const model = useMemo(() => buildMapDay(accommodation, day), [accommodation, day]);
  const sampleColor = mode => routeColor(mode, Math.max(0, model.segments.findIndex(s => s.mode === mode)));
  const transitColor = model.segments.find(s => s.transitLegs?.length)?.transitLegs[0].color;
  const approximate = model.segments.some(s => s.mode === "TRANSIT" && !s.transitLegs?.length);
  return <section className="map itinerary-map google-itinerary-map" aria-label="오늘의 일정 지도">
    <div className="google-map-canvas">
      {!day && !facilities?.length ? <MapMessage>일정을 만들면 선택한 날짜의 지도가 표시돼요.</MapMessage>
        : !apiKey ? <MapMessage>Google 지도 키가 아직 설정되지 않았어요. 지도 설정 후 개발 서버를 다시 실행해주세요.</MapMessage>
          : !model.points.length && !model.transferSegments.length && !facilities?.length ? <MapMessage>이 날짜에는 지도에 표시할 좌표가 없어요.</MapMessage>
            : <GoogleDayMap facilities={facilities} apiKey={apiKey} model={model} selectedOrder={selectedOrder} onShowAll={onShowAll} />}
      <div className="map-overlay-stack">
      {day && <div className="google-route-legend" aria-label="이동수단 범례"><RouteKey mode="WALK" label="도보" color={sampleColor("WALK")} />
        <RouteKey mode="DRIVE" label="차량" color={sampleColor("DRIVE")} />
        {(transitColor || !approximate) && <RouteKey mode="TRANSIT" label="대중교통" color={transitColor || "#788695"} />}
        {approximate && <RouteKey mode="TRANSIT" label="대중교통 (추정)" color={sampleColor("TRANSIT")} approximate />}<small><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · <Link to="/data-sources">데이터 출처</Link></small>{model.missingCount > 0 && <small>좌표가 없는 장소 {model.missingCount}곳은 지도에서 제외했어요.</small>}</div>}
        {facilityControls}
      </div>
    </div>
  </section>;
}
