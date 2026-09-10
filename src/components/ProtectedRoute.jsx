import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button } from './ui/Button';
import { Layout } from './Layout';

export function ProtectedRoute({ children }) {
  const { session, isStaff, loading, logout } = useAuth();

  // The app boot gate. `children` is <Layout /> too, so React reconciles this in place
  // rather than remounting -- the sidebar and header you see here are the ones that stay,
  // and only the content area swaps once the session and staff flag land.
  if (loading) return <Layout loading />;
  if (!session) return <Navigate to="/login" replace />;

  // A real account on this Supabase project, but not on the parlour's staff list.
  if (!isStaff) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg p-6 text-center">
        <p className="max-w-[38ch] text-sm text-text">
          This account is not on the staff list for the funeral admin.
        </p>
        <Button variant="secondary" onClick={logout}>
          Log out
        </Button>
      </div>
    );
  }

  return children;
}
