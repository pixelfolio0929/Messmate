import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { ProtectedRoute } from './components/ProtectedRoute'
import { Layout } from './components/Layout'
import { AuthPage } from './pages/AuthPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { JoinInvitePage } from './pages/JoinInvitePage'
import { HomePage } from './pages/HomePage'
import { AddPurchasePage } from './pages/AddPurchasePage'
import { MonthlyExpensesPage } from './pages/MonthlyExpensesPage'
import { SettlementPage } from './pages/SettlementPage'

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/join/:token" element={<JoinInvitePage />} />
            <Route
              path="/onboarding"
              element={
                <ProtectedRoute requireHousehold={false}>
                  <OnboardingPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<HomePage />} />
              <Route path="add" element={<AddPurchasePage />} />
              <Route path="monthly" element={<MonthlyExpensesPage />} />
              <Route path="settlement" element={<SettlementPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  )
}

export default App
