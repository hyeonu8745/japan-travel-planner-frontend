import {useCallback,useEffect,useState} from "react";
import {apiRequest} from "../../api/client";
import useTripResource from "../../hooks/useTripResource";
import {OutsideLink} from "./VisitInfo";

const types = {CONVENIENCE:"편의점", ATM:"ATM", LOCKER:"코인로커", EXCHANGE:"환전소", INFO:"관광 안내소", PUBLIC_BATH:"온천·목욕탕", TOILETS:"화장실", ELEVATORS:"엘리베이터"};
const empty = [];
const hasPosition = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);

function FacilityList({items, onPins}) {
  if (!items?.length) return null;
  return <ul>{items.map(p => <li key={p.id}>
    <button type="button" onClick={() => onPins([p])}>{p.name || p.typeLabel} · {p.distanceMeters}m</button>
    {p.openingHours && <small>{p.openingHours}</small>} {p.paid === true ? "유료" : p.paid === false ? "무료" : ""}
    {" "}<OutsideLink url={p.mapsUrl}>지도 ↗</OutsideLink>
  </li>)}</ul>;
}

export function LuggageNotes({notes, onPins}) {
  if (!notes.length) return null;
  return <div className="facility-guide">{notes.map(n => <details key={n.kind}>
    <summary>🧳 짐 · {n.note}</summary><FacilityList items={n.lockers} onPins={onPins}/>
    {n.stationLockers?.length > 0 && <p>{n.station?.name} 주변</p>}
    <FacilityList items={n.stationLockers} onPins={onPins}/>
  </details>)}</div>;
}

export default function Facilities({day, stay, onPins, error, retry}) {
  const [type,setType] = useState("");
  const center = hasPosition(stay) ? stay : day?.stops?.find(hasPosition);
  const lat = center?.lat, lng = center?.lng;
  const load = useCallback(options => apiRequest(`/api/facilities?lat=${lat}&lng=${lng}&types=${type}&radius=800&limit=5`,options),[lat,lng,type]);
  const nearby = useTripResource(type,load,Boolean(type && center));
  const items = nearby.data || empty;
  useEffect(() => {onPins(items);},[items,onPins]);
  if (!center && !error) return null;
  return <div className="map-facilities" aria-label="주변 편의 시설">
    {center && <div className="facility-types">{Object.entries(types).map(([key,label]) =>
      <button key={key} type="button" aria-pressed={type===key} onClick={()=>setType(type===key?"":key)}>{label}</button>)}</div>}
    {error && <p role="status">{error} <button onClick={retry}>숙소 다시 불러오기</button></p>}
    {type && (nearby.error || (!nearby.loading && !items.length)) && <small role="status">
      {nearby.error ? <button onClick={nearby.reload}>검색 실패 · 다시 찾기</button> : `주변 800m에 등록된 ${types[type]} 시설이 없어요.`}
    </small>}
  </div>;
}
