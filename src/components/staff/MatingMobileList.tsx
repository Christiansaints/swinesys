import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar as CalendarIcon } from "lucide-react";
import { MobileRecordActions } from "./MobileRecordActions";
import { matingBoarLabel, matingSowLabel } from "@/lib/recordDisplay";

type MatingRecord = {
  id: string;
  sow_id?: string;
  boar_id?: string;
  sow?: { pig_id?: string };
  boar?: { pig_id?: string };
  heat_date?: string;
  mating_date?: string;
  expected_farrow_date?: string;
  pregnancy_status?: string;
  technician?: string;
};

type MatingMobileListProps = {
  records: MatingRecord[];
  loading: boolean;
  onEdit: (record: MatingRecord) => void;
  onDelete: (id: string) => void;
};

function fmtDate(d?: string) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function MatingMobileList({ records, loading, onEdit, onDelete }: MatingMobileListProps) {
  if (loading) {
    return <p className="py-8 text-center text-muted-foreground">Loading...</p>;
  }
  if (records.length === 0) {
    return <p className="py-8 text-center text-muted-foreground">No mating records found.</p>;
  }

  return (
    <div className="space-y-3 md:hidden">
      {records.map((record) => (
        <Card key={record.id}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-semibold">
                  {matingSowLabel(record)} × {matingBoarLabel(record)}
                </p>
                <p className="text-xs font-mono text-muted-foreground">{record.id.substring(0, 8)}</p>
              </div>
              <Badge
                variant={
                  (record.pregnancy_status === "Pregnant" || record.pregnancy_status === "Confirmed")
                    ? "default"
                    : record.pregnancy_status === "Farrowed"
                      ? "secondary"
                      : (record.pregnancy_status === "Not Pregnant" || record.pregnancy_status === "Failed")
                        ? "destructive"
                        : "outline"
                }
              >
                {record.pregnancy_status}
              </Badge>
            </div>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Mating Date</dt>
                <dd>{fmtDate(record.mating_date)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Test Date</dt>
                <dd>{fmtDate(record.heat_date)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Expected Date of Delivery</dt>
                <dd className="flex items-center gap-1">
                  <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" />
                  {fmtDate(record.expected_farrow_date)}
                </dd>
              </div>
              {record.technician ? (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Technician</dt>
                  <dd>{record.technician}</dd>
                </div>
              ) : null}
            </dl>
            <MobileRecordActions
              onEdit={() => onEdit(record)}
              onDelete={() => onDelete(record.id)}
              editLabel="Update record"
            />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
