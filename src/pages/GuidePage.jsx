import PanelIcon from "../components/planner/PanelIcon";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import PublicHeader from "../components/PublicHeader";
import { ATTRACTION_SCOPE } from "../utils/serviceScope";

import "../styles/postcardGuide.css";

const steps = [
  {
    title: "여행 조건 입력",
    content: "권역과 숙소 도시를 고르고, 날짜·인원·예산·공항·비행기 시각을 적어요. 숙소를 옮기는 여행이면 숙소를 최대 3곳까지 날짜별로 넣을 수 있어요. 숙소마다 근처 도시를 당일치기로 최대 3곳 고를 수 있어요.",
    note: "첫날과 마지막 날은 숙소 도시에서 보내고, 당일치기는 그 사이 날에 들어가요. 숙소를 옮기는 날은 체크아웃 → 이동 → 새 숙소에 짐 맡기기 → 관광 순서로 짜고, 이동 시간과 운임도 일정과 교통비에 넣어요.",
    images: [["conditions", "간사이 권역을 고른 뒤 도착·출발 공항과 비행기 시각을 입력해요."]],
  },
  {
    title: "취향 고르기",
    content: [
      "누구와 가는지 (혼자·친구·연인·아이 동반·부모님)",
      "여행 스타일 (대표 명소 위주·반반·덜 알려진 곳), 하루 시작 시각, 밤 일정",
      "피하고 싶은 것 (계단·오르막, 오래 걷기, 비싼 입장료)",
      "이미 다녀온 곳 빼기",
      "음식: 좋아하는·피하는 음식, 알레르기, 유명 맛집·가성비, 술, 흡연석 피하기, 한국어 메뉴",
      "고르지 않은 항목은 기본값으로 짜요. 언제든 바꿀 수 있어요.",
    ],
    images: [["taste-options", "여행 취향에서 동행과 관심사를 고르고, 여행 스타일을 정해요."]],
  },
  {
    title: "짜는 방식 고르기",
    content: [
      "자동으로 짜기: 짧은 취향 대화 뒤에 TabiMate가 날짜별 일정을 만들어요.",
      "직접 짜기: 가고 싶은 곳을 날마다 직접 넣고, 시간 계산·이동 경로·식당 추천은 TabiMate가 도와요. 여행을 여러 번 다녀 봤다면 이쪽이 편해요.",
      "자동으로 만든 일정도 나중에 직접 고칠 수 있어요.",
    ],
    images: [],
  },
  {
    title: "취향 대화 (자동으로 짜기)",
    content: "채팅으로 조건 화면에서 고르지 않은 것만 두세 가지 물어봐요. 먹고 싶은 음식, 도착·출발 시각(비행기 시각을 안 넣었을 때), 걷는 양, 식비, 꼭 가고 싶은 곳 같은 것이에요. 가고 싶은 곳은 이름이나 구글 지도 링크로 말하면 일정에 꼭 넣어요.",
    note: "어느 정도 들으면 \"이제 일정을 만들어 드릴까요?\" 하고 먼저 물어봐요. 남은 질문에는 답하지 않아도 돼요.",
    images: [["preferences", "채팅에 먹고 싶은 음식이나 가고 싶은 곳을 말하면 ‘파악한 취향’에서 반영된 내용을 볼 수 있어요."]],
  },
  {
    title: "일정 만들기",
    content: "하루마다 관광지, 점심, 쉬는 시간 카페, 저녁이 시간 순서대로 짜여요. 장소마다 고른 이유가 칩으로 붙어요. 예를 들면 대표 명소, 관심사, 걸어서 5분이에요. 채팅에는 ‘이렇게 짰어요’ 요약이 나와요. 관심사와 취향을 어떻게 반영했는지, 시간이 모자라 빠진 곳이 있는지 볼 수 있어요.",
    images: [["generating", "일정을 요청하면 생성 진행 상황이 표시돼요."], ["day", "완성된 일정에서 날짜별 방문 순서와 이동 시간을 확인해요."], ["place", "장소의 ‘상세 보기’에서 방문 시각과 체류 시간을 확인해요."]],
  },
  {
    title: "직접 짜기",
    content: [
      "날짜를 고르고 장소를 넣어요. 이름으로 검색하거나, 추천 목록에서 고르거나, 구글 지도 링크를 붙여 넣으면 돼요.",
      "넣을 때마다 도착 시각, 이동 시간, 경고(그날 휴무, 시간 초과, 너무 먼 곳)를 다시 계산해요.",
      "점심·저녁·카페는 자동으로 채우지 않아요. 그 자리 동선 근처 추천 목록에서 고르면 돼요.",
      "머무는 시간을 바꿀 수 있고, ‘동선 정리’를 누르면 식당 자리는 그대로 두고 관광지 순서만 짧게 맞춰요.",
      "근처 다른 도시의 장소를 넣으면 역까지 가는 이동을 알아서 붙여요.",
    ],
    images: [["manual-search", "‘일정에 장소 추가’에서 이름을 검색하고 원하는 장소를 골라요."], ["manual-add", "선택한 장소의 머무는 시간을 확인하고 ‘일정에 넣기’를 눌러요."]],
  },
  {
    title: "마음대로 고치기",
    content: [
      "버튼으로 바꾸기, 빼기, 순서 바꾸기, 다른 날로 옮기기, 추가하기(검색·구글 지도 링크), 머무는 시간 바꾸기",
      "채팅으로 말하기: “3일차 점심 라멘으로 바꿔줘”, “2일차는 지브리 파크만 갈래”, “후시미 이나리 4일차로 옮겨줘”, “2일차 제목 교토 산책으로”",
      "한 번에 여러 개를 말하면 목록으로 보여 주고, 확인한 뒤에 바꿔요. 잘못 바뀌면 “방금 거 취소”라고 하면 돼요.",
      "비가 오는 날은 실내 대안 보기",
      "고칠 때마다 버전이 남아서 언제든 예전 일정으로 되돌릴 수 있어요.",
    ],
    images: [["choices", "채팅으로 ‘2일차 점심 초밥 먹을래’라고 말하고 후보를 골라요."], ["changed", "선택한 식당과 다시 계산한 시간이 채팅에 표시돼요."]],
  },
  {
    title: "이동 경로 선택과 확인",
    content: "일정표의 ‘이동 경로 선택’에서 원하는 경로를 눌러요. 대안이 있는 구간은 최대 3개까지 비교할 수 있어요. 경로를 바꾸면 지도에 그려진 선과 카드의 승하차 역, 환승 횟수, 도보 거리도 함께 바뀌어요.",
    note: "당일치기 날에는 숙소에서 출발역까지의 경로도 확인할 수 있어요. ‘길찾기’를 누르면 Google 지도에서 열려요.",
    images: [
      ["route-direct", "교토역에서 ‘추천 · 직통’을 고르면 EX100번 버스로 두 정거장을 간 뒤, 기요미즈도리에서 내려 목적지까지 547m 걸어요."],
      ["route-rail", "같은 구간에서 ‘전철만 · 1번 환승’을 고르면 도후쿠지에서 갈아타고 기요미즈고조에서 내려요. 목적지까지 도보 거리는 1,266m예요."],
      ["route", "일정표에서 장소나 대중교통 이동 카드를 누르면 해당 구간이 지도에 강조돼요."],
    ],
  },
  {
    title: "장소 정보와 편의시설",
    content: [
      "관광지 상세: 사진, 운영 시간, 휴관일, 입장료, 예약 안내, 공식 링크. Google 리뷰와 사진은 ‘리뷰 보기’를 누르면 볼 수 있어요.",
      "식당 상세: 장르, 예산(엔과 원), 휴무 요일, 가까운 역, 한국어 메뉴 여부. 한국인 리뷰에서 주의할 내용이 보이면 함께 알려 드려요.",
      "편의시설: 숙소나 고른 장소 근처의 편의점, ATM, 코인로커, 환전소, 관광 안내소, 화장실을 지도에서 찾아요.",
    ],
    images: [["place", "장소의 ‘상세 보기’에서 운영 정보와 고른 이유를 확인해요."], ["facilities", "지도에서 기준 숙소를 확인하고 ‘편의점’을 누르면 주변 점포의 이름과 위치가 표시돼요."]],
  },
  {
    title: "비용 확인",
    content: "플래너 상단에서 ‘식비·교통비’를 누르세요. 먼저 여행 전체 예상 금액을 보고, 날짜별 식비에서 각 끼니의 예산을 확인하세요. 교통비에는 1일권, 당일치기 왕복, 숙소를 옮길 때의 이동 운임도 반영돼요.",
    images: [["budget-overview", "예상 식비와 교통비를 각각 확인하고, 아래 ‘식비 + 교통비’에서 일행 전체의 예상 합계를 보세요."]],
  },
  {
    title: "포스터와 인쇄용 일정표",
    content: "여행 지도 포스터를 그려 드리고, 상세 일정표는 인쇄하거나 PDF로 저장할 수 있어요.",
    images: [["poster", "스타일과 캐릭터를 정해 포스터를 만들고, 생성이 끝나면 ‘PDF로 저장 (전체)’를 눌러요."]],
  },
];

const criteria = [
  { name: "관광지", icon: "pin", question: "어떤 관광지가 내 일정에 들어가나요?", rules: [
    ["장소 선택", "도시의 대표 명소를 먼저 챙겨요. 평점(리뷰 수가 적으면 덜 믿어요)과 인지도를 함께 점수로 보고, 비슷한 곳이 한 날에 몰리지 않게 조절해요."],
    ["관심사와 취향", "고른 관심사(전통 명소·자연·박물관·야경·쇼핑·테마파크·온천·애니·음식)에 맞는 곳을 우선해요. 동행·여행 스타일·피하고 싶은 것은 점수에만 반영해요. 그래서 맞는 곳이 모자라도 일정이 비지 않아요."],
    ["다녀온 곳", "취향에서 고른 ‘이미 다녀온 곳’은 후보에서 빼요."],
    ["하루 방문 수", "숙소 도시에서는 야경을 포함해 3~5곳, 당일치기에서는 2~3곳을 여행 속도에 맞춰요."],
    ["운영 일정", "요일 휴관, 계절 개방, 연말연시 휴무로 그날 닫는 곳은 빼요. 대표 명소가 닫는 날은 그 지역을 다른 날로 옮겨요. 예약이 필요한 곳은 그날 일정에 안내해요."],
    ["하루짜리 장소와 온천", "USJ나 디즈니처럼 하루를 보내는 테마파크는 그날 한 곳만 넣어요. 유후인·벳푸·하코네에서는 당일 온천을 하나 넣어요."],
  ] },
  { name: "식당", icon: "food", question: "점심과 저녁은 어떻게 고르나요?", rules: [
    ["동선과 예산", "앞뒤 장소의 중간쯤에서 평점이 높고 예산에 맞는 식당을 찾아요. 비슷하면 가까운 곳이 먼저예요. 후보가 적으면 1.5km까지 넓히고, 그래도 없으면 예산을 조금 올리거나 체인점을 살펴봐요."],
    ["음식 취향", "먹고 싶은 음식을 우선하고, 같은 음식이 연달아 나오지 않게 해요. 유명 맛집·가성비·한국어 메뉴를 고르면 그런 곳에 점수를 더해요. 피할 음식과 알레르기는 식당 종류로 구분할 수 있는 범위에서 빼요. 재료는 주문 전에 가게에 확인해 주세요."],
    ["방문 조건", "그날이 정기 휴일인 식당, 서서 마시는 가게, 예약만 받는 곳은 빼요. 술을 안 마신다고 하면 이자카야·바를, 흡연석을 피한다고 하면 전 좌석 흡연인 곳을 빼요."],
    ["다른 선택지", "식당마다 다른 후보 2곳도 함께 보여 드려요."],
  ] },
  { name: "쉬는 시간 카페", icon: "coffee", question: "카페는 언제 들르나요?", rules: [
    ["시간", "점심과 저녁 사이, 오후 3시 전후에 한 번 쉬어 가요. 취향에서 카페를 끄면 넣지 않아요."],
    ["위치", "그날 동선 가까이에서 카페를 찾아요. 근처에 마땅한 곳이 없으면 체인 카페를 넣어요."],
  ] },
  { name: "동선과 시간", icon: "clock", question: "장소 순서와 이동 시간은 어떻게 정하나요?", rules: [
    ["방문 순서", "가까운 지역끼리 하루로 묶고, 이동이 짧은 순서로 배치해요."],
    ["이동 수단", "가까우면 걷고 멀면 대중교통으로 계산해요. 오래 걷기를 피한다고 하면 걷는 거리를 줄여요."],
    ["경로 고르기", "갈아타기가 적은 길 → 덜 걷는 길 → 빠른 길 순서로 골라요. 전철 우선이나 버스 우선을 고르면 같은 조건에서 그쪽을 먼저 보여 줘요."],
    ["첫날과 마지막 날", "비행기 도착·출발 시각, 짐 맡기기, 체크아웃 시간을 일정에 반영해요."],
    ["당일치기와 숙소 이동", "당일치기는 돌아올 시간을 남기고 마쳐요. 숙소를 옮기는 날은 이동 시간만큼 관광을 줄여요."],
  ] },
  { name: "바꾸기·추가 후보", icon: "calendar", question: "바꾸거나 넣을 때 후보는 어떻게 보여 주나요?", rules: [
    ["관광지 후보", "같은 지역과 가까운 곳(3km 안)을 먼저 최대 10곳, 그 뒤에 같은 도시의 다른 지역을 추천순으로 이어서 최대 20곳까지 보여 줘요. 목록에 있는 곳은 멀어도 고를 수 있어요."],
    ["식당·카페 후보", "그 자리 동선 근처에서 최대 10곳을 보여 줘요. 너무 적으면 1.5km까지 넓혀서 찾아요."],
    ["정렬", "추천순이에요. 일정을 만들 때와 같은 점수를 써요. 식당은 거리도 점수에 들어가서 비슷하면 가까운 곳이 위에 와요."],
    ["빼는 곳", "이미 일정에 있는 곳, 바꾸면서 뺀 곳, 그날 닫는 곳은 후보에 나오지 않아요."],
  ] },
  { name: "추천 제외와 AI", icon: "info", question: "어떤 장소가 빠지고, AI는 무엇을 하나요?", rules: [
    ["운영 상태", "폐업했거나 장기 휴관 중인 곳은 빼요."],
    ["장소 성격", "관광지로 보기 어려운 곳, 성인 시설, 일부 역사적으로 민감한 장소는 추천하지 않아요. 구글 지도 링크로 넣을 때도 같은 기준으로 확인해요."],
    ["AI가 하는 일", "AI는 취향 대화와 채팅의 말을 알아듣고 설명 글을 써요. 장소 고르기, 시간 계산, 일정 변경은 정해진 규칙으로 서버가 해요. 채팅으로 바꿀 때는 먼저 무엇을 바꿀지 보여 주고, 확인한 뒤에 바꿔요."],
  ] },
];

function GuideImage({ src, alt, title }) {
  const dialog = useRef(null);
  const headingId = useId();
  return <>
    <button type="button" className="guide-image-trigger" aria-label={`${title} 크게 보기`}
      aria-haspopup="dialog" onClick={() => dialog.current.showModal()}>
      <img src={src} alt={alt} />
      <span className="guide-enlarge" aria-hidden="true">크게 보기 ↗</span>
    </button>
    {createPortal(<dialog ref={dialog} className="tabi-poster-dialog guide-image-dialog" aria-labelledby={headingId}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current.close();
      }}>
      <header><h2 id={headingId}>{title}</h2>
        <form method="dialog"><button>닫기</button></form>
      </header>
      <img src={src} alt={alt} loading="lazy" />
    </dialog>, document.body)}
  </>;
}

const topicAnswers = {
  "관광지": "대표 명소와 내 관심사를 함께 보고, 방문하는 날에 갈 수 있는 곳을 골라요.",
  "식당": "앞뒤 장소 사이에서 예산과 음식 취향에 맞는 식당을 찾아요.",
  "쉬는 시간 카페": "카페를 선택했다면 오후 동선 가까이에서 쉬어 가요.",
  "동선과 시간": "가까운 장소끼리 묶고, 비행기와 숙소 이동 시간을 고려해요.",
  "바꾸기·추가 후보": "가까운 곳부터 살펴보고, 다른 지역은 이동 시간과 일정 종료 시각을 비교해 고를 수 있어요.",
  "추천 제외와 AI": "AI가 취향을 정리하면 서버가 운영 상태와 추천 규칙을 확인해 일정을 짜요.",
};

function GuidePicker({ label, items, value, onChange }) {
  return <label className="guide-picker">{label}
    <select value={value} onChange={event => onChange(Number(event.target.value))}>
      {items.map((item, index) => <option key={item} value={index}>{item}</option>)}
    </select>
  </label>;
}

function RecommendationGuide() {
  const [selected, select] = useState(0);
  const topic = criteria[selected];
  return <div className="criteria-reader">
    <GuidePicker label="추천 주제" items={criteria.map(item => item.name)} value={selected} onChange={select} />
    <nav aria-label="추천 기준 주제">{criteria.map(({ name, icon }, index) =>
      <button key={name} type="button" aria-pressed={index === selected} onClick={() => select(index)}><PanelIcon name={icon}/>{name}</button>
    )}</nav>
    <section key={topic.name} className="criteria-sheet" aria-labelledby="criteria-question">
      <div><h2 id="criteria-question" aria-live="polite">{topic.question}</h2>
        <p className="criteria-answer">{topicAnswers[topic.name]}</p>
        <dl>{topic.rules.map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>
      </div>
      {topic.name === "바꾸기·추가 후보" && <figure>
        <GuideImage src="/assets/guide/candidate-region.png" title="금각사 추가 후보" alt="금각사까지 대중교통 36분, 체류 50분, 추가하면 일정 종료가 약 96분 늦어지는 예시" />
        <figcaption>금각사까지 가는 데는 36분, 머무는 데는 50분이 걸려요. 추가하기 전에 ‘일정 영향’에서 하루가 얼마나 길어지는지 확인하세요.</figcaption>
      </figure>}
      {selected === 0 && <figure>
        <GuideImage src="/assets/guide/place.png" title="우메다 공중정원 전망대 상세 화면" alt="우메다 공중정원 전망대의 대표 명소와 관심사: 야경 표시" />
        <figcaption>우메다 공중정원 전망대에는 ‘대표 명소’와 ‘관심사: 야경’이 표시돼요. 장소 상세에서 내 일정에 들어간 이유를 확인하세요.</figcaption>
      </figure>}
      {selected === 1 && <figure>
        <GuideImage src="/assets/guide/restaurant.png" title="식당 리뷰 참고 표시 예시" alt="식당 이름과 사진, 주소를 흐린 예시 화면. 리뷰 참고 · 불친절 경험 옆에 다른 식당 보기 버튼이 있어요." />
        <figcaption>리뷰에서 불친절을 겪었다는 후기가 확인되면 ‘리뷰 참고 · 불친절 경험’이 표시돼요. 옆의 ‘다른 식당 보기’를 눌러 후보를 비교할 수 있어요.</figcaption>
      </figure>}
    </section>
    <aside><PanelIcon name="info"/><strong>방문 전 확인</strong> 이동 시간·노선·운임은 예상치예요. 영업시간과 휴무, 교통편은 출발 전에 한 번 더 확인해 주세요.</aside>
  </div>;
}

function Content({ value }) {
  return Array.isArray(value) ? <ul>{value.map(item => <li key={item}>{item}</li>)}</ul> : <p>{value}</p>;
}

const imageLabels = {
  "route-direct": "추천 · 직통", "route-rail": "전철만 · 1번 환승", route: "지도에서 구간 확인",
  facilities: "편의시설 지도",
  "manual-search": "장소 검색", "manual-add": "일정에 넣기",
  generating: "생성 중", day: "하루 일정", place: "장소 상세",
  choices: "변경 후보 고르기", changed: "변경 결과 확인",
};

function GuideWalkthrough() {
  const [step, setStep] = useState(0);
  const [shot, setShot] = useState(0);
  const { title, content, note, images } = steps[step];
  const current = images[shot];
  function selectStep(index) {
    setStep(index);
    setShot(0);
  }

  return <div className="guide-reader">
    <GuidePicker label="단계 선택" items={steps.map((item, index) => `${index + 1}. ${item.title}`)} value={step} onChange={selectStep} />
    <nav aria-label="이용 방법 목차">
      {[["여행 준비", 0, 3], ["일정 만들기", 3, 6], ["확인·수정", 6, steps.length]].map(([label, start, end]) =>
        <div className="guide-stage" key={label}>
          <h3>{label}</h3>
          {steps.slice(start, end).map(({title: name}, offset) => {
            const index = start + offset;
            return <button key={name} aria-current={step === index ? "step" : undefined} onClick={() => selectStep(index)}>
              <span>{String(index + 1).padStart(2, "0")}</span>{name}
            </button>;
          })}
        </div>)}
    </nav>
    <section className="guide-leaf" aria-labelledby="guide-step-title">
      <header><div><small>{step + 1} / {steps.length}단계</small>
        <h2 id="guide-step-title" aria-live="polite">{title}</h2></div>
        <div className="guide-pager"><button disabled={step === 0} onClick={() => selectStep(step - 1)}>← 이전 단계</button>
        {step < steps.length - 1 ? <button aria-label={`다음 단계: ${steps[step + 1].title}`} onClick={() => selectStep(step + 1)}>다음 단계 →</button>
          : <Link to="/trips/new">새 여행 만들기 →</Link>}</div>
      </header>
      <div key={title} className="guide-step-body">
      <div className="guide-instructions"><Content value={content} />
      {note && <aside>{note}</aside>}</div>
      {current && <div className="guide-frame">
        {images.length > 1 && <div className="guide-shot-options" role="group" aria-label="예시 화면 선택">
          {images.map(([key], index) => <button key={key} aria-pressed={shot === index}
            onClick={() => setShot(index)}>{imageLabels[key]}</button>)}
        </div>}
        <figure><GuideImage src={`/assets/guide/${current[0]}.png`} title={`${title} 예시`} alt={current[1]} />
          <figcaption>{current[1]}</figcaption></figure>
      </div>}
      </div>

    </section>
  </div>;
}

export default function GuidePage() {
  const showCriteria = useLocation().hash === "#criteria";
  useEffect(() => { window.scrollTo(0, 0); }, [showCriteria]);

  return <>
    <PublicHeader />
    <main className="tabi-public postcard-guide">
      <header className="guide-cover">
        <div><p className="guide-label">{showCriteria ? "추천 기준" : "이용 방법"}</p>
          <h1>{showCriteria ? "왜 이 장소를 골랐을까요?" : "나만의 일본 여행 만들기"}</h1>
          <p>{showCriteria ? ATTRACTION_SCOPE : "처음이라면 여행 조건부터 시작하세요. 궁금한 단계만 골라 볼 수도 있어요."}</p>
        </div>
        <img src={showCriteria ? "/assets/postcards/kyoto-scene.jpg" : "/assets/postcards/japan-postcards.webp"} alt="" />
      </header>
      {showCriteria ? <RecommendationGuide /> : <GuideWalkthrough />}
      <div className="tabi-guide-actions"><Link to="/trips/new">새 여행 만들기 →</Link><Link to={showCriteria ? "/guide" : "/guide#criteria"}>{showCriteria ? "이용 방법 보기" : "추천 기준 보기"}</Link></div>
    </main>
  </>;
}
