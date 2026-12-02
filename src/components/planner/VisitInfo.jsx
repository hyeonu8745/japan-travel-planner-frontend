import { externalUrl } from "../../utils/travelPresentation";
export function OutsideLink({url,children,className}) {
  const href=externalUrl(url) || (typeof url === "string" && /^[a-z0-9.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(url) ? externalUrl("https://"+url) : null);
  return href && <a className={className} href={href} target="_blank" rel="noopener noreferrer">{children} ↗</a>;
}
export default function VisitInfo({info}) {
  if(!info)return null;
  const levels={REQUIRED:"예약 필수",RECOMMENDED:"예약 권장",SOMETIMES:"때때로 예약 필요"};
  const rows=[["운영 상태",info.status],["운영 시간",info.hours],["휴관일",info.closedDays],["입장료",info.fee],["예약 안내",info.reservation],
    ["야경",({ILLUMINATION:"일루미네이션",VIEWPOINT:"전망대"})[info.night?.kind]||info.night?.kind],["야간 운영",info.night?.hours],["야간 요금",info.night?.fee],["야간 휴무",info.night?.closed]].filter(([,v])=>v);
  if(!rows.length&&!levels[info.reservationLevel]&&!info.url&&!info.night?.url)return null;
  return <section className="visit-info"><h3>방문 정보</h3>{levels[info.reservationLevel] && <strong data-level={info.reservationLevel}>{levels[info.reservationLevel]}</strong>}
    <dl>{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <OutsideLink url={info.url}>공식 사이트</OutsideLink> <OutsideLink url={info.night?.url}>야간 운영 사이트</OutsideLink></section>;
}
