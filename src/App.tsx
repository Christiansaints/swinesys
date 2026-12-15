import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from 'sonner';
import DashboardLayout from "./layouts/DashboardLayout";
import Login from "./pages/Login";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider } from "./contexts/AuthContext";
import PWAInstallBanner from "./components/PWAInstallBanner";

const BreedingStock = lazy(() => import("./pages/BreedingStock"));
const StaffIndexRedirect = lazy(() => import("./components/staff/StaffIndexRedirect"));
const Mating = lazy(() => import("./pages/Mating"));
const FarrowRecords = lazy(() => import("./pages/FarrowRecords"));
const WeaningRecords = lazy(() => import("./pages/WeaningRecords"));
const HealthMedication = lazy(() => import("./pages/HealthMedication"));
const BreedingDates = lazy(() => import("./pages/BreedingDates"));
const SalesRecord = lazy(() => import("./pages/SalesRecord"));
const ProductionSummary = lazy(() => import("./pages/ProductionSummary"));
const FeedingSchedule = lazy(() => import("./pages/FeedingSchedule"));
const PerformanceData = lazy(() => import("./pages/PerformanceData"));
const IncomeExpenditure = lazy(() => import("./pages/IncomeExpenditure"));
const Settings = lazy(() => import("./pages/Settings"));
const BatchHealthSettings = lazy(() => import("./pages/BatchHealthSettings"));
const Survey = lazy(() => import("./pages/Survey"));
const PigletHistory = lazy(() => import("./pages/PigletHistory"));
const PrivacyNotice = lazy(() => import("./pages/PrivacyNotice"));

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<div role="status" className="p-8 text-center">Loading SwineSys…</div>}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/privacy" element={<PrivacyNotice />} />
          
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<DashboardLayout />}>
              {/* Accessible to both admin and staff */}
              <Route index element={<StaffIndexRedirect />} />
              <Route path="breeding-stock" element={<BreedingStock />} />
              <Route path="mating" element={<Mating />} />
              <Route path="health" element={<HealthMedication />} />
              <Route path="settings" element={<Settings />} />
              <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                <Route path="settings/batch-health" element={<BatchHealthSettings />} />
              </Route>
              <Route path="breeding-dates" element={<BreedingDates />} />
              <Route path="sales" element={<SalesRecord />} />
              <Route path="feeding" element={<FeedingSchedule />} />
              <Route path="surveys" element={<Survey />} />
              <Route path="piglet-history" element={<PigletHistory />} />

              {/* Previously Admin only routes, now accessible to staff */}
              <Route path="farrow-records" element={<FarrowRecords />} />
              <Route path="weaning-records" element={<WeaningRecords />} />
              <Route path="production" element={<ProductionSummary />} />
              <Route path="performance" element={<PerformanceData />} />
              <Route path="financials" element={<IncomeExpenditure />} />
            </Route>
          </Route>
          
          {/* Fallback route */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
      <Toaster position="top-right" richColors toastOptions={{ style: { width: '90vw', maxWidth: '360px' } }} />
      <PWAInstallBanner />
    </AuthProvider>
  );
}

export default App;

