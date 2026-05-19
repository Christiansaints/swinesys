import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from 'sonner';
import DashboardLayout from "./layouts/DashboardLayout";
import Dashboard from "./pages/Dashboard";
import BreedingStock from "./pages/BreedingStock";
import Mating from "./pages/Mating";
import FarrowRecords from "./pages/FarrowRecords";
import WeaningRecords from "./pages/WeaningRecords";
import HealthMedication from "./pages/HealthMedication";
import BreedingDates from "./pages/BreedingDates";
import SalesRecord from "./pages/SalesRecord";
import ProductionSummary from "./pages/ProductionSummary";
import FeedingSchedule from "./pages/FeedingSchedule";
import PerformanceData from "./pages/PerformanceData";
import IncomeExpenditure from "./pages/IncomeExpenditure";
import Settings from "./pages/Settings";
import Login from "./pages/Login";
import ProtectedRoute from "./components/ProtectedRoute";
import { AuthProvider } from "./contexts/AuthContext";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<DashboardLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="breeding-stock" element={<BreedingStock />} />
              <Route path="mating" element={<Mating />} />
              <Route path="farrow-records" element={<FarrowRecords />} />
              <Route path="weaning-records" element={<WeaningRecords />} />
              <Route path="health" element={<HealthMedication />} />
              <Route path="breeding-dates" element={<BreedingDates />} />
              <Route path="sales" element={<SalesRecord />} />
              <Route path="production" element={<ProductionSummary />} />
              <Route path="feeding" element={<FeedingSchedule />} />
              <Route path="performance" element={<PerformanceData />} />
              <Route path="financials" element={<IncomeExpenditure />} />
              <Route path="settings" element={<Settings />} />
            </Route>
          </Route>
          
          {/* Fallback route */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-right" richColors />
    </AuthProvider>
  );
}

export default App;

