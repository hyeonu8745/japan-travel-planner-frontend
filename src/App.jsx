import { lazy, Suspense, useSyncExternalStore } from "react";
import { getSession, subscribeSession } from "./auth/token";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Footer from "./components/Footer";
import "./styles/navigationMotion.css";
import DataSourcesPage from "./pages/DataSourcesPage";
import RequireAuth from "./auth/RequireAuth";
import AuthPage from "./pages/AuthPage";
import HomePage from "./pages/HomePage";
import NotFoundPage from "./pages/NotFoundPage";
import EntryLoading from "./components/EntryLoading";

const GuidePage = lazy(() => import("./pages/GuidePage"));
const PosterPage = lazy(() => import("./pages/PosterPage"));
const TripSetupPage = lazy(() => import("./pages/TripSetupPage"));
const TripsPage = lazy(() => import("./pages/TripsPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const PlannerPage = lazy(() => import("./pages/PlannerPage"));

export default function App() {
  const { message } = useSyncExternalStore(subscribeSession, getSession);
  const location = useLocation();
  const isPlanner = /^\/trips\/[^/]+\/planner\/?$/.test(location.pathname);
  if (message && location.pathname !== "/auth" && location.pathname !== "/data-sources") {
    return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />;
  }
  return (
    <div className={isPlanner ? "site-shell is-planner" : "site-shell"}>
    <div className="site-content">
    <Suspense fallback={<EntryLoading>화면을 여는 중…</EntryLoading>}>
    <Routes>
      {/* 누구나 */}
      <Route path="/" element={<HomePage />} />
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/data-sources" element={<DataSourcesPage />} />
      <Route path="/guide" element={<GuidePage />} />

      {/* 로그인 필요 */}
      <Route element={<RequireAuth />}>
        <Route path="/admin" element={<Suspense fallback={<EntryLoading>관리자 화면을 여는 중…</EntryLoading>}><AdminPage/></Suspense>}/>
        <Route path="/trips" element={<TripsPage />} />
        <Route path="/trips/new" element={<TripSetupPage />} />
        <Route path="/trips/:tripId/planner" element={
          <Suspense fallback={<EntryLoading>여행 플래너를 열고 있어요…</EntryLoading>}>
            <PlannerPage />
          </Suspense>
        } />
        <Route path="/trips/:tripId/poster" element={<PosterPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
    </div>
    {!isPlanner && <Footer />}
    </div>
  );
}
