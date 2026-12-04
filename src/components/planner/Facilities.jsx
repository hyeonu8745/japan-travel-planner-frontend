import {useCallback,useEffect,useState} from "react";
import {apiRequest} from "../../api/client";
import useTripResource from "../../hooks/useTripResource";

const types = {CONVENIENCE:"편의점", ATM:"ATM", LOCKER:"코인로커", EXCHANGE:"환전소", INFO:"관광 안내소", PUBLIC_BATH:"온천·목욕탕", TOILETS:"화장실", ELEVATORS:"엘리베이터"};
const empty = [];
const hasPosition = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);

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

function bindFacilityWheel(strip) {
  if (!strip) return;
  function scrollButtons(event) {
    if (event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    event.stopPropagation();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientWidth : 1;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    strip.scrollLeft += delta * unit;
  }
  strip.addEventListener("wheel", scrollButtons, {passive: false});
  return () => strip.removeEventListener("wheel", scrollButtons);
}

function FacilityOrigin({selected, stay, first, type, setType, onPins}) {
  const [useStay, setUseStay] = useState(false);
  const place = hasPosition(selected) ? selected : null;
  const hotel = hasPosition(stay) ? stay : null;
  const center = (useStay && hotel) || place || hotel || first;
  const name = point => point.nameKo || point.name;
  return <>
    {center && <>
      <div ref={bindFacilityWheel} className="facility-types" role="group" aria-label={`${name(center) || "기준 위치"} 주변 편의시설`}>
        {Object.entries(types).map(([key,label]) =>
          <button key={key} type="button" title={`${name(center) || "기준 위치"} 주변 ${label}`} aria-pressed={type===key} onClick={() => setType(type===key ? "" : key)}>{label}</button>)}
        {hotel && place && <button type="button" className="facility-origin-switch"
          title="편의시설 검색 기준 바꾸기" onClick={() => setUseStay(!useStay)}>
          기준 · {useStay ? "숙소" : name(place) || "선택한 장소"}
        </button>}
      </div>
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
