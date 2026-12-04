import { useCallback, useState } from "react";
import { getMustSee, getVisited } from "../api/places";
import useTripResource from "../hooks/useTripResource";
import PlaceSearch, { PlaceChoice } from "./PlaceSearch";

import "../styles/travelDisclosure.css";

export function Choices({ label, options, value, onChange }) {
  return <fieldset className="taste-choices"><legend>{label}</legend>{options.map(([key,text])=><button type="button" key={String(key)} aria-pressed={value===key} onClick={()=>onChange(key)}>{text}</button>)}</fieldset>;
}
function Visited({ cities, ids, onChange, tripId }) {
  const cityList=cities.filter(Boolean).join(",");
  const [initialIds]=useState(()=>ids.join(","));
  const [added,setAdded]=useState([]);
  const must=useCallback(options=>getMustSee(cityList,options),[cityList]);
  const saved=useCallback(options=>getVisited(initialIds,options),[initialIds]);
  const candidates=useTripResource(cityList,must,!!cityList);
  const previous=useTripResource(initialIds,saved,!!initialIds);
  const places=new Map([...previous.data??[],...candidates.data??[],...added].map(p=>[p.id,p]));
  function toggle(id) {
    if(ids.includes(id)) onChange(ids.filter(v=>v!==id));
    else if(ids.length<50) onChange([...ids,id]);
  }
  return <section><h4>다녀온 곳 빼기 ({ids.length}/50)</h4>
    {[candidates,previous].map((r,i)=>r.error && <button key={i} type="button" onClick={r.reload}>{r.error} · 다시 시도</button>)}
    <div className="visited-grid">{[...places.values()].map(p=><PlaceChoice key={p.id} place={p} pressed={ids.includes(p.id)} disabled={!ids.includes(p.id)&&ids.length>=50} onClick={()=>toggle(p.id)}/>)}</div>
    {tripId && <PlaceSearch tripId={tripId} type="ATTRACTION" visited onPick={p=>{setAdded(prev=>[...prev.filter(item=>item.id!==p.id),p]);if(!ids.includes(p.id))toggle(p.id);}}/>}</section>;
}
export default function TasteFields({ values, updateTaste, tripId, children, disabled }) {
  const t=values.taste;
  const [expanded,setExpanded]=useState(false);
  const pick=(field,label,options,value=t[field])=><Choices label={label} options={options} value={value} onChange={v=>updateTaste(field,v)}/>;
  return <fieldset className="taste-fields" disabled={disabled}>
    {pick("companion","누구와 함께 가나요?",[[null,"선택 안 함"],["SOLO","혼자"],["FRIENDS","친구"],["COUPLE","연인"],["KIDS","아이 동반"],["PARENTS","부모님"]])}
    {children}
    {pick("style","여행 스타일",[["FAMOUS","대표 명소 위주"],["BALANCED","반반"],["HIDDEN","덜 알려진 곳"]])}
    <details onToggle={e=>setExpanded(e.currentTarget.open)}><summary className="travel-disclosure-button">{expanded ? "상세 조건 접기" : "더 자세히"}</summary>
    {pick("dayStart","하루 시작",[["EARLY","8:30"],["NORMAL","9:30"],["LATE","11:00"]])}
    {pick("nightOut","밤에는",[[null,"관심사에 따라"+(values.interests.includes("NIGHT_VIEW")?" · 야경까지":"")],[true,"야경까지"],[false,"저녁 먹고 숙소로"]])}
    <fieldset><legend>피하고 싶은 것</legend>{[["STAIRS","계단·오르막"],["LONG_WALK","오래 걷기"],["PRICEY_FEE","2,000엔 넘는 입장료"]].map(([k,l])=><label key={k}><input type="checkbox" checked={t.avoids.includes(k)} onChange={()=>updateTaste("avoids",t.avoids.includes(k)?t.avoids.filter(v=>v!==k):[...t.avoids,k])}/>{l}</label>)}</fieldset>
    {expanded && <Visited cities={[...new Set([values.baseCity,...values.dayTripCities,...values.stays.flatMap(s=>[s.city,...s.dayTripCities])])]} ids={t.visitedAttractionIds} onChange={v=>updateTaste("visitedAttractionIds",v)} tripId={tripId}/>}
    <div className="taste-dining-options">
    {pick("foodStyle","음식 스타일",[["ANY","상관없음"],["FAMOUS","유명 맛집"],["VALUE","가성비"]])}
    {pick("drinks","음주",[[null,"상관없음"],[true,"술 좋아요"],[false,"술 안 마셔요"]])}
    </div>
    <div className="taste-dining-checks">
    {[["cafeBreak","오후 쉬는 시간 카페 넣기"],["smokeFree","흡연석 있는 가게 피하기"],["koreanMenu","한국어 메뉴 있는 가게 우선"]].map(([k,l])=><label key={k}><input type="checkbox" checked={t[k]} onChange={e=>updateTaste(k,e.target.checked)}/>{l}</label>)}
    </div>
    <div className="taste-food-inputs">
    {[["foodLikes","좋아하는 음식"],["foodAvoids","피하는 음식"]].map(([k,l])=><label key={k}>{l}<input maxLength={300} value={t[k]??""} onChange={e=>updateTaste(k,e.target.value||null)}/></label>)}
    </div>
    </details></fieldset>;
}
