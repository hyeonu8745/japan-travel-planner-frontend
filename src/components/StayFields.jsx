import { useId } from "react";
import { canMove } from "../utils/stays";
export default function StayFields({values:v,regions,setValues,disabled,saved}) {
  const stays=v.stays, cities=regions.flatMap(r=>r.cities);
  const first={name:v.accommodationName,address:v.accommodationAddress,city:v.baseCity,dayTripCities:v.dayTripCities,checkIn:v.startDate,checkOut:v.endDate};
  const hintId = useId();
  const lastCheckIn = stays.length > 1 ? stays[stays.length - 2].checkOut : v.startDate;
  const nightMs = 86400000;
  function addHint() {
    if (!v.startDate || !v.endDate) return "여행 시작일과 종료일을 입력해 주세요.";
    if (!v.baseCity) return "첫 숙소가 있는 도시를 골라 주세요.";
    if (Date.parse(v.endDate) - Date.parse(v.startDate) < Math.max(2, stays.length + 1) * nightMs)
      return `숙소마다 한 박씩 머물려면 여행 기간이 최소 ${Math.max(2, stays.length + 1)}박이어야 해요.`;
    if (!lastCheckIn || Date.parse(v.endDate) - Date.parse(lastCheckIn) < 2 * nightMs)
      return "마지막 숙소에 두 밤 이상 남도록 앞 숙소의 체크아웃 날짜를 조정해 주세요.";
    return "";
  }
  const hint = addHint();
  function update(next) {setValues(prev=>({...prev,stays:next}));}
  function edit(i,patch){update(stays.map((s,j)=>j===i?{...s,...patch}:s));}
  function add(){
    const list=stays.length?[...stays]:[first];
    const last=list.at(-1);
    const boundary=new Date(Date.parse(lastCheckIn)+nightMs).toISOString().slice(0,10);
    list[list.length-1]={...last,checkOut:boundary};
    update([...list,{name:"",address:null,city:last.city,checkIn:boundary,checkOut:v.endDate,dayTripCities:[]}]);
  }
  return <fieldset className="stay-editor" disabled={disabled}>
    {stays.map((s,i)=>{const city=cities.find(c=>c.code===s.city);
      const move=i>0 && saved?.[i]?.city===s.city && saved?.[i-1]?.city===stays[i-1]?.city?saved[i]?.moveIn:null;
      return <section key={i}><header className="stay-heading"><strong>{i+1}번째 숙소</strong><span>{[city?.label, i === 0 ? v.accommodationName : s.name].filter(Boolean).join(" · ")}</span></header>
      {i>0 && <><label>숙소 도시<select value={s.city} required onChange={e=>edit(i,{city:e.target.value,dayTripCities:[]})}>{cities.filter(c=>canMove(stays[i-1].city,c.code,regions)).map(c=><option key={c.code} value={c.code}>{c.label}</option>)}</select></label>
      <label>숙소 이름<input required maxLength={255} placeholder="예약한 숙소 이름" value={s.name} onChange={e=>edit(i,{name:e.target.value})}/></label>
      <label>숙소 주소<input maxLength={500} placeholder="예약 내역의 일본어 또는 영어 주소" value={s.address||""} onChange={e=>edit(i,{address:e.target.value||null})}/></label>
      {move && <p>{move.fromStation} → {move.toStation} · {move.label} · {move.minutes}분 · {move.verified===false?"운임 확인 중":move.fareYen?.toLocaleString()+"엔"}</p>}
      {Boolean(city?.dayTrips?.length) && <fieldset className="stay-excursions"><legend>이 숙소에서 당일치기</legend>{city.dayTrips.map(d=><label key={d.city}><input type="checkbox" checked={s.dayTripCities.includes(d.city)} disabled={!s.dayTripCities.includes(d.city)&&s.dayTripCities.length>=3} onChange={()=>edit(i,{dayTripCities:s.dayTripCities.includes(d.city)?s.dayTripCities.filter(c=>c!==d.city):[...s.dayTripCities,d.city]})}/>{d.label}</label>)}</fieldset>}</>}
      <p>체크인 {i===0?v.startDate:stays[i-1].checkOut}</p>
      {i===stays.length-1?<p>체크아웃 {v.endDate}</p>:<label>체크아웃<input required type="date" value={s.checkOut} onChange={e=>update(stays.map((item,j)=>j===i?{...item,checkOut:e.target.value}:j===i+1?{...item,checkIn:e.target.value}:item))}/></label>}
      </section>})}
    {stays.length < 3 && <>
      <button type="button" disabled={Boolean(hint)} aria-describedby={hint ? hintId : undefined} onClick={add}>숙소 추가 (최대 3곳)</button>
      {hint && <p id={hintId} aria-live="polite">{hint}</p>}
    </>}
    {stays.length>0 && <button type="button" onClick={()=>update(stays.length===2?[]:stays.slice(0,-1).map((s,i)=>i===stays.length-2?{...s,checkOut:v.endDate}:s))}>마지막 숙소 빼기</button>}
  </fieldset>;
}
