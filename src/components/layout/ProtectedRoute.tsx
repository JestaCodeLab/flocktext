import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { useIdleLogout } from '@/hooks/useIdleLogout';
import { IdleLogoutModal } from '@/components/layout/IdleLogoutModal';

export function ProtectedRoute() {
  const session = useAuthStore((s) => s.session);
  const accessToken = useAuthStore((s) => s.accessToken);

  const idleExpired = useAuthStore((s) => s.idleExpired);
  useIdleLogout();

  // Rendered instead of the page, so nothing behind the modal exists to reach.
  if (idleExpired) return <IdleLogoutModal />;

  if (!session || !accessToken) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
