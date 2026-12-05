import { Link, useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../api/client";
import { createTrip } from "../api/trips";
import TabiWordmark from "../components/TabiWordmark";
import "../styles/setupPostcards.css";
import TripConditionsForm from "../components/TripConditionsForm";

export default function TripSetupPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const carriedPrompt = location.state?.prompt; // 메인에서 들고 온 요청

  const handleSubmit = async (payload) => {
    const trip = await createTrip(payload);
    let manualError;
    if (payload.planMode === "MANUAL") {
      try { await apiRequest(`/api/trips/${trip.id}/itinerary/manual`, {method:"POST"}); }
      catch (error) { manualError = error.message; }
    }
    navigate(`/trips/${trip.id}/planner`, {
      state: { initialPrompt: payload.planMode === "MANUAL" ? undefined : carriedPrompt, manualError },
    });
  };

  return (
    <div className="setup-postcards">
      <header className="tabi-header setup-bar">
        <TabiWordmark />
        <Link to="/trips">내 여행</Link>
      </header>
      <main className="setup-spread">
        <div className="setup-cover">
          <img className="setup-cover-art" src="/assets/postcards/japan-postcards.webp" alt="" />
          <h1>여행 조건 입력</h1>
          <p>머물 도시와 날짜를 고르면 타비가 예산과 이동 시간을 고려해 일정을 짜요.</p>

          <nav aria-label="입력 항목 바로가기">
            <a href="#setup-basics">일정과 예산</a>
            <a href="#setup-destination">권역과 항공편</a>
            <a href="#setup-stays">숙소와 당일치기</a>
            <a href="#setup-preferences">여행 취향</a>
          </nav>
        </div>
        <section className="setup-sheet" aria-label="여행 조건 양식">
          <TripConditionsForm
            initialValues={location.state?.destination}
            submitLabel="조건 저장하고 시작하기 →"
            onSubmit={handleSubmit}
          />
        </section>
      </main>
    </div>
  );
}
