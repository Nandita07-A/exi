import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ProtectedRoute } from './components/ProtectedRoute'
import AdminPage from './pages/Admin'
import AdminUsersPage from './pages/AdminUsers'
import AnalyticsPage from './pages/Analytics'
import BusPage from './pages/Bus'
import CityTwinPage from './pages/CityTwinPage'
import ComplaintDetailPage from './pages/ComplaintDetail'
import ComplaintsPage from './pages/Complaints'
import DashboardPage from './pages/Dashboard'
import EmergencyPage from './pages/Emergency'
import LandingPage from './pages/Landing'
import LoginPage from './pages/Login'
import NotFoundPage from './pages/NotFound'
import ProfilePage from './pages/Profile'
import RegisterPage from './pages/Register'
import RoadTracePage from './pages/RoadTrace'
import WastePage from './pages/Waste'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/city-twin" element={<CityTwinPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/roadtrace" element={<RoadTracePage />} />
        <Route path="/complaints" element={<ComplaintsPage />} />
        <Route path="/complaints/:id" element={<ComplaintDetailPage />} />
        <Route path="/bus" element={<BusPage />} />
        <Route path="/emergency" element={<EmergencyPage />} />
        <Route path="/waste" element={<WastePage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/admin" element={<ProtectedRoute roles={['admin', 'officer']}><AdminPage /></ProtectedRoute>} />
        <Route path="/admin/users" element={<ProtectedRoute roles={['admin']}><AdminUsersPage /></ProtectedRoute>} />
      </Route>

      <Route path="/app" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
