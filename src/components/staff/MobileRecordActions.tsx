import { Button } from "@/components/ui/button";
import { Edit, Trash2 } from "lucide-react";

type MobileRecordActionsProps = {
  onEdit: () => void;
  onDelete: () => void;
  editLabel?: string;
};

export function MobileRecordActions({
  onEdit,
  onDelete,
  editLabel = "Edit",
}: MobileRecordActionsProps) {
  return (
    <div className="flex flex-col gap-2 pt-3 sm:flex-row">
      <Button type="button" className="min-h-11 w-full sm:flex-1" onClick={onEdit}>
        <Edit className="mr-2 h-4 w-4" />
        {editLabel}
      </Button>
      <Button
        type="button"
        variant="destructive"
        className="min-h-11 w-full sm:flex-1"
        onClick={onDelete}
      >
        <Trash2 className="mr-2 h-4 w-4" />
        Delete
      </Button>
    </div>
  );
}
