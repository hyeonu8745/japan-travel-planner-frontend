import MoveStop from "./MoveStop";
import { OutsideLink } from "./VisitInfo";
import { stayOnDay } from "../../utils/stays";
import { Fragment, useRef, useState } from "react";
import { stopKindLabel, cafeBudgetLabel } from '../../utils/stopPresentation';
import TransitRoute from "./TransitRoute";

import { travelMapsUrl } from "../../utils/travelPresentation";
import { isDayTrip } from "../../utils/regionSelection";
import StopReasons from "./StopReasons";
import PlaceArtwork from "./PlaceArtwork";
import { dayHeaderArtwork } from "../../utils/placeArtwork";
import "../../styles/itineraryArt.css";
import {
  MODE_LABELS,
  buildRows,
  formatLongDate,
  formatMinutes,
  stopSubtitle,
  totalTravelMinutes,
} from "../../utils/itineraryFormat";

import { dayZonesLabel, displayName } from "../../utils/itineraryPresentation";

import { dayTransfers } from "../../utils/airportTransfers";
import PanelIcon from "./PanelIcon";
import "../../styles/airportTransfers.css";

const ART_ROOT = "/assets/ui-v2";
function TransferRows({ day, position, selectedOrder, onSelectTransfer }) {
  return dayTransfers(day, position).map((transfer, index) => {
    const outbound = transfer.kind === "DAY_TRIP_GO";
    const dayTrip = outbound || transfer.kind === "DAY_TRIP_BACK";
    const train = dayTrip ? transfer.train : null;
    const title = train?.from && train?.to
      ? (outbound ? ["숙소", train.from, train.to] : [train.from, train.to, "숙소"]).join(" → ")
      : transfer.label;
    const luggage = transfer.kind?.startsWith("STAY_") || ["HOTEL_DROP", "HOTEL_PICKUP"].includes(transfer.kind);
    const icon = dayTrip ? "TRANSIT" : luggage ? "luggage" : transfer.kind === "CHECKOUT" ? "bed" : "clock";
    const selection = (type, route, destination) => {
      if (!dayTrip || !onSelectTransfer || !route?.segments?.every(segment => segment.path?.length >= 2) || !route.segments.length) return {};
      const key = transfer.kind + ":" + type;
      return {selected: selectedOrder === key, destination, onSelect: () => onSelectTransfer(key)};
    };
    const cityRoute = transfer.route && <TransitRoute travel={{mode: "TRANSIT", route: transfer.route}} {...selection("local", transfer.route, outbound ? train?.from || "출발역" : "숙소")}/>;
    const trainRow = train && <><p className="day-trip-train">
      <span>🚆 {train.from} → {train.to} · {train.label} 약 {train.minutes}분 · 편도 {train.fareYen.toLocaleString()}엔</span>
      <OutsideLink url={train.mapsUrl}>길찾기</OutsideLink>
    </p>
      {train.route && <TransitRoute travel={{mode: "TRANSIT", route: train.route, minutes: train.minutes}} {...selection("train", train.route, train.to)}/>}
    </>;
    return <li className="timeline-airport-transfer" key={`${position}:${index}`}>
      <time>{transfer.time?.slice(0,5) || ""}</time>
      <span className="timeline-airport-dot" aria-hidden="true"/>
      <div>
        <PanelIcon name={icon}/><span>{title}</span>
        {train ? <div className="day-trip-legs">
          {!outbound && trainRow}
          {cityRoute && <section>
            <h4>{outbound ? `숙소 → ${train.from}` : `${train.to} → 숙소`}</h4>
            {cityRoute}
          </section>}
          {outbound && trainRow}
        </div> : cityRoute}
        <OutsideLink url={transfer.mapsUrl}>길찾기</OutsideLink>
      </div>
    </li>;
  });
}

const MOVE_ART = { WALK: "walk", TRANSIT: "transit", DRIVE: "drive" };

function ItineraryArt({ name, className = "" }) {
  return <img className={`itinerary-art-icon ${className}`} src={`${ART_ROOT}/${name}.svg`} alt="" aria-hidden="true" />;
}



/**
 * 하루 일정 타임라인 (가운데 칸의 기본 상태)
 * - onOpenDetail(stop): "상세 보기"를 눌렀을 때
 * 서버가 계산한 값을 그대로 보여주기만 한다 (시각, 이동, 여유 시간, 빠진 장소, 안내)
 */
export default function DayTimeline({ facilityGuide, day, trip, accommodation, onOpenDetail, selectedOrder = null, onSelectStop, onSelectTransfer, readOnly = false, busy = false, onMeal, onTitle, onOptimize, onStay, onReorder, onRoute, onAdd, days, onMove, weatherDay, onRainPlan }) {
  const dragIndex = useRef(null);
  const [dragging, setDragging] = useState(null);
  const [titleDraft, setTitleDraft] = useState(null);
  const canEdit = !readOnly && !busy;
  const moveStop = (from, to) => {
    if (!canEdit || from == null || from === to || to < 0 || to >= day.stops.length) return;
    const ids = day.stops.map((stop) => stop.id);
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    onReorder?.(ids);
  };
  const addButton = (position) => !readOnly && (
    <li className="timeline-insert"><button type="button" disabled={busy} onClick={() => onAdd?.(position)}>+ 장소</button></li>
  );
  const rows = buildRows(day);
  const hasTransit = day.stops.some((stop) => stop.travel.mode === "TRANSIT");
  const image = dayHeaderArtwork(day, trip);

  return (
    <section className="detail day-timeline planner-redesign itinerary-art premium-timeline">
      <div className="timeline-fixed-head">
      <div className="region-day-cover">
        {image && (
          <img src={image} alt={`${dayZonesLabel(day)} 지역 풍경`} />
        )}
        <div>
          {titleDraft === null || readOnly ? <div className="day-title-line">
            <h2>DAY {day.dayNumber} · {dayZonesLabel(day)}</h2>
            {!readOnly && <button type="button" aria-label="날 제목 수정" disabled={busy} onClick={() => setTitleDraft(day.title ?? "")}>✎</button>}
          </div> : <form className="day-title-line" onSubmit={e => { e.preventDefault(); onTitle(titleDraft.trim()); }}>
            <input aria-label="날 제목" placeholder={dayZonesLabel(day)} maxLength={30} value={titleDraft} autoFocus disabled={busy} onChange={e => setTitleDraft(e.target.value)}/>
            <button disabled={busy}>저장</button>
            <button type="button" disabled={busy || !day.title} onClick={() => onTitle("")}>원래대로</button>
            <button type="button" disabled={busy} onClick={() => setTitleDraft(null)}>취소</button>
          </form>}
          <p className="day-cover-meta"><span>{formatLongDate(day.date)}</span>{weatherDay?.suggestRainPlan && <button className="day-rain-action" type="button" disabled={readOnly || busy} onClick={onRainPlan}>☔ 비 오는 날 대안 보기</button>}</p>
        </div>
      </div>


      {day.description && <header className="timeline-head"><p>{day.description}</p></header>}
      </div>

      <div className="timeline-scroll" role="region" aria-label={`DAY ${day.dayNumber} 일정`} tabIndex={0}>
      {(day.warnings?.length > 0 || day.dropped?.length > 0 || hasTransit) && <details className="timeline-day-notes">
        <summary><span className="timeline-notes-title">⚠ 일정 참고사항</span><span className="timeline-notes-count">{[day.warnings?.length > 0 && `안내 ${day.warnings.length}건`,day.dropped?.length > 0 && `제외 ${day.dropped.length}곳`,hasTransit && '교통 참고'].filter(Boolean).join(' · ')}</span><span className="timeline-notes-toggle" aria-hidden="true"/></summary>
        <div className="timeline-notes-content">
          {day.warnings?.length > 0 && <section><h3>일정 안내</h3><ul>{day.warnings.map((warning,index)=><li key={index}>{warning}</li>)}</ul></section>}
          {day.dropped?.length > 0 && <section><h3>시간이 맞지 않아 일정에서 뺀 곳</h3><ul>{day.dropped.map((place,index)=><li key={`${place.name}:${index}`}>{displayName(place)} · {place.reasonLabel}</li>)}</ul></section>}
          {hasTransit && <p className="timeline-notes-transit">대중교통 시간은 예상치예요. 실제 경로는 ‘길찾기’에서 확인하세요.</p>}
        </div>
      </details>}

      {facilityGuide}
      {!readOnly && <div className="manual-tools day-tools">{day.windowStart && day.windowEnd && <span className="day-window">일정 시간 <b>{day.windowStart.slice(0,5)} – {day.windowEnd.slice(0,5)}</b></span>}
        {["LUNCH","DINNER","CAFE"].filter(type=>!day.stops.some(stop=>stop.type===type)).map(type=>{
          const time={LUNCH:"12:00",CAFE:"15:00",DINNER:"18:00"}[type];
          const index=day.stops.findIndex(stop=>stop.arrival>=time);
          return <button key={type} disabled={busy} onClick={()=>onMeal(type,index<0?day.stops.length:index)}>{{LUNCH:"점심",DINNER:"저녁",CAFE:"카페"}[type]} 추천 보기</button>;
        })}
        {day.stops.length>1 && <button className="day-optimize" disabled={busy} onClick={onOptimize}>동선 정리</button>}</div>}
      <ol className="timeline-list">
        <TransferRows day={day} selectedOrder={selectedOrder} onSelectTransfer={onSelectTransfer} position="BEFORE"/>
        {rows.map((row) => {
          if (row.kind === "start") {
            return (
              <li key={row.key} className="timeline-place timeline-start">
                <time>{row.time}</time>
                <div className="timeline-start-content">
                  <ItineraryArt name="hotel" />
                  <div>
                  <h3>{isDayTrip(day) ? "당일치기 일정 시작" : "숙소 출발"}</h3>
                  <p>{isDayTrip(day) ? "도착역에서 관광을 시작해요" : stayOnDay(trip.stays,day.date)?.name || accommodation?.name || "출발점"}</p>
                  </div>
                </div>
              </li>
            );
          }
          if (row.kind === "move") {
            const routeFrom = row.from ?? accommodation;
            const routeUrl = travelMapsUrl(row.travel, routeFrom, row.to);

            return (
              <Fragment key={row.key}>
              <li className="timeline-transfer">
              <div className={`timeline-move mode-${row.travel.mode.toLowerCase()}`}>
                <ItineraryArt name={MOVE_ART[row.travel.mode]} />
                <span className="timeline-move-label">{MODE_LABELS[row.travel.mode]} <b>{row.travel.minutes}분</b></span>
                {row.travel.estimated && (
                  <span className="estimate-badge">예상치</span>
                )}
                {routeUrl ? (
                  <a
                    className="directions-button"
                    href={routeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    길찾기 <span aria-hidden="true">↗</span>
                  </a>
                ) : <span className="directions-unavailable">좌표가 없어 길찾기를 열 수 없어요.</span>}
                {row.travel.mode === "TRANSIT" && !row.travel.route && <span className="directions-transit-note">열차·환승 안내는 Google 지도에서</span>}
              </div>
              {row.travel.routeOptions?.length > 1 && !readOnly ? (
                <details className="route-options">
                  <summary>이동 경로 고르기 · {row.travel.routeOptions.find(o=>o.key===row.travel.routeKey)?.label || "추천"}</summary>
                  {row.travel.routeOptions.map(option => <button type="button" key={option.key}
                    disabled={busy} aria-pressed={option.key===row.travel.routeKey}
                    onClick={()=>onRoute(row.to.id,option.key)}>{option.label}</button>)}
                  <TransitRoute travel={row.travel} selected={selectedOrder===row.to.order} destination={displayName(row.to)} onSelect={()=>onSelectStop?.(row.to)}/>
                </details>
              ) : <TransitRoute travel={row.travel} selected={selectedOrder === row.to.order}
                destination={displayName(row.to)} onSelect={() => onSelectStop?.(row.to)} />}
              {!readOnly && <button className="timeline-add-inline" type="button" disabled={busy} onClick={() => onAdd?.(day.stops.indexOf(row.to))}>+ 장소</button>}
              </li>
              </Fragment>
            );
          }
          if (row.kind === "gap") {
            return (
              <li key={row.key} className="timeline-gap">
                {row.from}~{row.to} 여유 시간
              </li>
            );
          }
          const { stop } = row;
          const index = day.stops.indexOf(stop);
          return (
            <li key={row.key} className={`timeline-place timeline-stop-card type-${stop.type.toLowerCase()}${selectedOrder === stop.order ? " is-selected" : ""}${dragging === index ? " is-dragging" : ""}`}
              onClick={(event) => { if (!event.target.closest("button, a, .move-stop")) onSelectStop?.(stop); }}
              draggable={canEdit}
              onDragStart={(event) => {
                if (!canEdit) { event.preventDefault(); return; }
                dragIndex.current = index;
                setDragging(index);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", String(index));
              }}
              onDragOver={(event) => { if (canEdit && dragIndex.current != null) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; } }}
              onDrop={(event) => {
                event.preventDefault();
                const from = dragIndex.current;
                dragIndex.current = null;
                setDragging(null);
                moveStop(from, index);
              }}
              onDragEnd={() => { dragIndex.current = null; setDragging(null); }}
            >
              <time>{stop.arrival.slice(0, 5)}</time>
              <div className="timeline-stop-surface">
              <div className="timeline-stop-main">
                <PlaceArtwork place={{ ...(stop.type === "ATTRACTION" ? stop.attraction : stop.restaurant), name: stop.name, nameKo: stop.nameKo }} type={stop.type} className="timeline-place-art" />
                <span className="timeline-place-kind">{stopKindLabel(stop.type)}</span>
                <h3><button type="button" className="timeline-stop-select" aria-pressed={selectedOrder === stop.order} onClick={() => onSelectStop?.(stop)}><span className={`timeline-stop-number ${stop.type.toLowerCase()}`}>{String(stop.order).padStart(2, "0")}</span><span className="timeline-name-stack"><strong>{displayName(stop)}</strong>{stop.nameKo && <small>{stop.name}</small>}</span></button></h3>
                <p>{stop.place ? <span className="custom-stop-meta"><small className="custom-stop-badge">직접 넣은 장소</small><OutsideLink className="place-map-action" url={stop.place.mapsUrl}>Google 지도</OutsideLink></span> : stopSubtitle(stop)}{!stop.place && stop.type === "CAFE" && <span className="timeline-cafe-budget">{cafeBudgetLabel(stop.restaurant)}</span>}</p>

                {stop.attraction?.mustSee && !stop.reasons?.some(reason => reason.code === "MUST_SEE") && <span className="must-see-badge">대표 명소</span>}
                {stop.attraction?.historyNote && <p className="attraction-history-note">ⓘ {stop.attraction.historyNote}</p>}
                <StopReasons reasons={stop.reasons} />
                {stop.warnings?.length > 0 && <ul className="timeline-stop-warnings">{stop.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>}
              </div>
              <div className="timeline-stop-actions">
                {!readOnly && <div className="timeline-order-actions">
                  <span title="카드를 끌어서 순서 변경" aria-hidden="true">⠿</span>
                  <button type="button" disabled={!canEdit || index === 0} aria-label={`${displayName(stop)} 위로 이동`} onClick={() => moveStop(index, index - 1)}>↑</button>
                  <button type="button" disabled={!canEdit || index === day.stops.length - 1} aria-label={`${displayName(stop)} 아래로 이동`} onClick={() => moveStop(index, index + 1)}>↓</button>
                </div>}
                {onOpenDetail && <button type="button" disabled={busy} onClick={() => onOpenDetail(stop)}>상세 보기 <span aria-hidden="true">›</span></button>}
              </div>
              {!readOnly && <div className="stop-edit-panel">
                <form className="stop-duration" onSubmit={event => {
                  event.preventDefault();
                  onStay(stop.id, Number(event.currentTarget.elements.minutes.value));
                }}>
                  <label>체류 시간
                    <span className="stop-duration-value">
                      <input key={stop.stayMinutes} name="minutes" type="number" min="10" max="600" required defaultValue={stop.stayMinutes}/>
                      <span>분</span>
                    </span>
                  </label>
                  <button type="submit" disabled={busy}>저장</button>
                </form>
                {days?.length > 1 && <MoveStop manual={trip.planMode === "MANUAL"} days={days} current={day} busy={busy} onMove={(target,position)=>onMove(stop.id,target,position)}/>}
              </div>}
              </div>
            </li>
          );
        })}
        {addButton(day.stops.length)}
        <TransferRows day={day} selectedOrder={selectedOrder} onSelectTransfer={onSelectTransfer} position="AFTER"/>
      </ol>
      </div>

      <footer className="timeline-summary two">
        <div>
          <ItineraryArt name="duration" />
          <span className="timeline-summary-label">
          <span>총 이동 시간</span>
          <b>{formatMinutes(totalTravelMinutes(day))}</b>
          </span>
        </div>
        <div>
          <ItineraryArt name="pin" />
          <span className="timeline-summary-label">
          <span>방문 장소</span>
          <b>{day.stops.length}곳</b>
          </span>
        </div>
      </footer>
    </section>
  );
}
