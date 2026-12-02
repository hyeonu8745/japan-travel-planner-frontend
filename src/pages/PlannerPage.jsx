import { PageEntry } from "../components/EntryLoading";

import { addPlace,editStop } from "../api/places";
import { stayOnDay } from "../utils/stays";
import { tasteChanged,tripFormValues } from "../utils/tripEditing";
import { dayTripLabel } from "../utils/regionSelection";
import useTripWeather from "../hooks/useTripWeather";
import WeatherStrip from "../components/planner/WeatherStrip";
import WeatherIcon from "../components/planner/WeatherIcon";
import RainPlanDialog from "../components/planner/RainPlanDialog";
import { applyRainPlan } from "../api/weather";
import { weatherForDay } from "../utils/weatherPresentation";
import "../styles/weatherRain.css";
import { confirmItinerary, allowRestaurantAgain } from "../api/itineraryExtras";
import { HAS_ITINERARY, STATUS_LABELS, statusAfterEdit } from "../utils/tripStatus";
import useTripExtras from "../hooks/useTripExtras";
import BudgetPanel from "../components/planner/BudgetPanel";
import ExcludedRestaurants from "../components/planner/ExcludedRestaurants";
import "../styles/api1012.css";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { getPreferences } from "../api/chat";
import {
  generateItinerary, getItinerary, getRestaurantCandidates, replaceRestaurant,
  getAttractionCandidates, replaceAttraction, getItineraryVersions,
  getItineraryVersion, restoreItineraryVersion, deleteItineraryStop,
  reorderDay, getAttractionInsertionCandidates, addAttraction,
} from "../api/itinerary";
import { getTrip, updateTrip, deleteTrip } from "../api/trips";
import { getUser } from "../auth/token";
import TabiWordmark from "../components/TabiWordmark";
import TripConditionsDialog from "../components/planner/TripConditionsDialog";
import ChatPanel from "../components/planner/ChatPanel";
import { apiRequest } from "../api/client";
import Facilities, { LuggageNotes } from "../components/planner/Facilities";
import useTripResource from "../hooks/useTripResource";
import DayTimeline from "../components/planner/DayTimeline";
import PreferencePanel from "../components/planner/PreferencePanel";
import GeneratingOverlay from "../components/planner/GeneratingOverlay";
import ItineraryMap from "../components/planner/ItineraryMap";
import PlaceDetail from "../components/planner/PlaceDetail";
import RestaurantCandidates from "../components/planner/RestaurantCandidates";
import AttractionCandidates from "../components/planner/AttractionCandidates";
import ItineraryHistory from "../components/planner/ItineraryHistory";
import { DELETE_TRIP_MESSAGE, REGENERATE_CONDITIONS_MESSAGE, requiresRegeneration } from "../utils/tripEditing";

import { dayZonesLabel, displayName, retainedSelection } from "../utils/itineraryPresentation";

const DirectPlace = lazy(()=>import("../components/planner/DirectPlace"));
const CLOSED_CANDIDATES = { kind: null, loading: false, data: null, error: "" };

function tripDays(trip) {
  const parse = (value) => { const [y, m, d] = value.split("-").map(Number); return new Date(y, m - 1, d); };
  const end = parse(trip.endDate);
  const days = [];
  for (let date = parse(trip.startDate); date <= end; date.setDate(date.getDate() + 1)) {
    days.push(`${date.getMonth() + 1}월 ${date.getDate()}일`);
  }
  return days;
}

export default function PlannerPage() {
  const { tripId } = useParams();
  return <TripPlanner key={tripId} tripId={tripId}/>;
}

function TripPlanner({tripId}) {
  const [entered, setEntered] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const user = getUser();
  const [trip, setTrip] = useState(null);
  const [preference, setPreference] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [itinerary, setItinerary] = useState(null);
  const [panel, setPanel] = useState("plan");
  const [chatOpen, setChatOpen] = useState(true);
  const [chatRefreshVersion, setChatRefreshVersion] = useState(0);
  const [dayNumber, setDayNumber] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [timelineSelection, setTimelineSelection] = useState(null);
  const [generation, setGeneration] = useState({ status: "idle", error: null });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [extrasRevision, setExtrasRevision] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [allowingRestaurant, setAllowingRestaurant] = useState(null);
  const mutationRef = useRef(false);
  // Candidate/preview responses must never reopen stale panels after navigation or a mutation.
  const requestEpoch = useRef(0);
  const [candidates, setCandidates] = useState(CLOSED_CANDIDATES);
  const [replacingId, setReplacingId] = useState(null);
  const [history, setHistory] = useState({ open: false, loading: false, versions: [], error: "" });
  const [previewItinerary, setPreviewItinerary] = useState(null);
  const [restoringVersion, setRestoringVersion] = useState(null);
  const [rainDay, setRainDay] = useState(null);
  const weather = useTripWeather(tripId, `${trip?.startDate}:${trip?.endDate}`, !!trip);
  const [conditions, setConditions] = useState(null);
  const [initialPrompt] = useState(() => location.state?.initialPrompt);
  const extras = useTripExtras(tripId, `${itinerary?.version}:${extrasRevision}`, itinerary != null);
  const displayedItinerary = previewItinerary ?? itinerary;
  const previewVersion = previewItinerary?.version ?? null;
  const currentDay = displayedItinerary?.days.find((day) => day.dayNumber === dayNumber)
    ?? displayedItinerary?.days[0];
  const [facilityPins,setFacilityPins]=useState(null);
  const loadStays=useCallback(options=>apiRequest(`/api/trips/${tripId}/facilities/around-stays`,options),[tripId]);
  const facilities=useTripResource(`${tripId}:${trip?.startDate}:${trip?.endDate}:${JSON.stringify(trip?.stays)}:${trip?.accommodationName}:${trip?.accommodationAddress}`,loadStays,Boolean(trip));
  const showFacilityPins = useCallback(pins => setFacilityPins({dayNumber,pins}), [dayNumber]);
  const stays = facilities.data?.stays ?? [];
  const date = currentDay?.date ?? trip?.startDate;
  const activeStay = stays.find(stay => stay.from <= date && date < stay.to)
    ?? (date === stays.at(-1)?.to ? stays.at(-1) : null);
  const mapStay = Number.isFinite(activeStay?.lat) && Number.isFinite(activeStay?.lng) ? activeStay : displayedItinerary?.accommodation;
  const facilityGuide = <LuggageNotes notes={(facilities.data?.luggage ?? []).filter(n => n.dayNumber === dayNumber)} onPins={showFacilityPins}/>;
  const selectedStop = currentDay?.stops.find((stop) => stop.order === selectedOrder);
  const mapSelectedOrder = selectedOrder ?? (timelineSelection?.dayNumber === currentDay?.dayNumber && currentDay?.stops.some((stop) => stop.order === timelineSelection.order) ? timelineSelection.order : null);
  const transferKey = timelineSelection?.dayNumber === currentDay?.dayNumber ? timelineSelection?.transferKey : null;
  const facilityControls = <Facilities key={tripId+":"+dayNumber} selected={currentDay?.stops.find(stop => stop.order === mapSelectedOrder)} day={currentDay} stay={mapStay} onPins={showFacilityPins} error={facilities.error} retry={facilities.reload}/>;
  const nextStop = selectedStop ? currentDay.stops[currentDay.stops.indexOf(selectedStop) + 1] : null;
  const editable = !previewItinerary && !busy && trip?.status !== "READY_TO_GENERATE";

  useEffect(() => {
    if (location.state?.manualError) setNotice(location.state.manualError);
    if (location.state?.initialPrompt || location.state?.manualError) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    queueMicrotask(async () => {
      if (signal.aborted) return;
      try {
        const [data, preferences] = await Promise.all([getTrip(tripId, { signal }), getPreferences(tripId, { signal })]);
        if (signal.aborted) return;
        if (HAS_ITINERARY.includes(data.status)) {
          try {
            const latest = await getItinerary(tripId, { signal });
            if (!signal.aborted) setItinerary(latest);
          } catch (err) {
            if (!signal.aborted && err.status !== 404) setNotice(err.message);
          }
        }
        if (!signal.aborted) { setTrip(data); setPreference(preferences); }
      } catch (err) {
        if (!signal.aborted) setError(err.message);
      }
    });
    return () => { controller.abort(); requestEpoch.current += 1; };
  }, [tripId]);

  const closeConditions = useCallback(() => {
    if (!mutationRef.current) setConditions(null);
  }, []);

  const closeCandidates = () => {
    requestEpoch.current += 1;
    setCandidates(CLOSED_CANDIDATES);
  };

  const applyItinerary = (updated) => {
    setItinerary(updated);
    setExtrasRevision((value) => value + 1); // Refresh computed food and exclusions after every mutation.
    // IDs and dropped/warnings belong to the new version as a whole.
    setDayNumber((previous) => updated?.days.some((day) => day.dayNumber === previous)
      ? previous : updated?.days[0]?.dayNumber ?? 1);
    setSelectedOrder((previous) => retainedSelection(updated, { dayNumber, order: previous })?.order ?? null);
    setTimelineSelection((previous) => retainedSelection(updated, previous));
    closeCandidates();
  };

  const handleApiError = async (err) => {
    if (err.status !== 409) { setNotice(err.message); return; }
    closeCandidates();
    try {
      const [latest, latestTrip] = await Promise.all([getItinerary(tripId), getTrip(tripId)]);
      applyItinerary(latest);
      setTrip(latestTrip);
      setNotice(err.message);
    } catch (reloadError) {
      setNotice(err.message);
      // Preserve the original server conflict message.
      void reloadError;
      // Discard unusable IDs if resynchronization fails.
      setItinerary(null);
    }
  };

  const acquireMutation = () => {
    if (mutationRef.current) return false;
    mutationRef.current = true;
    setBusy(true);
    requestEpoch.current += 1;
    return true;
  };
  const releaseMutation = () => { mutationRef.current = false; setBusy(false); };

  const handleTurn = (reply) => {
    setTrip((previous) => ({ ...previous, status: reply.tripStatus }));
    if (reply.itinerary != null) {
      applyItinerary(reply.itinerary);
      setPanel("plan");
      setHistory((previous) => ({ ...previous, open: false }));
      setNotice("");
      const epoch = requestEpoch.current;
      getTrip(tripId).then(latest => { if (epoch === requestEpoch.current) setTrip(latest); }).catch(err => { if (epoch === requestEpoch.current) setNotice(err.message); });
    }
    if (reply.mode !== "EDIT") getPreferences(tripId).then(setPreference).catch(() => {});
  };

  const startGeneration = async (manual = false) => {
    if (previewItinerary || !acquireMutation()) return;
    closeCandidates();
    setAttempt((value) => value + 1);
    setGeneration({ status: "running", error: null });
    try {
      applyItinerary(manual === true ? await apiRequest(`/api/trips/${tripId}/itinerary/manual`, {method:"POST"}) : await generateItinerary(tripId));
      setChatRefreshVersion((value) => value + 1);
      setTrip((previous) => ({ ...previous, status: "AWAITING_CONFIRMATION" }));
      setPreviewItinerary(null);
      setSelectedOrder(null);
      setPanel("plan");
      setNotice("");
      setGeneration({ status: "idle", error: null });
      try { setTrip(await getTrip(tripId)); }
      catch (err) { setNotice(err.message); }
    } catch (err) {
      await handleApiError(err);
      setGeneration({ status: "failed", manual: manual === true, error: { status: err.status, message: err.message } });
    } finally { releaseMutation(); }
  };

  const handleRegenerate = () => {
    if (window.confirm(trip.planMode === "MANUAL" ? "지금까지 직접 짠 일정 대신 AI가 새로 짜요. 지금 일정은 이력에 남아요." : "일정을 다시 만들까요?\n새 버전이 만들어지고 이전 일정은 남아 있어요. 하루 생성 횟수는 한국 시간 자정에 초기화돼요.")) startGeneration();
  };

  const openConditions = async () => {
    if (!acquireMutation()) return;
    closeCandidates();
    try { setConditions(await getTrip(tripId)); }
    catch (err) { await handleApiError(err); }
    finally { releaseMutation(); }
  };

  const saveConditions = async (payload) => {
    const regenerates = requiresRegeneration(conditions, payload);
    if (regenerates && !window.confirm(tasteChanged(tripFormValues(conditions).taste,payload.taste) ? "취향을 바꾸면 일정을 새로 만들어요. 바꿀까요?" : REGENERATE_CONDITIONS_MESSAGE)) return;
    if (!acquireMutation()) return;
    if (regenerates && itinerary) {
      setAttempt((value) => value + 1);
      setGeneration({ status: "running", error: null });
    }
    try {
      const response = await updateTrip(tripId, payload);
      const update = response.itineraryUpdate;
      setTrip(update.result === "FAILED"
        ? { ...response.trip, status: "READY_TO_GENERATE" } : response.trip);
      if (update.result === "RETIMED" || update.result === "REGENERATED") applyItinerary(update.itinerary);
      if (update.itinerary && !["RETIMED","REGENERATED"].includes(update.result)) applyItinerary(update.itinerary);
      else if (itinerary && !update.itinerary && (conditions.transitPreference ?? "ANY") !== payload.transitPreference && !["NO_ITINERARY","FAILED"].includes(update.result)) applyItinerary(await getItinerary(tripId));
      if (update.result === "NO_ITINERARY" || update.result === "FAILED") applyItinerary(null);
      setPreviewItinerary(null);
      closeCandidates();
      setConditions(null);
      const changedLabels = (update.changedFields ?? response.changedFields ?? []).map(key=>({ taste:"취향", stays:"숙소 일정" })[key]).filter(Boolean);
      setNotice(update.result === "FAILED"
        ? update.message || "일정을 갱신하지 못했어요. 조건은 저장됐어요."
        : [update.message || "여행 조건을 저장했어요.", changedLabels.join(" · ")].filter(Boolean).join(" "));
    } catch (err) {
      await handleApiError(err);
      throw err;
    } finally {
      setGeneration({ status: "idle", error: null });
      releaseMutation();
    }
  };

  const handleDeleteTrip = async () => {
    if (mutationRef.current || !window.confirm(DELETE_TRIP_MESSAGE) || !acquireMutation()) return;
    try { await deleteTrip(tripId); navigate("/trips", { replace: true }); }
    catch (err) { await handleApiError(err); }
    finally { releaseMutation(); }
  };

  const selectDay = (number) => {
    if (busy) return;
    setDayNumber(number);
    setSelectedOrder(null);
    closeCandidates();
    setPanel("plan");
    setHistory((previous) => ({ ...previous, open: false }));
  };

  const openCandidates = async (kind, position) => {
    if (!editable || mutationRef.current || !currentDay) return;
    const epoch = ++requestEpoch.current;
    const context = { kind, dayNumber: currentDay.dayNumber, position, order: selectedOrder, version: itinerary.version };
    setCandidates({ ...context, loading: true, data: null, error: "" });
    if (kind !== "add" && selectedStop?.place) {
      setCandidates({ ...context, loading:false, data:null, error:"" });
      return;
    }
    try {
      const data = ["LUNCH","DINNER","CAFE"].includes(kind)
        ? await apiRequest(`/api/trips/${tripId}/itinerary/days/${currentDay.dayNumber}/meal-suggestions?type=${kind}&position=${position}`)
        : kind === "add"
        ? await getAttractionInsertionCandidates(tripId, currentDay.dayNumber, position)
        : kind === "restaurant" ? await getRestaurantCandidates(tripId, selectedStop.id)
          : await getAttractionCandidates(tripId, selectedStop.id);
      if (requestEpoch.current === epoch) setCandidates({ ...context, loading: false, data, error: "" });
    } catch (err) {
      if (requestEpoch.current !== epoch) return;
      if (err.status === 409) await handleApiError(err);
      else setCandidates({ ...context, loading: false, data: null, error: err.message });
    }
  };

  const mutateItinerary = async (request, { clearSelection = false, candidateFailure = false } = {}) => {
    if (!editable || !acquireMutation()) return;
    setNotice("");
    try {
      applyItinerary(await request());
      setTrip((previous) => ({ ...previous, status: statusAfterEdit(previous.status) }));
      if (clearSelection) setSelectedOrder(null);
    } catch (err) {
      if (candidateFailure && err.status === 400) setCandidates((previous) => ({ ...previous, error: err.message }));
      await handleApiError(err);
    }
    finally { releaseMutation(); }
  };

  const handleCandidate = async (id, alternative = false) => {
    if (!editable || mutationRef.current) return;
    if (!alternative && (candidates.version !== itinerary.version || candidates.dayNumber !== currentDay.dayNumber)) {
      closeCandidates(); return;
    }
    const kind = alternative ? "restaurant" : candidates.kind;
    if (["LUNCH","DINNER","CAFE"].includes(kind)) {
      return mutateItinerary(() => addPlace(tripId,currentDay.dayNumber,{source:"OUR_DATA",kind:kind === "CAFE" ? "CAFE" : "RESTAURANT",id,stopType:kind,position:candidates.position,version:itinerary.version}),{clearSelection:true});
    }
    if (kind !== "add" && !selectedStop?.id) return;
    setReplacingId(id);
    await mutateItinerary(() => kind === "add"
      ? addAttraction(tripId, currentDay.dayNumber, id, candidates.position, itinerary.version)
      : kind === "restaurant" ? replaceRestaurant(tripId, selectedStop.id, id)
        : replaceAttraction(tripId, selectedStop.id, id), { candidateFailure: !alternative && kind === "restaurant" });
    setReplacingId(null);
  };

  const handleDeleteStop = () => {
    if (!editable || !selectedStop || (trip.planMode !== "MANUAL" && currentDay.stops.length <= 1)) return;
    if (!window.confirm(`${displayName(selectedStop)}을(를) 일정에서 삭제할까요?\n삭제하면 새 버전이 만들어지고 이전 일정은 변경 이력에 남습니다.`)) return;
    mutateItinerary(() => deleteItineraryStop(tripId, selectedStop.id), { clearSelection: true });
  };

  const handleReorder = (ids) => {
    if (!currentDay || ids.every((id, index) => id === currentDay.stops[index]?.id)) return;
    mutateItinerary(() => reorderDay(tripId, currentDay.dayNumber, ids, itinerary.version), { clearSelection: true });
  };

  const closeHistory = () => {
    closeCandidates();
    setHistory((previous) => ({ ...previous, open: false }));
  };

  const openHistory = async () => {
    if (busy) return;
    closeCandidates();
    const epoch = requestEpoch.current;
    setHistory({ open: true, loading: true, versions: [], error: "" });
    try {
      const data = await getItineraryVersions(tripId);
      if (requestEpoch.current === epoch) setHistory({ open: true, loading: false, versions: Array.isArray(data) ? data : data.versions ?? [], error: "" });
    } catch (err) {
      if (requestEpoch.current === epoch) setHistory({ open: true, loading: false, versions: [], error: err.message });
    }
  };

  const handlePreviewVersion = async (version) => {
    if (busy) return;
    const epoch = ++requestEpoch.current;
    try {
      const data = await getItineraryVersion(tripId, version);
      if (epoch !== requestEpoch.current) return;
      setPreviewItinerary(data);
      setDayNumber(data.days[0]?.dayNumber ?? 1);
      setSelectedOrder(null);
      setHistory((previous) => ({ ...previous, open: false }));
      setPanel("plan");
      setCandidates(CLOSED_CANDIDATES);
    } catch (err) {
      if (epoch === requestEpoch.current) setHistory((previous) => ({ ...previous, error: err.message }));
    }
  };

  const handleBackToLatest = () => {
    closeCandidates();
    setPreviewItinerary(null);
    setSelectedOrder(null);
  };

  const handleRestoreVersion = async (version) => {
    if (mutationRef.current || !window.confirm(`v${version} 일정으로 복원할까요?\n복원하면 새 버전이 만들어집니다.`) || !acquireMutation()) return;
    setRestoringVersion(version);
    try {
      applyItinerary(await restoreItineraryVersion(tripId, version));
      setPreviewItinerary(null);
      setTrip((previous) => ({ ...previous, status: statusAfterEdit(previous.status) }));
      setSelectedOrder(null);
      setHistory((previous) => ({ ...previous, open: false }));
    } catch (err) { await handleApiError(err); }
    finally { setRestoringVersion(null); releaseMutation(); }
  };

  const handleConfirm = async () => {
    if (previewItinerary || !acquireMutation()) return;
    setConfirming(true); setNotice("");
    try {
      const response = await confirmItinerary(tripId);
      applyItinerary(response.itinerary);
      setTrip((previous) => ({ ...previous, status: response.status }));
    } catch (err) { await handleApiError(err); }
    finally { setConfirming(false); releaseMutation(); }
  };

  const handleAllowRestaurant = async (id) => {
    if (previewItinerary || !acquireMutation()) return;
    setAllowingRestaurant(id); setNotice("");
    try { await allowRestaurantAgain(tripId, id); extras.reload(); }
    catch (err) { setNotice(err.message); if (err.status === 404) extras.reload(); }
    finally { setAllowingRestaurant(null); releaseMutation(); }
  };

  const canOpenRainPlan = number => !busy && !previewItinerary && itinerary?.days.some(day=>day.dayNumber===number);
  const openRainPlan = number => { if(canOpenRainPlan(number))setRainDay(number); };
  const handleRainApply = async (number, version) => {
    if(previewItinerary || !acquireMutation()) throw new Error('다른 작업이 끝난 뒤 다시 시도해주세요.');
    try {
      const updated = await applyRainPlan(tripId,number,version);
      applyItinerary(updated);
      setTrip(previous=>({...previous,status:statusAfterEdit(previous.status)}));
      setPanel('plan');setDayNumber(number);setHistory(previous=>({...previous,open:false}));
      if(number!==dayNumber){setSelectedOrder(null);setTimelineSelection(null);}
      setNotice('비 오는 날 대안을 일정에 반영했어요.');setRainDay(null);
    } catch(err) {
      await handleApiError(err);
      if(err.status===409)setRainDay(null);
      throw err;
    } finally { releaseMutation(); }
  };

  if (error) return <main style={{ padding: 40 }}><p>{error}</p><Link to="/trips">내 여행으로</Link></main>;
  if (!entered || !trip || !preference) return <PageEntry ready={Boolean(trip && preference)} onEntered={setEntered}>여행 플래너를 열고 있어요…</PageEntry>;

  const days = tripDays(trip);
  const hasItinerary = itinerary != null;
  const showTimeline = currentDay && panel === "plan";
  const openDetail = (order) => {
    if (busy) return;
    closeCandidates(); setSelectedOrder(order); setPanel("plan");
    setHistory((previous) => ({ ...previous, open: false }));
  };

  const directFinder=candidates.kind && <Suspense fallback={<p>장소 검색을 준비하고 있어요…</p>}><DirectPlace key={candidates.kind+":"+candidates.position+":"+selectedStop?.id} tripId={tripId} stopType={candidates.kind==="add"?null:selectedStop?.type} busy={busy}
    onSave={body=>mutateItinerary(()=>candidates.kind==="add"
      ?addPlace(tripId,currentDay.dayNumber,{...body,position:candidates.position,version:itinerary.version})
      :editStop(tripId,selectedStop.id,"replace-place",{...body,version:itinerary.version}),{clearSelection:true})}/></Suspense>;
  function moveToDay(stopId,targetDay,position) {
    return mutateItinerary(()=>editStop(tripId,stopId,"move",{dayNumber:targetDay,position,version:itinerary.version}),{clearSelection:true});
  }
  async function chooseRoute(id,key) {
    if(!editable || !acquireMutation())return;
    try {setItinerary(await editStop(tripId,id,"transit-route",{key}));}
    catch(err){await handleApiError(err);} finally{releaseMutation();}
  }
  return (
    <div className="app planner-v2">
      <header className="app-head">
        <div className="brand planner-brand"><TabiWordmark /></div>
        <div className="trip"><b>{trip.title}</b>{trip.baseCityLabel && <small>기준 도시: {trip.baseCityLabel}</small>}<span>{days[0]} — {days[days.length - 1]} · {STATUS_LABELS[trip.status]}</span></div>
        <div className="actions">{user?.admin && <Link to="/admin">관리자</Link>}
          <WeatherStrip weather={weather} onRainPlan={openRainPlan} canOpenRainPlan={canOpenRainPlan}/>
          {trip.status === "AWAITING_CONFIRMATION" && !previewItinerary && <div className="planner-ready-compact" aria-label="일정 완성 확인" title="일정이 준비됐어요. 확인한 뒤 완성을 눌러주세요. 지금도 채팅과 버튼으로 수정할 수 있어요."><span>일정 준비됨</span><button type="button" disabled={busy || !hasItinerary} onClick={handleConfirm}>{confirming ? "확인 중…" : "완성"}</button></div>}
          <Link to="/trips">내 여행</Link>
          {!previewItinerary && <button disabled={busy} onClick={() => { if ((!hasItinerary && !HAS_ITINERARY.includes(trip.status)) || window.confirm("빈 일정으로 다시 시작할까요? 현재 일정은 이력에 남아요.")) startGeneration(true); }}>직접 짜기</button>}
          {hasItinerary && <button className="planner-generate" type="button" disabled={busy || !!previewItinerary} onClick={handleRegenerate}>일정 다시 만들기</button>}
          {hasItinerary && !previewItinerary && <Link to={`/trips/${tripId}/poster`}>포스터 만들기</Link>}
          <i>{user?.nickname?.charAt(0) ?? "?"}</i>
        </div>
      </header>
      <nav className="planner-tools">
        <div className="planner-tool-tabs">
        <button type="button" className={panel === "plan" ? "active" : ""} onClick={() => setPanel("plan")}>일정</button>
        <button type="button" className={panel === "budget" ? "active" : ""} disabled={busy || !hasItinerary || !!previewItinerary} onClick={() => { closeCandidates(); setHistory((previous) => ({ ...previous, open: false })); setPanel("budget"); }}>식비·교통비</button>
        <button type="button" className={panel === "taste" ? "active" : ""} onClick={() => setPanel("taste")}>파악한 취향</button>
        <button type="button" aria-expanded={!hasItinerary || chatOpen} disabled={!hasItinerary} onClick={() => setChatOpen((open) => !open)}>AI 대화</button>
        <button type="button" disabled={busy || !!previewItinerary} onClick={openConditions}>여행 조건</button>
        <button type="button" disabled={busy} aria-expanded={history.open} onClick={history.open ? closeHistory : openHistory}>변경 이력</button>
        <button type="button" disabled={busy || !hasItinerary || !!previewItinerary} className={panel === "excluded" ? "active" : ""} onClick={() => { closeCandidates(); setHistory((previous) => ({ ...previous, open: false })); setPanel(panel === "excluded" && !history.open ? "plan" : "excluded"); }}>다시 추천하지 않는 식당{extras.excluded ? ` ${extras.excluded.length}곳` : ""}</button>
        <button type="button" className="danger-action" disabled={busy || !!previewItinerary} onClick={handleDeleteTrip}>여행 삭제</button>
        </div>
        {weather.data?.attribution && <small className="planner-weather-credit" title={weather.data.attribution}>{weather.data.attribution}</small>}
      </nav>

      {notice && <div className="planner-notice notice-yellow" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="안내 닫기">×</button></div>}
      {previewItinerary && <div className="history-preview-notice planner-preview"><b>v{previewVersion} 과거 버전 · 읽기 전용</b><button type="button" onClick={handleBackToLatest}>최신 일정으로 돌아가기</button></div>}
      <nav className="days">
        {displayedItinerary ? displayedItinerary.days.map((day) => <button key={day.dayNumber} type="button" disabled={busy} className={day.dayNumber === currentDay?.dayNumber ? "active" : ""} onClick={() => selectDay(day.dayNumber)}>DAY {day.dayNumber}<WeatherIcon condition={weatherForDay(weather.data,day)?.condition}/><span>{dayZonesLabel(day)}</span>{stayOnDay(trip.stays,day.date)?.name && <small>{stayOnDay(trip.stays,day.date).name}</small>}{day.transfers?.some(t=>t.kind==="STAY_CHECKOUT") && <em>🧳 숙소 이동</em>}{dayTripLabel(day, stayOnDay(trip.stays,day.date)?.dayTripCities || trip.dayTripCities) && <em className="day-trip-tab-badge">{dayTripLabel(day, stayOnDay(trip.stays,day.date)?.dayTripCities || trip.dayTripCities)}</em>}</button>)
          : days.map((label, index) => <button key={label} type="button" disabled>DAY {index + 1}<span>{label}</span></button>)}
      </nav>
      <main className={`workspace planner-map-layout${!hasItinerary || chatOpen ? " has-chat" : ""}${showTimeline && selectedStop && !candidates.kind ? " has-place-detail" : ""}`}>
        <ItineraryMap facilityControls={facilityControls} facilities={facilityPins?.dayNumber===dayNumber ? facilityPins.pins : undefined} accommodation={mapStay} day={currentDay} selectedOrder={mapSelectedOrder ?? transferKey} onShowAll={() => setTimelineSelection(null)} />
        {panel === "budget" && hasItinerary && !history.open ? <BudgetPanel budget={extras.budget} loading={extras.loading} error={extras.budgetError} onRetry={extras.reload} itinerary={itinerary} busy={busy} onOpenMeal={(number, order) => { closeCandidates(); setDayNumber(number); setSelectedOrder(order); setPanel("plan"); }} /> : panel === "excluded" && !history.open ? <ExcludedRestaurants restaurants={extras.excluded} loading={extras.loading} error={extras.excludedError} onRetry={extras.reload} busy={busy} readOnly={!!previewItinerary} removingId={allowingRestaurant} onAllow={handleAllowRestaurant} onClose={() => setPanel("plan")} /> : history.open ? <ItineraryHistory
          versions={history.versions} loading={history.loading} error={history.error}
          currentVersion={itinerary?.version} previewVersion={previewVersion} restoringVersion={restoringVersion}
          onPreview={handlePreviewVersion} onRestore={handleRestoreVersion} onBackToLatest={handleBackToLatest}
          onClose={closeHistory}
        /> : showTimeline ? (
          candidates.kind ? (
            ["restaurant","LUNCH","DINNER","CAFE"].includes(candidates.kind) ? <RestaurantCandidates adding={candidates.kind !== "restaurant"} finder={candidates.kind === "restaurant" ? directFinder : null} visitDate={currentDay.date} data={candidates.data} loading={candidates.loading} error={candidates.error} replacingId={replacingId} onReplace={handleCandidate} onClose={closeCandidates} />
              : <AttractionCandidates onRetry={()=>openCandidates(candidates.kind,candidates.position)} finder={directFinder} mode={candidates.kind === "add" ? "add" : "replace"} data={candidates.data} loading={candidates.loading} error={candidates.error} replacingId={replacingId} onReplace={handleCandidate} onClose={closeCandidates} />
          ) : selectedStop ? <PlaceDetail
            stop={selectedStop} nextStop={nextStop} readOnly={!!previewItinerary || trip.status === "READY_TO_GENERATE"} busy={busy}
            canDelete={trip.planMode === "MANUAL" || currentDay.stops.length > 1} onDelete={handleDeleteStop}
            warnings={currentDay.warnings}
            visitDate={currentDay.date}
            onBack={() => { setSelectedOrder(null); closeCandidates(); }}
            onOpenCandidates={() => openCandidates("restaurant")}
            onReplaceAlternative={(id) => handleCandidate(id, true)} replacingId={replacingId}
            onOpenAttractionCandidates={() => openCandidates("attraction")}
          /> : <DayTimeline facilityGuide={facilityGuide} key={`${currentDay.dayNumber}-${displayedItinerary.version}`} day={currentDay} trip={trip} onMeal={openCandidates} onOptimize={() => mutateItinerary(() => apiRequest(`/api/trips/${tripId}/itinerary/days/${currentDay.dayNumber}/optimize`, {method:"POST", body:{version:itinerary.version}}))}
            onTitle={title => mutateItinerary(() => apiRequest(`/api/trips/${tripId}/itinerary/days/${currentDay.dayNumber}/title`, {
              method: "PUT", body: { title, version: itinerary.version },
            }))}
            onStay={(id,minutes) => mutateItinerary(() => apiRequest(`/api/trips/${tripId}/itinerary/stops/${id}/stay`, {method:"PUT",body:{minutes,version:itinerary.version}}))} onRoute={chooseRoute} days={displayedItinerary.days} onMove={moveToDay}
            weatherDay={weatherForDay(weather.data,currentDay)} onRainPlan={()=>openRainPlan(currentDay.dayNumber)}
            accommodation={displayedItinerary.accommodation} onOpenDetail={(stop) => openDetail(stop.order)}
            selectedOrder={mapSelectedOrder ?? transferKey} onSelectTransfer={key => setTimelineSelection({dayNumber: currentDay.dayNumber, transferKey: key})} onSelectStop={(stop) => setTimelineSelection({ dayNumber: currentDay.dayNumber, order: stop.order })}
            readOnly={!!previewItinerary || trip.status === "READY_TO_GENERATE"} busy={busy} onReorder={handleReorder} onAdd={(position) => openCandidates("add", position)}
          />
        ) : !hasItinerary ? <div className="preference-with-stays">{facilityGuide}<PreferencePanel preference={preference} onOpenChat={() => setChatOpen(true)} /></div> : <PreferencePanel preference={preference} onOpenChat={() => setChatOpen(true)} />}
        <div className="planner-chat-dock" hidden={hasItinerary && !chatOpen}>
        {hasItinerary && <button className="planner-chat-close" type="button" aria-label="AI 대화 닫기" onClick={() => setChatOpen(false)}>×</button>}
        <ChatPanel tripId={tripId} refreshVersion={chatRefreshVersion} initialPrompt={initialPrompt} initialReady={trip.status === "READY_TO_GENERATE"}
          tripStatus={trip.status} disabled={busy} readOnly={!!previewItinerary}
          isOpen={!hasItinerary || chatOpen} onSendStart={acquireMutation} onSendEnd={releaseMutation}
          onTurn={handleTurn} onGenerate={trip.planMode === "MANUAL" && itinerary ? handleRegenerate : startGeneration} />
        </div>
      </main>
      {rainDay != null && <RainPlanDialog key={`${tripId}:${rainDay}:${itinerary?.version}`} tripId={tripId} dayNumber={rainDay} onClose={()=>setRainDay(null)} onApply={handleRainApply}/>}
      {conditions && <TripConditionsDialog conditions={conditions} busy={busy} onClose={closeConditions} onSave={saveConditions} />}
      {generation.status !== "idle" && <GeneratingOverlay key={attempt} error={generation.error} onRetry={() => startGeneration(generation.manual)} onClose={() => setGeneration({ status: "idle", error: null })} />}
    </div>
  );
}
