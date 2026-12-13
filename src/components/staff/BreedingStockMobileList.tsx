import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MobileRecordActions } from "./MobileRecordActions";

type Pig = {
  id: string;
  pig_id?: string;
  breed?: string;
  gender?: string;
  age?: number | string;
  weight?: number | string;
  breeding_status?: string;
  birth_date?: string;
  farm_section?: string;
  lastBreeding?: string;
};

type BreedingStockMobileListProps = {
  pigs: Pig[];
  loading: boolean;
  emptyMessage?: string;
  onEdit: (pig: Pig) => void;
  onDelete: (id: string) => void;
};

export function BreedingStockMobileList({
  pigs,
  loading,
  emptyMessage = "No records found.",
  onEdit,
  onDelete,
}: BreedingStockMobileListProps) {
  if (loading) {
    return <p className="py-8 text-center text-muted-foreground">Loading...</p>;
  }
  if (pigs.length === 0) {
    return <p className="py-8 text-center text-muted-foreground">{emptyMessage}</p>;
  }

  return (
    <div className="space-y-3 md:hidden">
      {pigs.map((pig) => (
        <Card key={pig.id}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-semibold">{pig.pig_id}</p>
                <p className="text-sm text-muted-foreground">
                  {pig.breed} · {pig.gender}
                </p>
              </div>
              <Badge
                variant={
                  pig.breeding_status === "Pregnant"
                    ? "default"
                    : pig.breeding_status === "Active"
                      ? "default"
                      : pig.breeding_status === "Lactating"
                        ? "secondary"
                        : "outline"
                }
              >
                {pig.breeding_status}
              </Badge>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Birth</dt>
                <dd>{pig.birth_date ? pig.birth_date.substring(0, 10) : "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Section</dt>
                <dd>{pig.farm_section || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Age / Weight</dt>
                <dd>
                  {pig.age ?? "—"} / {pig.weight != null ? `${pig.weight} kg` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Last breeding</dt>
                <dd>{pig.lastBreeding || "—"}</dd>
              </div>
            </dl>
            <MobileRecordActions
              onEdit={() => onEdit(pig)}
              onDelete={() => onDelete(pig.id)}
              editLabel="Edit animal"
            />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
