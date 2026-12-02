import { useState } from "react";
import {usePlaceQuota} from "../../api/placeQuota";
import AttractionPhoto from "./AttractionPhoto";
import { CurrentPhoto } from "./AttractionDetails";
import { getAttractionDetails,getAttractionPhoto } from "../../api/attractions";
import useTripResource from "../../hooks/useTripResource";
import { useCallback } from "react";
import { MODE_LABELS } from "../../utils/itineraryFormat";

import { displayName } from "../../utils/itineraryPresentation";

function CandidatePhoto({id,name}) {
  const [limit,remember]=usePlaceQuota("details");
  const load=useCallback(async options=>{
    try { return await getAttractionDetails(id,options); }
    catch (error) { remember(error); throw error; }
  },[id,remember]);
  const result=useTripResource(id,load,!limit);
  const [attempt,setAttempt]=useState(0);
  const expired=useCallback(()=>false,[]);
  const photo=result.data?.photos?.[0];
  if(limit)return <small role="status">{limit}</small>;
  if(result.loading)return <small>사진을 불러오는 중…</small>;
  if(result.error)return <button type="button" onClick={result.reload}>{result.error} · 다시 시도</button>;
  if(!photo)return <small>등록된 사진이 없어요.</small>;
  return <CurrentPhoto key={attempt} attractionId={id} photo={photo} photoAlt={name} loadPhoto={getAttractionPhoto}
    onExpired={expired} onReload={()=>{setAttempt(n=>n+1);result.reload();}}/>;
}

function shiftLabel(minutes) {
  if (minutes == null || minutes === 0) {
    return "일정 종료 시각 변화 없음";
  }

  if (minutes > 0) {
    return `일정 종료 약 ${minutes}분 늦어짐`;
  }

  return `일정 종료 약 ${Math.abs(minutes)}분 빨라짐`;
}

export default function AttractionCandidates({
  data,
  loading,
  error, onRetry,
  replacingId,
  onReplace,
  onClose,
  finder,
  mode = "replace",
}) {
  const [detailLimit]=usePlaceQuota("details");
  const [photoLimit]=usePlaceQuota("photo");
  const [photoId,setPhotoId]=useState(null);
  const adding = mode === "add";
  const title = adding ? "일정에 장소 추가" : data?.night ? "다른 야경 장소 보기" : "다른 관광지 보기";

  return (
    <section className="detail attraction-candidates-panel">
      <header>
        <h2>{title}</h2>
        <button type="button" onClick={onClose} aria-label="후보 닫기">
          ×
        </button>
      </header>
      {finder && <div className="attraction-candidate-finder">{finder}</div>}

      {data?.broadened && (
        <div className="candidate-info">
          같은 지역의 후보가 적어 다른 지역까지 넓혀 찾았어요.
        </div>
      )}

      {loading && (
        <p className="candidate-state">{adding ? "추가할" : "바꿀 수 있는"} 장소를 찾고 있어요...</p>
      )}

      {error && <p className="candidate-state error">{error} <button type="button" onClick={onRetry}>후보 다시 불러오기</button></p>}

      {!loading && !error && data?.candidates?.length === 0 && (
        <p className="candidate-state">{adding ? "추가할" : "바꿀 수 있는"} 장소가 없어요.</p>
      )}

      {data?.candidates?.length > 0 && (
        <div className="candidate-list candidate-list-flat" role="region" aria-label="관광지 후보 목록" tabIndex={0}>
          {data.candidates.map((candidate) => (
            <article className="attraction-option" key={candidate.id}>
              <div className="candidate-head">
                <div className="candidate-thumbnail">
                  {candidate.photo ? <AttractionPhoto photo={candidate.photo} name={displayName(candidate)}/> : photoId===candidate.id ? <CandidatePhoto id={candidate.id} name={displayName(candidate)}/> : <button className="candidate-photo-placeholder" disabled={!!(detailLimit||photoLimit)} title={detailLimit||photoLimit||undefined} type="button" onClick={()=>setPhotoId(candidate.id)}>사진 보기</button>}
                </div>
                <div className="candidate-identity"><h3>{displayName(candidate)}</h3>{candidate.nameKo && <small className="candidate-original-name">{candidate.name}</small>}

                  <p>{(candidate.labels ?? []).join(" · ") || "관광지"}</p>
                  <p className="candidate-score">{[
                    candidate.rating != null && `Google 평점 ${candidate.rating}`,
                    candidate.reviewCount != null && `리뷰 ${candidate.reviewCount.toLocaleString()}개`,
                  ].filter(Boolean).join(" · ")}</p>
              <div className="candidate-badges">
                {candidate.mustSee && <em>대표 명소</em>}
                {candidate.sameZone === false && <em>다른 지역{candidate.travel?.minutes != null && ` · ${candidate.travel.minutes}분`}</em>}

                {candidate.fitsInDay === false && <em>시간이 넘쳐요</em>}
              </div>

                </div>
              </div>
              <dl>
                <div>
                  <dt>체류 시간</dt>
                  <dd>
                    {candidate.stayMinutes != null
                      ? `${candidate.stayMinutes}분`
                      : "정보 없음"}
                  </dd>
                </div>

                <div>
                  <dt>앞 장소에서</dt>
                  <dd>
                    {candidate.travel?.minutes != null
                      ? `${MODE_LABELS[candidate.travel.mode]} ${
                          candidate.travel.minutes
                        }분`
                      : "정보 없음"}
                  </dd>
                </div>

                <div>
                  <dt>일정 영향</dt>
                  <dd>{shiftLabel(candidate.shiftMinutes)}</dd>
                </div>
              </dl>

              <button
                type="button"
                disabled={replacingId != null}
                onClick={() => onReplace(candidate.id)}
              >
                {replacingId === candidate.id
                  ? adding ? "추가하는 중..." : "교체하는 중..."
                  : adding ? "이 관광지 추가" : data.night
                    ? "이 야경 장소로 교체"
                    : "이 관광지로 교체"}
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
