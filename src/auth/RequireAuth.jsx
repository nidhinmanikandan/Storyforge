import { LoaderCircle } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthContext'

export default function RequireAuth({ children }) {
  const { loading, authenticated, legacyDevAccess } = useAuth()

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-workspace text-muted">
        <div className="flex flex-col items-center gap-3">
          <LoaderCircle size={26} className="animate-spin text-accent" strokeWidth={1.8} />
          <span className="text-[11px] uppercase tracking-[0.22em]">Restoring your session</span>
        </div>
      </div>
    )
  }

  if (!authenticated && !legacyDevAccess) {
    return <Navigate to="/?instagram=login_required" replace />
  }

  return children
}
