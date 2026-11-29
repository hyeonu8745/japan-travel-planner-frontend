import test from "node:test";
import assert from "node:assert/strict";
import { tripFormValues, requiresRegeneration } from "../src/utils/tripEditing.js";
import { canMove, stayOnDay, validateStays } from "../src/utils/stays.js";
import { validateDestination } from "../src/utils/regionSelection.js";
import { daySummary } from "../src/utils/daySummary.js";

const regions=[
  {code:"KANSAI",airports:[{code:"KIX"}],cities:[{code:"OSAKA",dayTrips:[{city:"NARA"}]},{code:"NARA"}]},
  {code:"HIROSHIMA",airports:[{code:"HIJ"}],cities:[{code:"HIROSHIMA"}]},
];
const trip={region:"KANSAI",baseCity:"OSAKA",startDate:"2026-12-07",endDate:"2026-12-12",arrivalAirport:"KIX",departureAirport:"HIJ",stays:[
  {city:"OSAKA",cityLabel:"오사카",name:"호텔 A",checkIn:"2026-12-07",checkOut:"2026-12-10",dayTripCities:[{city:"NARA",minutes:40}]},
  {city:"HIROSHIMA",name:"호텔 B",checkIn:"2026-12-10",checkOut:"2026-12-12",moveIn:{fareYen:9890}}
]};
test("round-trip conditions exclude stay metadata and distinguish route-only and taste changes",()=>{
  const form=tripFormValues(trip);
  assert.deepEqual(form.stays[0].dayTripCities,["NARA"]);
  assert.equal(form.stays[1].moveIn,undefined);
  assert.equal(requiresRegeneration(trip,{...form,transitPreference:"BUS"}),false);
  assert.equal(requiresRegeneration(trip,{...form,taste:{...form.taste,cafeBreak:false}}),true);
  assert.equal(requiresRegeneration(trip,{...form,stays:[]}),true);
  assert.equal(tripFormValues().taste.nightOut,null);
});
test("changing hotels uses the new city on transfer day and its departure airport",()=>{
  const v=tripFormValues(trip);
  validateDestination(v,regions);
  validateStays(v.stays,regions,v.startDate,v.endDate);
  assert.equal(stayOnDay(v.stays,"2026-12-10").city,"HIROSHIMA");
  assert.equal(stayOnDay(v.stays,v.endDate).city,"HIROSHIMA");
  assert.throws(()=>validateDestination({...v,departureAirport:"KIX"},regions));
  assert.equal(canMove("OSAKA","TOKYO",regions),false);
  assert.equal(canMove("NARA","OSAKA",regions),true);
  assert.throws(()=>validateStays([{...v.stays[0],checkOut:v.startDate},v.stays[1]],regions,v.startDate,v.endDate));
});
test("daily budget adds only the current day's hotel transfer",()=>{
  const budget={transport:{days:[{dayNumber:4,minYen:100,maxYen:200}],moves:[{dayNumber:4,fromCityLabel:"오사카",toCityLabel:"히로시마",fareYen:9890}]}};
  assert.deepEqual(daySummary(budget,{dayNumber:4},false,false).total,{minYen:9990,maxYen:10090});
  assert.equal(daySummary(budget,{dayNumber:1},true,false).travel.length,0);
});


test("place lookup and itinerary edits send the server identifiers, role and version intact", async () => {
  const api = await import("../src/api/places.js");
  const { saveAuth, clearAuth } = await import("../src/auth/token.js");
  const originalFetch = globalThis.fetch;
  const calls = [];
  saveAuth({ accessToken:"test-token", userId:1, nickname:"테스트" });
  globalThis.fetch = async (url, options) => {
    calls.push({url:new URL(url,"http://test.local"), ...options});
    return new Response("{}");
  };
  try {
    await api.getMustSee("OSAKA,KYOTO");
    await api.getVisited("12,345");
    await api.searchPlaces(1,"기요미즈","ATTRACTION");
    await api.resolvePlace(1,"공유 https://maps.app.goo.gl/example");
    const place={source:"GOOGLE",kind:"CAFE",placeId:"fixture",id:null,stopType:"CAFE",version:3};
    await api.addPlace(1,2,{...place,position:0});
    await api.editStop(1,42,"replace-place",place);
    await api.editStop(1,42,"move",{dayNumber:3,position:1,version:3});
    await api.editStop(1,42,"transit-route",{key:"Bus 206:難波>天満橋"});
    assert.deepEqual(calls.map(r=>[r.method,r.url.pathname]),[
      ["GET","/api/places/must-see"],["GET","/api/places/attractions"],
      ["GET","/api/trips/1/places/search"],["POST","/api/trips/1/places/from-link"],
      ["POST","/api/trips/1/itinerary/days/2/places"],["POST","/api/trips/1/itinerary/stops/42/replace-place"],
      ["POST","/api/trips/1/itinerary/stops/42/move"],["PUT","/api/trips/1/itinerary/stops/42/transit-route"]
    ]);
    assert.equal(calls[0].url.searchParams.get("cities"),"OSAKA,KYOTO");
    assert.equal(calls[1].url.searchParams.get("ids"),"12,345");
    assert.equal(calls[2].url.searchParams.get("q"),"기요미즈");
    assert.deepEqual(JSON.parse(calls[5].body),place);
    assert.deepEqual(JSON.parse(calls[7].body),{key:"Bus 206:難波>天満橋"});
    assert.ok(calls.every(r=>r.headers.Authorization==="Bearer test-token"));
  } finally { globalThis.fetch=originalFetch; clearAuth(); }
});
