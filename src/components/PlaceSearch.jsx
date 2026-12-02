import { useCallback, useEffect, useState } from "react";
import useTripResource from "../hooks/useTripResource";
import { searchPlaces } from "../api/places";
import { externalUrl } from "../utils/travelPresentation";

const categories = { SHOPPING: "쇼핑", CASTLE: "성", MUSEUM: "박물관", PARK: "공원", VIEW: "전망대", SHRINE: "신사", ATTRACTION: "관광지", ZOO: "동물원", AQUARIUM: "수족관", ONSEN: "온천", TEMPLE: "사찰", THEME: "테마파크" };
export function PlaceChoice({ place, onClick, pressed, disabled }) {
  const photo = externalUrl(place.photo?.url || place.photo);
  return <button type="button" className="place-choice" aria-pressed={pressed} disabled={disabled} onClick={onClick}>
    {photo && <img src={photo} alt="" loading="lazy"/>}
    <span><b>{place.nameKo || place.name}</b> {place.mustSee && <small>대표 명소</small>}
      {place.nameKo && <small>{place.name}</small>}
      <small>{[place.cityLabel, categories[place.category] || place.category, place.address, place.budgetLunch && "점심 "+place.budgetLunch, place.budgetDinner && "저녁 "+place.budgetDinner, place.closedDays && "휴무 "+place.closedDays, place.station, place.rating != null && (place.type === "ATTRACTION" ? "Google 평점 " : "평점 ")+place.rating].filter(Boolean).join(" · ")}</small>
    </span></button>;
}
export default function PlaceSearch({ tripId, type, onPick, onInputChange, visited = false }) {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 250);
    return () => clearTimeout(timer);
  }, [input]);
  const load = useCallback(options => searchPlaces(tripId, query, type, options), [tripId, query, type]);
  const enabled = !!query && input.trim() === query;
  const result = useTripResource(query, load, enabled);
  return <div className="place-search" data-searching={!!input.trim()}><label>장소 이름 검색<input type="search" value={input} onChange={e => {setInput(e.target.value); onInputChange?.();}} placeholder="한국어·일본어·영어 이름"/></label>
    {enabled && result.loading && <small role="status">장소를 찾고 있어요…</small>}
    {result.error && <p role="alert">{result.error}</p>}
    {result.data?.length === 0 && <p>{visited ? "일치하는 관광지가 없어요." : "우리 목록에 없는 곳이에요. 구글 지도에서 장소를 열어 공유 → 링크 복사 후 붙여 주세요."}</p>}
    {enabled && !!result.data?.length && <div className="place-search-results">{result.data.map(p => <PlaceChoice key={p.type+p.id} place={p} onClick={() => onPick(p)}/>)}</div>}
  </div>;
}
