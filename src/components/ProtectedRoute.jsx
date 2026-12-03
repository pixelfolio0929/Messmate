import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function ProtectedRoute({ children, requireHousehold = true }) {
  const { loading, user, activeHousehold } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#16A34A] border-t-transparent" />
          <p className="text-sm font-medium text-[#64748B]">Loading MessMate...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location.pathname + location.search }} replace />
  }

  if (requireHousehold && !activeHousehold) {
    return <Navigate to="/onboarding" replace />
  }

  return children
}
