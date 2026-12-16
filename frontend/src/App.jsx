import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import DashboardPage from "./pages/dashboardPage";
import LoginPage from "./pages/loginPage";
import RecapPage from "./pages/recapPage";
import SettingsPage from "./pages/settingsPage";
import UnggahPage from "./pages/unggahPage";
import ProtectedRoute from "./components/protectedRoute";
import AuditLogPage from "./pages/auditLogPage";
import TransaksiPage from "./pages/transaksiPage";
import ResetPasswordPage from "./pages/resetPasswordPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/unggah"
          element={
            <ProtectedRoute>
              <UnggahPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/transaksi"
          element={
            <ProtectedRoute>
              <TransaksiPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rekapitulasi"
          element={
            <ProtectedRoute>
              <RecapPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/audit-log"
          element={
            <ProtectedRoute allowedRoles={["owner"]}>
              <AuditLogPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pengaturan"
          element={
            <ProtectedRoute allowedRoles={["owner"]}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
