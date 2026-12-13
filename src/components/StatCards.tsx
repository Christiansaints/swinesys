import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type StatCardItem = {
  label: string;
  value: string | number;
  hint?: string;
  valueClassName?: string;
};

type StatCardsProps = {
  items: StatCardItem[];
  className?: string;
};

export function StatCards({ items, className }: StatCardsProps) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4", className)}>
      {items.map((item) => (
        <Card key={item.label} className="border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{item.label}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={cn("text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight", item.valueClassName)}>{item.value}</div>
            {item.hint ? <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{item.hint}</p> : null}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
