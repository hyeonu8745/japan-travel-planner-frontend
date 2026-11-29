import {useCallback,useState} from "react";
import {apiRequest} from "../api/client";
import PublicHeader from "../components/PublicHeader";
import useTripResource from "../hooks/useTripResource";
import useRegions from "../hooks/useRegions";
import "../styles/admin.css";

const tabs=["사용량·비용","상한 사용","비용 정책","교통 경로","꼭 가는 곳","고친 기록"];
const labels={date:"날짜",kind:"종류",calls:"호출",costUsd:"예상 비용($)",units:"단위",limitHits:"상한 도달",feature:"기능",nickname:"닉네임",email:"이메일",trips:"여행",aiCostUsd:"AI 비용($)",googleCostUsd:"Google 비용($)",label:"항목",name:"이름",used:"사용",limit:"상한",status:"상태",hits:"횟수",users:"사용자",at:"시각",value:"현재 값",defaultValue:"기본값",cityALabel:"출발 도시",cityBLabel:"도착 도시",stationA:"출발역",stationB:"도착역",minutes:"분",fareYen:"운임(엔)",verified:"검증",baseMinutes:"기본 시간",baseFareYen:"기본 운임",baseLabel:"기본 설명",baseVerified:"기본 검증",reviewCount:"리뷰 수",popularity:"인기도",overridden:"수정",note:"메모",nameKo:"한국어 이름",cityLabel:"도시",mustSee:"꼭 가는 곳",rating:"평점",adminName:"관리자",action:"작업",target:"대상",before:"이전",after:"이후",createdAt:"변경 시각"};
const terms={"(서버 작업)":"서버 작업","ItineraryController.generate":"일정 만들기","RestaurantController.details":"식당 상세",AI_TEXT:"AI 글",AI_IMAGE:"AI 그림",GOOGLE_DETAILS:"장소 상세",GOOGLE_PHOTO:"사진",GOOGLE_TEXT_SEARCH:"장소 검색",GOOGLE_TEXT_SEARCH_RATING:"검색(평점)",GOOGLE_BASIC:"장소 기본 정보",GOOGLE_GEOCODE:"주소 좌표",GOOGLE_ROUTES:"길찾기",LINK_LOOKUP:"링크 찾기",LIMIT_HIT:"상한 도달",OVER:"상한 초과",AT:"다 씀",NEAR:"80% 이상",DAY_TRIP:"당일치기",MOVE:"숙소 이동",LIMIT_CHANGE:"상한 변경",ROUTE_CHANGE:"경로 변경",ROUTE_RESET:"경로 초기화",MUST_SEE_ADD:"대표 명소 추가",MUST_SEE_REMOVE:"대표 명소 해제"};
const cell=v=>v==null?"—":typeof v==="object"?JSON.stringify(v):typeof v==="boolean"?(v?"예":"아니요"):terms[v]??String(v);
const request=(path,options)=>apiRequest("/api/admin/"+path,options);
function Table({rows=[],columns,action}) {
  if(!rows.length)return <p>표시할 기록이 없어요.</p>;
  return <div className="admin-scroll"><table><thead><tr>{columns.map(k=><th key={k}>{labels[k]||k}</th>)}{action && <th>변경</th>}</tr></thead><tbody>{rows.map((r,i)=><tr key={i} data-status={r.status}>{columns.map(k=><td key={k}>{k==="feature" && r[k]?.startsWith("ChatController.") ? "채팅 · "+r[k] : k.startsWith("base") && !r.overridden ? "—" : k==="verified" ? (r[k]?"확인 완료":<mark>확인 필요</mark>) : k==="overridden" ? (r[k]?"고침":"기본") : cell(r[k])}</td>)}{action && <td>{action(r)}</td>}</tr>)}</tbody></table></div>;
}
function Editor({row,tab,onClose,onSaved}) {
  const [preview,setPreview]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const route=tab===3,policy=tab===2;
  const path=policy?"policy/limits/"+row.key:route?`routes/${row.kind}/${row.code}`:`attractions/${row.id}/must-see`;
  async function submit(e) {
    e.preventDefault();
    const values=new FormData(e.currentTarget);
    const reset=e.nativeEvent.submitter?.value==="reset";
    const body=preview?.body ?? (policy?{value:reset?null:Number(values.get("value"))}:route?reset?{reset:true}:{minutes:Number(values.get("minutes")),fareYen:Number(values.get("fareYen")),label:values.get("label")||null,verified:values.has("verified"),note:values.get("note")||null}:{mustSee:!row.mustSee});
    setBusy(true);setError("");
    try {
      const data=await request(path,{method:"PUT",body:{...body,apply:Boolean(preview)}});
      if(preview)onSaved();else setPreview({data,body});
    }catch(err){setError(err.message);}finally{setBusy(false);}
  }
  return <form className="admin-editor" onSubmit={submit}><h3>{row.label||row.nameKo||row.name||row.code}</h3>
    {preview?<><p>변경 내용을 확인하세요.</p>{Object.entries(preview.data).filter(([k])=>["before","after","affectedToday","cityMustSeeBefore","cityMustSeeAfter"].includes(k)).map(([k,v])=><p key={k}>{({affectedToday:"오늘 영향받는 사용자·여행",cityMustSeeBefore:"도시 대표 명소 변경 전",cityMustSeeAfter:"변경 후"})[k]||labels[k]} · {cell(v)}</p>)}</>:
    policy?<label>상한 <input type="number" name="value" required min={row.min} max={row.max} defaultValue={row.value}/></label>:route?<>{[["minutes",5,600],["fareYen",0,50000]].map(([k,min,max])=><label key={k}>{labels[k]} <input required name={k} type="number" min={min} max={max} defaultValue={row[k]}/></label>)}<label>노선 설명 <input name="label" defaultValue={row.label}/></label><label>확인 메모 <input name="note" defaultValue={row.note}/></label><label><input type="checkbox" name="verified" defaultChecked={row.verified}/> 확인 완료</label></>:<p>대표 명소 {row.mustSee?"해제":"지정"}</p>}
    {error && <p role="alert">{error}</p>}<button disabled={busy}>{preview?"확인하고 적용":"미리보기"}</button>{!preview && (policy||route) && <button value="reset" formNoValidate disabled={busy}>기본값 복원 미리보기</button>}<button type="button" disabled={busy} onClick={onClose}>닫기</button></form>;
}
function Dashboard() {
  const [tab,setTab]=useState(0),[query,setQuery]=useState(""),[editor,setEditor]=useState(null);
  const {regions}=useRegions(tab===4);
  const load=useCallback(async options=>{
    const get=(path)=>request(path+(query?"?"+query:""),options);
    if(tab===0)return Promise.all([get("usage/daily"),get("usage/features"),request("usage/users?limit=30&"+query,options)]);
    return get(["","usage/limits","policy","routes","attractions","audit"][tab]);
  },[tab,query]);
  const resource=useTripResource(tab,load,true), d=resource.data;
  const edit=r=><button onClick={()=>setEditor(r)}>변경</button>;
  return <main className="admin-page"><aside aria-label="관리 메뉴"><strong>타비 관리자</strong>{tabs.map((t,i)=><button key={t} aria-pressed={i===tab} onClick={()=>{setTab(i);setQuery("");setEditor(null);}}>{t}</button>)}</aside>
    <section><h1>{tabs[tab]}</h1>{(tab<=1||tab===4) && <form key={tab} onSubmit={e=>{e.preventDefault();setQuery(new URLSearchParams([...new FormData(e.currentTarget)].filter(([,v])=>v)).toString());}}>
    {tab===4?<><select aria-label="도시" name="city"><option value="">전체 도시</option>{regions.flatMap(r=>r.cities||[]).map(c=><option key={c.code} value={c.code}>{c.label}</option>)}</select><input name="q" aria-label="장소 검색" placeholder="장소 이름"/><label><input type="checkbox" name="mustSee" value="true"/>꼭 가는 곳만</label></>:<><label>시작일 <input type="date" name="from"/></label><label>종료일 <input name="to" type="date"/></label></>}<button>조회</button></form>}
    {resource.loading && <p>불러오는 중…</p>}{resource.error && <p role="alert">{resource.error} <button onClick={resource.reload}>다시 시도</button></p>}
    {d && (tab===0?<><h2>기간 예상 비용 ${d[0].totalCostUsd}</h2>{d[0].days.map(r=><div key={r.date}>{r.date} <meter aria-label={r.date+" 예상 비용"} value={r.costUsd} min="0" max={Math.max(0.01,...d[0].days.map(v=>v.costUsd))}/> ${r.costUsd}</div>)}<Table rows={d[0].days} columns={["date","calls","costUsd","limitHits"]}/><Table rows={d[0].rows} columns={["date","kind","calls","units","costUsd"]}/><h2>기능별</h2><Table rows={d[1]} columns={["feature","kind","calls","costUsd"]}/><h2>사용자별</h2><Table rows={d[2]} columns={["nickname","email","trips","calls","aiCostUsd","googleCostUsd","costUsd","limitHits"]}/></>:
    tab===1?<><h2>오늘 상한 사용</h2><Table rows={d.today} columns={["label","name","used","limit","status"]}/><h2>기간 집계</h2><Table rows={d.counts} columns={["label","hits","users"]}/><h2>최근 기록</h2><Table rows={d.recent} columns={["at","nickname","tripId","feature","key"]}/></>:
    tab===2?<><Table rows={d.limits} columns={["label","value","defaultValue","overridden"]} action={r=>r.editable&&edit(r)}/><h2>단가 (USD)</h2>{[d.prices,d.aiPrices].map((prices,i)=><Table key={i} rows={Object.entries(prices||{}).map(([kind,value])=>({kind,value}))} columns={["kind","value"]}/>)}</>:
    tab===3?<><p>변경 사항은 새로 만드는 일정과 교통비부터 반영돼요.</p><Table rows={d} columns={["kind","cityALabel","stationA","cityBLabel","stationB","minutes","fareYen","label","verified","overridden","baseMinutes","baseFareYen","baseLabel","baseVerified","note"]} action={edit}/></>:
    tab===4?<><p>대표 명소 변경은 새로 만드는 일정부터 반영돼요.</p><Table rows={d} columns={["cityLabel","nameKo","name","mustSee","popularity","rating","reviewCount"]} action={edit}/></>:<Table rows={d} columns={["createdAt","adminName","action","target","before","after"]}/>)}
    {editor && <Editor key={editor.key||editor.code||editor.id} row={editor} tab={tab} onClose={()=>setEditor(null)} onSaved={()=>{setEditor(null);resource.reload();}}/>}</section></main>;
}
const me=options=>request("me",options);
export default function AdminPage(){
  const auth=useTripResource("me",me,true);
  return <><PublicHeader/>{auth.data?.admin?<Dashboard/>:<p role="status">{auth.error||(auth.loading?"권한 확인 중…":"관리자 권한이 필요해요.")}</p>}</>;
}
