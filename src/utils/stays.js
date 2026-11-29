const extraPairs = ["YOKOHAMA HAKONE","KOBE NARA","NAGOYA KANAZAWA","KANAZAWA TAKAYAMA","OSAKA NAGOYA","KYOTO NAGOYA","KYOTO KANAZAWA","OSAKA HIROSHIMA","KOBE HIROSHIMA","HIROSHIMA FUKUOKA","TOKYO NAGOYA"];
export function canMove(from,to,regions) {
  if (!from || from===to) return true;
  const cities=regions.flatMap(r=>r.cities);
  return extraPairs.includes(from+" "+to)||extraPairs.includes(to+" "+from)||(regions.some(r=>[from,to].every(code=>r.cities.some(c=>c.code===code))) && [from,to].some((code,i)=>cities.find(c=>c.code===code)?.dayTrips?.some(d=>d.city===[to,from][i])));
}
export function normalizedStays(stays=[]) {
  return (stays??[]).map(s=>({city:s.city??"",name:s.name??"",address:s.address||null,checkIn:s.checkIn,checkOut:s.checkOut,dayTripCities:(s.dayTripCities??[]).map(d=>d.city??d)}));
}
export function stayOnDay(stays,date) {
  if (!stays?.length || !date) return null;
  return stays.find(s=>date>=s.checkIn && date<s.checkOut) || (date===stays?.at(-1)?.checkOut?stays?.at(-1):null);
}


export function validateStays(stays, regions, start, end) {
  if (!stays?.length) return;
  const regionFor = city => regions.find(r => r.cities.some(c => c.code === city));
  let crossings = 0;
  for (const [i, stay] of stays.entries()) {
    const region = regionFor(stay.city);
    if (!region) throw new Error("숙소 도시를 골라주세요.");
    if (!stay.checkIn || !stay.checkOut || stay.checkIn >= stay.checkOut ||
        stay.checkIn !== (i ? stays[i-1].checkOut : start)) {
      throw new Error("숙소마다 한 박 이상 머물고 체크인·체크아웃 날짜가 이어지게 골라주세요.");
    }
    const options = region.cities.find(c=>c.code===stay.city).dayTrips ?? [];
    if (stay.dayTripCities.some(code=>!options.some(d=>d.city===code))) throw new Error("숙소에서 갈 수 있는 당일치기 도시를 골라주세요.");
    if (!i) continue;
    if (!canMove(stays[i-1].city, stay.city, regions)) throw new Error("두 숙소 사이에 제공되는 이동 경로가 없어요.");
    if (regionFor(stays[i-1].city) !== region) crossings++;
  }
  if (stays.at(-1).checkOut !== end) throw new Error("마지막 체크아웃은 여행 종료일이어야 해요.");
  if (crossings > 1 || (crossings && Date.parse(end)-Date.parse(start)<3*86400000)) {
    throw new Error("권역 사이 이동은 4일 이상 여행에서 한 번만 할 수 있어요.");
  }
}
