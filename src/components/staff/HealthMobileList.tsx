import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Stethoscope } from "lucide-react";
import { MobileRecordActions } from "./MobileRecordActions";
import { pigDisplayLabel } from "@/lib/recordDisplay";

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  Recovered: "default",
  Recovering: "secondary",
  "Under Treatment": "outline",
  "In Treatment": "outline",
  Critical: "destructive",
  Deceased: "destructive",
  Healthy: "default",
};

type HealthRecord = {
  id: string;
  pig_id?: string;
  pig?: { pig_id?: string };
  illness?: string;
  medication?: string;
  dosage?: string;
  vaccination?: string;
  veterinarian?: string;
  treatment_date?: string;
  recovery_status?: string;
};

type HealthMobileListProps = {
  records: HealthRecord[];
  loading: boolean;
  onView: (record: HealthRecord) => void;
  onEdit: (record: HealthRecord) => void;
  onDelete: (id: string) => void;
};

export function HealthMobileList({
  records,
  loading,
  onView,
  onEdit,
  onDelete,
}: HealthMobileListProps) {
  if (loading) {
    return <p className="py-8 text-center text-muted-foreground">Loading...</p>;
  }
  if (records.length === 0) {
    return <p className="py-8 text-center text-muted-foreground">No health records found.</p>;
  }

  return (
    <div className="space-y-3 md:hidden">
      {records.map((r) => (
        <Card key={r.id}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <Badge variant="outline" className="mb-1 text-sm">
                  {pigDisplayLabel(r)}
                </Badge>
                <p className="font-semibold">{r.illness === "None" || !r.illness ? "Routine / wellness" : r.illness}</p>
                <p className="text-xs text-muted-foreground">{r.medication}</p>
              </div>
              <Badge variant={statusVariant[r.recovery_status ?? ""] ?? "outline"}>
                {r.recovery_status}
              </Badge>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Date</dt>
                <dd>{r.treatment_date ? new Date(r.treatment_date).toLocaleDateString() : "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Vet</dt>
                <dd>{r.veterinarian || "—"}</dd>
              </div>
              {r.vaccination && r.vaccination !== "None" ? (
                <div className="col-span-2">
                  <dt className="text-xs text-muted-foreground">Vaccination</dt>
                  <dd>{r.vaccination}</dd>
                </div>
              ) : null}
            </dl>
            <Button
              type="button"
              variant="outline"
              className="mt-3 min-h-11 w-full"
              onClick={() => onView(r)}
            >
              <Stethoscope className="mr-2 h-4 w-4" />
              View details
            </Button>
            <MobileRecordActions
              onEdit={() => onEdit(r)}
              onDelete={() => onDelete(r.id)}
            />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
