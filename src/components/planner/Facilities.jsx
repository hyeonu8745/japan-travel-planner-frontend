import {useCallback,useEffect,useState} from "react";
import {apiRequest} from "../../api/client";
import useTripResource from "../../hooks/useTripResource";
import {OutsideLink} from "./VisitInfo";

const types = {CONVENIENCE:"편의점", ATM:"ATM", LOCKER:"코인로커", EXCHANGE:"환전소", INFO:"관광 안내소", PUBLIC_BATH:"온천·목욕탕", TOILETS:"화장실", ELEVATORS:"엘리베이터"};
const empty = [];
const hasPosition = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);

function FacilityList({items, onPins}) {
  if (!items?.length) return null;
  return <ul className="locker-list">{items.map(p => <li key={p.id}>
    <button type="button" onClick={() => onPins([p])}>{p.name || p.typeLabel}{p.distanceMeters != null && ` · ${p.distanceMeters}m`}</button>
    {p.paid != null && <small>{p.paid ? "유료" : "무료"}</small>}
    {p.openingHours && <small>{p.openingHours}</small>}
    <OutsideLink url={p.mapsUrl}>지도</OutsideLink>
  </li>)}</ul>;
}

export function LuggageNotes({notes, onPins}) {
  if (!notes.length) return null;
  return <div className="facility-guide">{notes.map(n => <section key={n.kind}>
    <h4>{{ARRIVAL:"도착일 짐 보관", MOVE:"숙소 이동일 짐 보관", DEPARTURE:"출발일 짐 보관"}[n.kind] || "짐 보관 안내"}</h4>
    <p>{n.note}</p>
    {(!!n.lockers?.length || !!n.stationLockers?.length) && <details>
      <summary>주변 코인로커</summary>
      {!!n.lockers?.length && <><strong>숙소 주변</strong><FacilityList items={n.lockers} onPins={onPins}/></>}
      {!!n.stationLockers?.length && <><strong>{n.station?.name || "역"} 주변</strong><FacilityList items={n.stationLockers} onPins={onPins}/></>}
    </details>}
  </section>)}</div>;
}

function FacilityResults({center, type, onPins}) {
  const [radius, setRadius] = useState(1000);
  const lat = center?.lat, lng = center?.lng;
  const load = useCallback(options => apiRequest(
    `/api/facilities?lat=${lat}&lng=${lng}&types=${type}&radius=${radius}&limit=10`, options
  ), [lat, lng, type, radius]);
  const nearby = useTripResource(type, load, Boolean(type && center));
  const items = nearby.data ?? empty;
  useEffect(() => { onPins(items); }, [items, onPins]);

  if (!type || !center) return null;
  if (nearby.loading) return <small role="status">주변 시설을 찾고 있어요…</small>;
  if (nearby.error) return <small role="status">{nearby.error} <button type="button" onClick={nearby.reload}>다시 찾기</button></small>;
  if (items.length) return null;
  return radius === 1000
    ? <button type="button" onClick={() => setRadius(2000)}>1km 안에 없어요 · 2km로 넓혀 보기</button>
    : <small role="status">2km 안에 등록된 {types[type]} 시설이 없어요.</small>;
}

function FacilityOrigin({selected, stay, first, type, setType, onPins}) {
  const [useStay, setUseStay] = useState(false);
  const place = hasPosition(selected) ? selected : null;
  const hotel = hasPosition(stay) ? stay : null;
  const center = (useStay && hotel) || place || hotel || first;
  const name = point => point.nameKo || point.name;
  return <>
    {center && <>
      <div className="facility-origin" role="group" aria-label="편의시설 기준 위치">
        <b>기준</b>
        {hotel && place ? <>
          <button type="button" aria-pressed={useStay} onClick={() => setUseStay(true)}>숙소</button>
          <button type="button" aria-pressed={!useStay} onClick={() => setUseStay(false)}>{name(place) || "선택한 장소"}</button>
        </> : <span>{center === hotel ? "숙소" : place ? "선택한 장소" : "첫 장소"}</span>}
      </div>
      <small className="facility-center-name">{name(center)}</small>
      <div className="facility-types">{Object.entries(types).map(([key,label]) =>
        <button key={key} type="button" aria-pressed={type===key} onClick={() => setType(type===key ? "" : key)}>{label}</button>)}</div>
    </>}
    <FacilityResults key={`${center?.lat}:${center?.lng}:${type}`} center={center} type={type} onPins={onPins}/>
  </>;
}

export default function Facilities({day, selected, stay, onPins, error, retry}) {
  const [type,setType] = useState("");
  const first = day?.stops?.find(hasPosition);
  return <div className="map-facilities" aria-label="주변 편의 시설">
    <FacilityOrigin key={`${selected?.order}:${selected?.id}:${selected?.lat}:${selected?.lng}`}
      selected={selected} stay={stay} first={first} type={type} setType={setType} onPins={onPins}/>
    {error && <p role="status">{error} <button onClick={retry}>숙소 다시 불러오기</button></p>}
  </div>;
}
