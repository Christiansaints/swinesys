import { Link, useLocation } from "react-router-dom";
import { LayoutDashboard, PiggyBank, HeartHandshake, Stethoscope, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { label: "Home", href: "/", icon: LayoutDashboard },
  { label: "Stock", href: "/breeding-stock", icon: PiggyBank },
  { label: "Mating", href: "/mating", icon: HeartHandshake },
  { label: "Health", href: "/health", icon: Stethoscope },
  { label: "Settings", href: "/settings", icon: Settings },
] as const;

export default function StaffBottomNav() {
  const location = useLocation();

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:hidden"
      aria-label="Staff navigation"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1 pb-[env(safe-area-inset-bottom)]">
        {tabs.map((tab) => {
          const active = location.pathname === tab.href;
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              to={tab.href}
              className={cn(
                "flex min-h-[52px] min-w-[44px] flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs font-medium transition-colors",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className={cn("h-6 w-6", active && "stroke-[2.5px]")} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
