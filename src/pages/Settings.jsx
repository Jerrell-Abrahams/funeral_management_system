import { Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../lib/theme';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

export function Settings() {
  const { session } = useAuth();
  const [theme, toggleTheme] = useTheme();

  return (
    <>
      <h2 className="text-xl font-semibold text-text">Settings</h2>

      {/* The theme applies the moment you click it and is stored per device, so it is a
          card of its own rather than a field inside a form with a Save button. */}
      <Card className="flex max-w-3xl items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-text">Appearance</h3>
          <p className="text-xs text-muted">
            Currently {theme}. Remembered on this device only — it is not part of your account.
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={toggleTheme}>
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          Switch to {theme === 'dark' ? 'light' : 'dark'}
        </Button>
      </Card>

      <Card className="max-w-3xl">
        <h3 className="text-sm font-semibold text-text">Account</h3>
        <p className="mt-1 text-xs text-muted">
          Signed in as {session?.user?.email}. To add a colleague or reset a password, create
          the account in the Supabase dashboard — this app has no self-registration.
        </p>
      </Card>
    </>
  );
}
