import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({
  children,
  allowedRoles,
  redirectTo = '/organization',
}) {
  const { isAuthenticated, hasRole } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles?.length && !hasRole(...allowedRoles)) {
    return <Navigate to={redirectTo} replace />;
  }

  return children;
}