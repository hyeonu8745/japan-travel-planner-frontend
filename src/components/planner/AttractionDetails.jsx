import { usePlaceQuota } from "../../api/placeQuota";
import { apiRequest } from "../../api/client";
import useTripResource from "../../hooks/useTripResource";
import VisitInfo, { OutsideLink } from "./VisitInfo";
import GoogleAuthor from "./GoogleAuthor";
import AttractionPhoto from "./AttractionPhoto";
import { externalUrl } from "../../utils/travelPresentation";
import DetailArt from "./DetailArt";
import { useCallback, useEffect, useRef, useState } from "react";
import { getAttractionDetails, getAttractionPhoto } from "../../api/attractions";
import ReviewInsights, { ReviewFindings } from "./ReviewInsights";

const WEEKDAYS = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];

export function CurrentPhoto({ attractionId, photo, onExpired, onReload, loadPhoto, photoAlt, navigation }) {
  const [state, setState] = useState({ loading: true, uri: null, error: "" });
  const [photoLimit,rememberPhotoLimit] = usePlaceQuota("photo");
  const frameRef = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let started = false;
    // Defer one microtask so StrictMode's discarded mount does not make a paid request.
    const load = () => {
      if (started || !active || photoLimit) return;
      started = true;
      Promise.resolve().then(async () => {
        if (!active) return;
        try {
          const result = await loadPhoto(attractionId, photo.name, { signal: controller.signal });
          const uri = externalUrl(result.photoUri);
          if (active) setState({ loading: false, uri, error: uri ? "" : "사진 주소가 없어요." });
        } catch (error) {
          if (!active || error.name === "AbortError") return;
          rememberPhotoLimit(error);
          if (error.status === 404 && onExpired()) return;
          setState({ loading: false, uri: null, error: error.message });
        }
      });
    };
    // The first photo can be below the fold on mobile; only resolve its URL once visible.
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); load(); }
    });
    if (observer) observer.observe(frameRef.current);
    else load();
    return () => { active = false; observer?.disconnect(); controller.abort(); };
  }, [attractionId, photo.name, onExpired, loadPhoto, photoLimit, rememberPhotoLimit]);

  return <figure className="google-place-photo">
    <div className="google-photo-frame" ref={frameRef} aria-busy={state.loading}>
      {state.loading && <p role="status">사진을 불러오고 있어요...</p>}
      {photoLimit && <p>{photoLimit}</p>}{state.error && !photoLimit && <div role="status"><p>{state.error}</p><button type="button" onClick={onReload}>상세 새로 불러오기</button></div>}
      {state.uri && <img src={state.uri} alt={photoAlt} referrerPolicy="no-referrer" onError={() => setState({ loading: false, uri: null, error: "사진을 표시하지 못했어요. 상세를 새로 불러와주세요." })} />}
      {navigation}
    </div>
    {state.uri && <figcaption>
      <span className="google-attribution">Google Maps</span>
      {photo.authors?.length > 0 && <><span>사진 작성자</span>
      {photo.authors.map((author, index) => <GoogleAuthor key={index} author={author} />)}</>}
    </figcaption>}
  </figure>;
}

const badges = {KOREAN_MENU:"한국어 메뉴",HYAKUMEITEN:"백명점",AWARD:"수상",RESERVATION_ONLY:"예약제",SMOKING:"전 좌석 흡연",NO_HOLIDAY:"연중무휴",HOLIDAY_CLOSED:"공휴일 휴무"};
function mealBudget(value,rate) {
  if (!value || !rate) return value;
  const amounts = String(value).normalize("NFKC").replaceAll(",","").match(/\d+/g);
  return amounts ? value + " (약 " + amounts.map(n=>(Number(n)*rate/10000).toFixed(1)).join("~") + "만 원)" : value;
}
export default function AttractionDetails(props) {
  const meal = Boolean(props.renderIntro);
  const path = `/api/${meal?"restaurants":"attractions"}/${props.attractionId}/summary`;
  const load = useCallback(options=>apiRequest(path,{...options,auth:false}),[path]);
  const summary = useTripResource(path,load,props.attractionId != null);
  const [reviews,setReviews] = useState(false);
  const [photos,setPhotos] = useState(false);
  const [limit] = usePlaceQuota("details");
  const [photoLimit] = usePlaceQuota("photo");
  const s = summary.data;
  if (!s) return <section>{summary.error ? <p role="alert">{summary.error} <button onClick={summary.reload}>다시 시도</button></p> : <p>{summary.loading?"장소 정보를 불러오고 있어요…":"장소 정보가 없어요."}</p>}{props.children}</section>;
  const open = meal || reviews || photos;
  return <section className="place-summary">
    <div className="detail-hero">{s.photo && <AttractionPhoto photo={s.photo} name={s.nameKo||s.name}/>}
    <div>{props.heading ? (typeof props.heading === "function" ? props.heading({...s,localizedName:s.nameKo,restaurant:meal?s:null}) : props.heading) : <><h2>{s.nameKo||s.name}</h2>{s.nameKo && <small>{s.name}</small>}</>}
    <p>{[s.cityLabel,...(s.genreLabels||s.labels||[]),s.chainName,s.mustSee && "대표 명소"].filter(Boolean).join(" · ")}</p>
    {s.rating!=null && <p>{meal?"타베로그":"Google 평점"} {s.rating} {s.reviewCount!=null && `· 리뷰 ${s.reviewCount.toLocaleString()}개`}</p>}
    {s.badges?.map(b=><span className="status" key={b}>{badges[b]||b} {b==="AWARD" && s.awardMedal}</span>)}</div></div>
    <VisitInfo info={s.info}/>{s.historyNote && <p>{s.historyNote}</p>}
    {meal && <dl>{[["점심",mealBudget(s.budgetLunch,s.krwPerYen)],["저녁",mealBudget(s.budgetDinner,s.krwPerYen)],["영업시간",s.openingHours],["휴일",s.closedDays||s.holiday],["가까운 역",s.station],["주소",s.address]].filter(([,v])=>v).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    <OutsideLink url={s.mapsUrl}>구글 지도에서 보기</OutsideLink>
    {s.googleDetails && <div className="manual-tools">{!meal && <button disabled={!!limit||reviews} onClick={()=>setReviews(true)}>리뷰 보기</button>}
    <button disabled={!!photoLimit||(!open && !!limit)||photos} onClick={()=>setPhotos(true)}>{s.photo?"사진 더 보기":"사진 보기"}</button></div>}
    {s.googleDetails && (limit||photoLimit) && <small role="status">{[limit,photoLimit].filter(Boolean).join(" ")}</small>}
    {props.children}
    {s.googleDetails && open && !limit && <GoogleDetails {...props} localPhoto={null} photosRequested={photos} reviewsRequested={meal||reviews} heading={<></>}>{null}</GoogleDetails>}
  </section>;
}
function GoogleDetails({ photosRequested,reviewsRequested, attractionId, fallbackName, visitDate, children, heading, loadDetails = getAttractionDetails, loadPhoto = getAttractionPhoto, detailTitle = "관광지 상세 정보", photoAlt = "관광지 사진", loadingText = "장소 정보를 불러오고 있어요...", renderIntro, renderFacts, localPhoto }) {
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  const [localPhotoFailed, setLocalPhotoFailed] = useState(false);
  const showLocalPhoto = !!externalUrl(localPhoto?.url) && !localPhotoFailed;
  const [attempt, setAttempt] = useState(0);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [,rememberDetailLimit] = usePlaceQuota("details");
  const refreshedExpiredPhoto = useRef(false);

  const reload = useCallback(() => {
    refreshedExpiredPhoto.current = false;
    setState({ loading: true, data: null, error: "" });
    setAttempt((value) => value + 1);
  }, []);
  const handleExpiredPhoto = useCallback(() => {
    if (refreshedExpiredPhoto.current) return false;
    refreshedExpiredPhoto.current = true;
    setState({ loading: true, data: null, error: "" });
    setAttempt((value) => value + 1);
    return true;
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      if (attractionId == null) {
        setState({ loading: false, data: null, error: "이 장소는 상세 정보가 없어요." });
        return;
      }
      try {
        const data = await loadDetails(attractionId, { signal: controller.signal });
        if (active) setState({ loading: false, data, error: "" });
      } catch (error) {
        if (active) rememberDetailLimit(error);
        if (active && error.name !== "AbortError") setState({ loading: false, data: null, error: error.message });
      }
    });
    // Nothing is persisted or shared with other detail sessions.
    return () => { active = false; controller.abort(); };
  }, [attractionId, attempt, loadDetails, rememberDetailLimit]);

  const details = state.data;
  const Intro = renderIntro;
  const Facts = renderFacts;
  const hasGoogle = details && details.hasGoogle !== false;
  const photos = photosRequested ? details?.photos ?? [] : [];
  const index = Math.min(photoIndex, Math.max(photos.length - 1, 0));
  const photo = photos[index];
  const visitDay = visitDate ? WEEKDAYS[new Date(`${visitDate}T12:00:00`).getDay()] : null;
  const placeHeading = typeof heading === "function" ? heading(details) : heading;

  return <section className="google-attraction-details" aria-label={detailTitle} aria-busy={state.loading}>
    <header><h2>{detailTitle}</h2>{(hasGoogle || !renderIntro) && <span className="google-attribution">{details?.attribution ?? "Google Maps"}</span>}</header>
    {(state.loading || state.error) && showLocalPhoto && <AttractionPhoto photo={localPhoto} name={fallbackName} onError={() => setLocalPhotoFailed(true)} />}
    {state.loading && <p className="google-detail-state" role="status">{loadingText}</p>}
    {state.error && <div className="google-detail-state" role="status"><p>{state.error}</p><button type="button" onClick={reload}>다시 불러오기</button></div>}
    {details && <>
      <div className={`detail-hero${photo || showLocalPhoto ? " has-photo" : ""}`}>
      {showLocalPhoto ? <AttractionPhoto photo={localPhoto} name={fallbackName} onError={() => setLocalPhotoFailed(true)} /> : photo && <div className="google-photo-gallery">
        <CurrentPhoto key={`${attempt}-${index}-${photo.name}`} attractionId={attractionId} photo={photo} onExpired={handleExpiredPhoto} onReload={reload} loadPhoto={loadPhoto} photoAlt={photoAlt}
          navigation={photos.length > 1 && <div className="photo-overlay-controls"><button className="tabi-button-primary" type="button" aria-label="이전 사진으로" disabled={index === 0} onClick={() => setPhotoIndex(index - 1)}>‹</button><button className="tabi-button-primary" type="button" aria-label="다음 사진으로" disabled={index === photos.length - 1} onClick={() => setPhotoIndex(index + 1)}>›</button></div>} />
        {photos.length > 1 && <nav aria-label="장소 사진 넘기기">
          <button type="button" disabled={index === 0} onClick={() => setPhotoIndex(index - 1)}>← 이전 사진</button>
          <span aria-live="polite">{index + 1} / {photos.length}</span>
          <button type="button" disabled={index === photos.length - 1} onClick={() => setPhotoIndex(index + 1)}>다음 사진 →</button>
        </nav>}
      </div>}
      <div className="detail-intro">{placeHeading}
      {Intro ? <Intro details={details} onReload={reload} /> : <>{!heading && <><h3>{details.localizedName || details.name || fallbackName}</h3>
      {details.localizedName && details.name !== details.localizedName && <p className="google-original-name">{details.name}</p>}</>}
      {(details.rating != null || details.userRatingCount != null) && <p className="google-place-rating">
        {details.rating != null && <b>Google 평점 {details.rating}</b>}
        {details.userRatingCount != null && <span>리뷰 {details.userRatingCount.toLocaleString()}개</span>}
      </p>}
      {details.summary && <p className="google-place-summary">{details.summary}</p>}</>}
      </div></div>
      <div className="detail-information-grid">{Facts && <Facts details={details} />}{children}</div>
      {hasGoogle && reviewsRequested && <>
      <div className="detail-support-grid">
      <div>
      {details.openingHours?.length > 0 && <section className="google-opening-hours">
        <h4><DetailArt name="clock" />영업시간</h4>
        <ul>{details.openingHours.map((hours, line) => <li key={line} className={visitDay && hours.startsWith(visitDay) ? "is-visit-day" : ""}>
          {hours}{visitDay && hours.startsWith(visitDay) && <span>방문 요일</span>}
        </li>)}</ul>
      </section>}
      {externalUrl(details.websiteUri) && <a className="google-website-link" href={details.websiteUri} target="_blank" rel="noopener noreferrer">공식 사이트 ↗</a>}
      </div>
      {details.reviewInsights?.menus?.length>0 && <p>리뷰에 자주 나온 메뉴 · {details.reviewInsights.menus.map(menu=>menu.name).join(" · ")}</p>}
      <ReviewInsights insights={details.reviewInsights} reviews={details.reviews} idPrefix={`google-review-${attractionId}`} />
      </div>
      <section className="google-place-reviews">
        <h4><DetailArt name="reviews" />방문자 리뷰</h4>
        {details.reviewNotice && <p className="google-review-notice">{details.reviewNotice}</p>}
        {!details.reviews?.length && <p>표시할 리뷰가 없어요.</p>}
        <div className="google-review-grid">{details.reviews?.map((review, reviewIndex) => <article key={reviewIndex} id={`google-review-${attractionId}-${reviewIndex}`}>
          <header><GoogleAuthor author={review.author} /><span className="google-review-source">Google 리뷰</span><div>{review.rating != null && <b>Google 평점 {review.rating}</b>}{review.relativeTime && <span>{review.relativeTime}</span>}</div></header>
          {review.text && <p>{review.text}</p>}
          {!review.translated && details.reviewInsights?.analyzedReviewCount > 0 && <ReviewFindings findings={details.reviewInsights.findings?.filter((finding) => finding.reviewIndex === reviewIndex)} />}
          {review.translated && review.originalText && <details className="google-review-original"><summary>번역됨 · 원문 보기</summary><p lang={review.originalLanguage || undefined}>{review.originalText}</p></details>}
          {review.translated && !review.originalText && !externalUrl(review.googleMapsUri) && <span className="google-translated">번역됨 · 원문 정보 없음</span>}
          {externalUrl(review.googleMapsUri) && <a href={review.googleMapsUri} target="_blank" rel="noopener noreferrer">{review.translated && !review.originalText ? "번역됨 · 원문 보기 ↗" : "Google에서 리뷰 보기 ↗"}</a>}
        </article>)}</div>
      </section>
      <footer><span className="google-attribution">{details.attribution}</span>{externalUrl(details.googleMapsUri) && <a href={details.googleMapsUri} target="_blank" rel="noopener noreferrer">Google 지도에서 보기 ↗</a>}</footer>
      </>}
    </>}
    {!details && <>{placeHeading}{children}</>}
  </section>;
}
