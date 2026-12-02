import { useState } from "react";
import { placeKinds } from "../../utils/tripOptions";
import PlaceSearch from "../PlaceSearch";
import { resolvePlace } from "../../api/places";
export default function DirectPlace({ tripId, stopType, busy, onSave }) {
  const fixedKind = stopType && (["LUNCH","DINNER"].includes(stopType) ? "RESTAURANT" : stopType);
  const [filter,setFilter] = useState("");
  const [url,setUrl] = useState("");
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  const [choice,setChoice] = useState(null);
  const [kind,setKind] = useState(fixedKind || "ATTRACTION");
  const [meal,setMeal] = useState(stopType || "LUNCH");
  const [minutes,setMinutes] = useState("");
  function pick(place,check) {
    if (!place) return;
    setChoice({place, check}); setKind(fixedKind || check?.kind || place.type); setMinutes(""); setError("");
  }
  async function lookup() {
    setPending(true); setChoice(null); setError("");
    try { const {place,check} = await resolvePlace(tripId,url); pick(place,check); }
    catch(err){setError(err.message);} finally {setPending(false);}
  }
  return <section className="direct-place" aria-label="직접 찾기"><h4>직접 찾기</h4><fieldset disabled={pending || busy}>
    {!fixedKind && <label>검색 범위<select value={filter} onChange={e=>{setFilter(e.target.value);setChoice(null);}}><option value="">모든 장소</option>{Object.entries(placeKinds).map(([key,text])=><option key={key} value={key}>{text}</option>)}</select></label>}
    <PlaceSearch tripId={tripId} type={fixedKind || filter} onPick={pick} onInputChange={()=>setChoice(null)}/>
    <div className="direct-link-row"><label>구글 지도 공유 링크<input value={url} onChange={e=>{setUrl(e.target.value);setChoice(null);}}/></label>
    <button type="button" disabled={!url.trim()} onClick={lookup}>{pending ? "확인 중…" : "링크 확인"}</button></div>
    {error && <p role="alert">{error}</p>}
    {choice && <div className="direct-selection"><strong>{choice.place.nameKo || choice.place.name}</strong> <button type="button" className="direct-reselect" onClick={()=>setChoice(null)}>다시 고르기</button>
    {choice.check?.blocks?.map(t=><p role="alert" key={t}>{t}</p>)}{choice.check?.warnings?.map(t=><p className="notice-yellow" key={t}>{t}</p>)}
    {fixedKind && choice.place.source==="OUR_DATA" && choice.place.type!==fixedKind && <p role="alert">이 자리의 종류와 같은 장소를 골라주세요.</p>}
    {choice.check?.allowed !== false && !(fixedKind && choice.place.source==="OUR_DATA" && choice.place.type!==fixedKind) && <form onSubmit={e=>{e.preventDefault();onSave({source:choice.place.source,kind,id:choice.place.source === "OUR_DATA" ? choice.place.id : null,placeId:choice.place.source === "GOOGLE" ? choice.place.placeId : null,stopType:kind==="RESTAURANT"?meal:kind==="CAFE"?"CAFE":null,stayMinutes:minutes?Number(minutes):null});}}>
      <label>종류<select disabled={!!fixedKind || choice.place.source==="OUR_DATA"} value={kind} onChange={e=>setKind(e.target.value)}>{Object.entries(placeKinds).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
      {kind==="RESTAURANT" && <label>끼니<select disabled={!!stopType} value={meal} onChange={e=>setMeal(e.target.value)}><option value="LUNCH">점심</option><option value="DINNER">저녁</option></select></label>}
      <label>머무는 시간 (분)<input type="number" min="10" max="600" placeholder="기본 시간" value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>
      <button>{stopType?"이 장소로 바꾸기":"일정에 넣기"}</button>
    </form>}</div>}</fieldset></section>;
}
