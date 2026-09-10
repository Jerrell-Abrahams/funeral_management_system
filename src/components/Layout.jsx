import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  CalendarDays, Users, SlidersHorizontal, ChevronsUpDown, LogOut, Menu, Plus,
  PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './ui/DropdownMenu';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Skeleton } from './ui/Skeleton';
import { cn } from './ui/cn';
import { SprigMark } from './SprigMark';

// Services is the index rather than a dashboard: the question this app is opened to answer
// is always "what is coming up", and a summary screen on top of one list would be a second
// place to read the same rows.
const nav = [
  { to: '/', label: 'Services', icon: CalendarDays, end: true },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/settings', label: 'Settings', icon: SlidersHorizontal },
];

// The builder is the one screen whose content has a fixed physical width -- an A4 sheet --
// so every pixel the chrome gives back is pixels of pamphlet. At 1440px, collapsing the
// sidebar and lifting the content cap takes the preview from 0.61 scale to 0.73.
const isBuilder = (pathname) => pathname.startsWith('/pamphlets/');

function NavItem({ to, label, icon: Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex h-8 items-center gap-2.5 rounded-md px-[9px] text-[13px] no-underline transition-colors',
          isActive ? 'bg-raised font-medium text-text' : 'font-normal text-muted hover:bg-raised'
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon size={18} className={isActive ? 'text-accent' : 'text-dim'} />
          {label}
        </>
      )}
    </NavLink>
  );
}

// Boot placeholder for <main> only -- the sidebar, header and crumb are the real thing, so
// there is no second copy of the chrome to keep in sync. Shaped after the services list
// because that is where "/" lands; every page then swaps in its own skeletons.
function BootContent() {
  return (
    <>
      <Skeleton className="h-7 w-36" />
      <Card className="p-0">
        <Skeleton className="h-10 w-full rounded-b-none" />
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="border-t border-border px-4 py-[var(--rp)]">
            <Skeleton className="h-3 w-48" />
          </div>
        ))}
      </Card>
    </>
  );
}

// `loading` is the app boot gate (ProtectedRoute owns it): chrome renders, content does
// not. The outlet is withheld rather than hidden -- mounting a page before the session
// resolves would fire its queries unauthenticated.
export function Layout({ loading }) {
  const { session, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // useOutlet(), not <Outlet />. Outlet resolves the match from route context at render
  // time, so the copy AnimatePresence holds mounted during the exit would re-render with
  // the *new* match -- you would watch the incoming page fade out. useOutlet returns a
  // concrete element captured at this render, which is what the exiting frame needs.
  const outlet = useOutlet();

  // Detail routes name the singular thing, matched before the lists so /services/:id does
  // not fall through to the plain "Services" label.
  const screenTitle =
    /^\/services\/./.test(pathname) ? 'Service'
    : /^\/clients\/./.test(pathname) ? 'Client'
    : /^\/pamphlets\/./.test(pathname) ? 'Pamphlet'
    : nav.find((l) => (l.end ? pathname === l.to : pathname.startsWith(l.to)))?.label || 'Admin';

  const email = session?.user?.email || '';
  const initials = email.slice(0, 2).toUpperCase();

  // Below lg the sidebar is a drawer. Closing on every navigation is the whole of its
  // state management -- tapping a link there is always "go there and get out of my way".
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);

  // Three-state on purpose. `null` means "no opinion, follow the route", which is what lets
  // the builder auto-collapse while an explicit choice still wins and survives a reload.
  // Stored per device like the theme, and reset on leaving the builder so a collapse made
  // there does not silently follow you back to the services list.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      const stored = localStorage.getItem('sidebar');
      return stored === null ? null : stored === 'collapsed';
    } catch {
      return null;
    }
  });

  const builder = isBuilder(pathname);
  const sidebarHidden = collapsed === null ? builder : collapsed;

  // Only on the transition out of the builder. Firing whenever `!builder` meant it ran on
  // first mount too, so a stored preference was applied for one frame and then thrown away
  // -- the sidebar visibly slid open on every page load and the localStorage write was
  // dead for every route except the builder.
  const wasBuilder = useRef(builder);
  useEffect(() => {
    if (wasBuilder.current && !builder) setCollapsed(null);
    wasBuilder.current = builder;
  }, [builder]);

  const toggleSidebar = () => {
    const next = !sidebarHidden;
    setCollapsed(next);
    try {
      localStorage.setItem('sidebar', next ? 'collapsed' : 'open');
    } catch {
      // Private mode rejects writes; the toggle still works for this session.
    }
  };

  // Widening past lg hides the drawer by CSS but leaves Radix's scroll lock on, which
  // reads as a frozen page. Closing it on the breakpoint crossing is the whole fix.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 64rem)');
    const close = () => mq.matches && setMenuOpen(false);
    mq.addEventListener('change', close);
    return () => mq.removeEventListener('change', close);
  }, []);

  // One copy of the sidebar body, rendered by the desktop <aside> or by the drawer. The
  // drawer's Dialog.Portal only mounts while open, so this is never in the tree twice.
  const sidebar = (
    <>
      <div className="flex items-center gap-2.5 border-b border-border px-4 pb-3.5 pt-[18px]">
        <SprigMark size={15} className="flex-none text-gold" />
        <span className="text-[13.5px] font-semibold tracking-tight text-text">Funeral Services</span>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2.5 pt-3">
        {nav.map((l) => (
          <NavItem key={l.to} {...l} />
        ))}
      </nav>

      <div className="border-t border-border p-2.5">
        {loading ? (
          <div className="flex items-center gap-2.5 px-[9px] py-2">
            <Skeleton className="h-6 w-6 flex-none rounded-full" />
            <div className="flex flex-col gap-1">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-2.5 w-10" />
            </div>
          </div>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex w-full items-center gap-2.5 rounded-md px-[9px] py-2 text-left transition-colors hover:bg-raised">
                <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-ink">
                  {initials}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[12.5px] font-medium text-text">{email}</span>
                  <span className="text-[11px] text-dim">Staff</span>
                </span>
                <ChevronsUpDown size={16} className="ml-auto flex-none text-dim" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={logout} className="flex items-center gap-2 text-bad">
                <LogOut size={15} />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-bg text-text">
      <motion.aside
        animate={{ width: sidebarHidden ? 0 : 236 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        // overflow-hidden so the 236px-wide contents clip cleanly as the width animates
        // rather than spilling over the main column mid-transition.
        className="sticky top-0 hidden h-screen flex-none flex-col overflow-hidden border-r border-border bg-panel lg:flex"
      >
        <div className="flex h-full w-[236px] flex-col">{sidebar}</div>
      </motion.aside>

      {/* Radix Dialog rather than a hand-rolled translate: focus trap, Escape, background
          scroll lock and the exit animation all come with it, and it is already a
          dependency for every modal in the app. */}
      <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out lg:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 flex w-[236px] flex-col border-r border-border bg-panel focus:outline-none data-[state=open]:animate-drawer-in data-[state=closed]:animate-drawer-out lg:hidden"
          >
            <Dialog.Title className="sr-only">Navigation</Dialog.Title>
            {sidebar}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-5 flex h-[54px] flex-none items-center gap-3 border-b border-border bg-bg px-4 sm:gap-3.5 sm:px-6">
          <button
            onClick={() => setMenuOpen(true)}
            aria-label="Open navigation"
            className="-ml-1.5 rounded-md p-1.5 text-muted transition-colors hover:bg-raised hover:text-text lg:hidden"
          >
            <Menu size={19} />
          </button>
          <button
            onClick={toggleSidebar}
            aria-label={sidebarHidden ? 'Show navigation' : 'Hide navigation'}
            title={sidebarHidden ? 'Show navigation' : 'Hide navigation'}
            aria-expanded={!sidebarHidden}
            className="-ml-1.5 hidden rounded-md p-1.5 text-muted transition-colors hover:bg-raised hover:text-text lg:block"
          >
            {sidebarHidden ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <div className="flex min-w-0 items-center gap-2 text-[13px]">
            <span className="truncate font-medium text-text">{screenTitle}</span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {/* ?new=1 is the whole of the cross-page contract: this navigates, Services
                opens its modal and strips the param so a refresh or a back button does not
                reopen it. */}
            <Button
              disabled={loading}
              aria-label="New service"
              className="max-sm:w-8 max-sm:px-0"
              onClick={() => navigate('/?new=1')}
            >
              <Plus size={16} /> <span className="max-sm:hidden">New service</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-7">
          {/* mode="wait" runs the exit to completion before the enter starts, which keeps
              both pages out of the flex flow at once -- an overlapping crossfade would
              need absolute positioning and would drop the gap rhythm below. The gap moves
              onto the animated div so exiting content keeps its spacing. */}
          <div className={cn('mx-auto', builder ? 'max-w-none' : 'max-w-[1240px]')}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={loading ? 'boot' : pathname}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -2 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="flex flex-col gap-[22px]"
              >
                {loading ? <BootContent /> : outlet}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}
