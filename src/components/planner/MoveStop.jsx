import { useState } from "react";
export default function MoveStop({days,current,busy,onMove,manual}) {
  const targets=days.filter(d=>d.dayNumber!==current.dayNumber);
  const [target,setTarget]=useState(null);
  const [position,setPosition]=useState(null);
  const day=targets.find(d=>d.dayNumber===target)||targets[0];
  if(!day)return null;
  return <section className="move-stop" aria-label="다른 날로 옮기기"><h4>다른 날로 옮기기</h4>
    {!manual && current.stops.length===1?<p>하루에 일정이 하나는 있어야 해요.</p>:<fieldset disabled={busy}>
      <label>날짜<select value={day.dayNumber} onChange={e=>{setTarget(Number(e.target.value));setPosition(null);}}>{targets.map(d=><option key={d.dayNumber} value={d.dayNumber}>DAY {d.dayNumber} · {d.date}</option>)}</select></label>
      <label>넣을 위치<select value={position??day.stops.length} onChange={e=>setPosition(Number(e.target.value))}>{day.stops.map((s,i)=><option key={s.id} value={i}>{s.nameKo||s.name} 앞</option>)}<option value={day.stops.length}>맨 뒤</option></select></label>
      <button type="button" onClick={()=>onMove(day.dayNumber,position??day.stops.length)}>옮기기</button>
    </fieldset>}</section>;
}
