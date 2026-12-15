import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  PiggyBank,
  HeartHandshake,
  Baby,
  Milk,
  Stethoscope,
  CalendarDays,
  BadgeDollarSign,
  TrendingUp,
  Wheat,
  Activity,
  Wallet,
  Settings,
  Bell,
  Search,
  Menu,
  User,
  LogOut,
  History,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { isStaffRole } from "@/lib/roles";
import StaffBottomNav from "@/components/staff/StaffBottomNav";
import OfflineEntryStatus from "@/components/OfflineEntryStatus";
import { cn } from "@/lib/utils";
import api from '@/services/api';
import { methodLabel, riskLabel, type Assessment } from '@/lib/healthAssessment';
import AlertFactors from '@/components/AlertFactors';

const fullNavItems = [
  { title: "Dashboard", href: "/", icon: LayoutDashboard },
  { title: "Breeding Stock", href: "/breeding-stock", icon: PiggyBank },
  { title: "Mating", href: "/mating", icon: HeartHandshake },
  { title: "Farrow Records", href: "/farrow-records", icon: Baby },
  { title: "Weaning Records", href: "/weaning-records", icon: Milk },
  { title: "Piglet History", href: "/piglet-history", icon: History },
  { title: "Health & Medication", href: "/health", icon: Stethoscope },
  { title: "Breeding Dates", href: "/breeding-dates", icon: CalendarDays },
  { title: "Sales Record", href: "/sales", icon: BadgeDollarSign },
  { title: "Production Summary", href: "/production", icon: TrendingUp },
  { title: "Feeding Schedule", href: "/feeding", icon: Wheat },
  { title: "Performance Data", href: "/performance", icon: Activity },
  { title: "Income & Expenditure", href: "/financials", icon: Wallet },
  { title: "Settings", href: "/settings", icon: Settings },
];


export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const isStaff = isStaffRole(user?.role);
  const navItems = fullNavItems;
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<Array<Assessment & { batch_number: string }>>();
  const [notificationError, setNotificationError] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [results, setResults] = useState<Array<{ id: string; page: string; label: string; filter: string }>>();

  function searchRecords(event: React.FormEvent) {
    event.preventDefault();
    if (query.trim().length < 2) return;
    setSearchOpen(true);
    setSearchError(false);
    setResults(undefined);
    void api.get('/analytics/search', { params: { q: query.trim() } })
      .then(({ data }) => setResults(data)).catch(() => setSearchError(true));
  }

  function openNotifications() {
    setNotifOpen(true);
    setNotificationError(false);
    setNotifications(undefined);
    void api.get('/analytics/notifications').then(({ data }) => setNotifications(data))
      .catch(() => setNotificationError(true));
  }

  const handleLogout = () => {
    logout();
  };

  function renderSidebar(onNavClick?: () => void) {
    const mainItems = navItems;
    

    const renderItem = (item: typeof fullNavItems[0], index: number, delayOffset: number = 0) => {
      const isActive = location.pathname === item.href;
      return (
        <Link
          key={item.title}
          to={item.href}
          onClick={onNavClick}
          style={{ animationDelay: `${(index + delayOffset) * 30}ms` }}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 transition-all min-h-11 animate-in slide-in-from-left-4 fade-in duration-500 fill-mode-backwards ${
            isActive
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          <item.icon className="h-4 w-4" />
          {item.title}
        </Link>
      );
    };

    return (
      <div className="flex h-full flex-col gap-4 bg-white dark:bg-slate-900">
        <div className="flex h-[60px] items-center px-6 font-bold text-xl text-primary border-b border-slate-200/90 dark:border-slate-800">
          <PiggyBank className="mr-2 h-6 w-6" />
          SwineSys
        </div>
        <div className="flex-1 overflow-auto py-2">
          <nav className="flex flex-col px-4 text-sm font-medium gap-1 mb-6">
            <h4 className="mb-2 px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider animate-in fade-in duration-500">Main Menu</h4>
            <div className="flex flex-col gap-1">
              {mainItems.map((item, i) => renderItem(item, i))}
            </div>
          </nav>
          
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen w-full md:grid-cols-[240px_1fr] lg:grid-cols-[280px_1fr] bg-slate-100/90 dark:bg-slate-950">
      <div className="hidden border-r border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 md:block">
        {renderSidebar()}
      </div>

      <div className="flex flex-col w-full">
        <header className="flex h-14 lg:h-[60px] items-center gap-3 border-b border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 lg:px-6 sticky top-0 z-10 shadow-xs">
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className={cn(
                  "shrink-0 min-h-11 min-w-11 md:hidden"
                )}
              >
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle navigation menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex flex-col p-0 w-64" aria-describedby={undefined}>
              <SheetTitle className="sr-only">Navigation menu</SheetTitle>
              {renderSidebar(() => setIsMobileMenuOpen(false))}
            </SheetContent>
          </Sheet>

          {isStaff && (
            <Link to="/breeding-stock" className="flex shrink-0 items-center gap-2 font-bold text-primary sm:hidden">
              <PiggyBank className="h-6 w-6" />
              <span className="text-lg">SwineSys</span>
            </Link>
          )}

          <div
            className={cn(
              "w-full flex-1",
              isStaff ? "hidden sm:block" : undefined
            )}
          >
            <form onSubmit={searchRecords}>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  aria-label="Search farm records"
                  placeholder="Search pigs, batches, treatments or sales"
                  value={query}
                  maxLength={100}
                  onChange={e => setQuery(e.target.value)}
                  className="w-full appearance-none bg-background pl-8 shadow-none md:w-2/3 lg:w-1/3 min-h-11"
                />
              </div>
            </form>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <Button
              variant="outline"
              size="icon"
              className="rounded-full min-h-11 min-w-11"
              onClick={openNotifications}
            >
              <Bell className="h-4 w-4" />
              <span className="sr-only">Toggle notifications</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Avatar className="h-10 w-10 cursor-pointer">
                  <AvatarFallback>{user?.full_name?.[0] ?? "U"}</AvatarFallback>
                </Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{user?.full_name ?? "User"}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => {}}>
                  <User className="mr-2 h-4 w-4" /> Profile
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleLogout} className="min-h-10">
                  <LogOut className="mr-2 h-4 w-4" /> Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <Dialog open={notifOpen} onOpenChange={setNotifOpen}>
          <DialogContent className="sm:max-w-[400px]">
            <DialogHeader>
              <DialogTitle>Notifications</DialogTitle>
              <DialogDescription>Latest recorded batch health alerts</DialogDescription>
            </DialogHeader>
            <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto py-2">
              {notificationError ? <p role="status">Could not load health alerts.</p>
                : !notifications ? <p role="status">Loading alerts…</p>
                : notifications.length === 0 ? <p>No current health alerts.</p> : null}
              {notifications?.map((n) => (
                <div key={n.id} className="flex items-start gap-2">
                  <Bell className="h-4 w-4 text-primary" />
                  <div className="min-w-0 space-y-2">
                    <Link className="block break-words" to={'/health?batch=' + encodeURIComponent(n.batch_number)} onClick={() => setNotifOpen(false)}>
                      {n.batch_number} · {riskLabel(n.risk)} · {methodLabel(n.source)}
                      <span className="block text-xs text-muted-foreground">{new Date(n.recorded_at).toLocaleString()}</span>
                    </Link>
                    <AlertFactors risk={n.risk} source={n.source} evidence={n.evidence} />
                  </div>
                </div>
              ))}
            </div>
            <DialogClose asChild>
              <Button variant="outline" className="w-full min-h-11">
                Close
              </Button>
            </DialogClose>
          </DialogContent>
        </Dialog>
        <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Farm record search</DialogTitle><DialogDescription>Select a result to open its records page.</DialogDescription></DialogHeader>
            {searchError ? <p role="status">Could not search farm records.</p>
              : !results ? <p role="status">Searching…</p>
              : results.length === 0 ? <p>No matching farm records.</p> : (
                <ul className="max-h-80 space-y-2 overflow-y-auto">
                  {results.map(result => <li key={result.page + result.id}>
                    <Link className="text-primary underline" to={result.page + '?q=' + encodeURIComponent(result.filter)}
                      onClick={() => setSearchOpen(false)}>{result.label}</Link>
                    <span className="ml-2 text-xs text-muted-foreground">{fullNavItems.find(item => item.href === result.page)?.title}</span>
                  </li>)}
                </ul>
              )}
          </DialogContent>
        </Dialog>

        <main
          className={cn(
            "flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6 bg-slate-100/90 dark:bg-slate-950 min-h-[calc(100vh-60px)]",
            isStaff && "pb-28 sm:pb-4"
          )}
        >
          <OfflineEntryStatus />
          <Outlet key={location.search} />
        </main>

        {isStaff && <StaffBottomNav />}
      </div>
    </div>
  );
}
