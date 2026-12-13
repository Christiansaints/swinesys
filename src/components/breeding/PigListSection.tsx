import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Edit, Trash2 } from "lucide-react";
import { BreedingStockMobileList } from "@/components/staff/BreedingStockMobileList";

type Pig = {
  id: string;
  pig_id?: string;
  birth_date?: string;
  breed?: string;
  gender?: string;
  age?: number | string;
  weight?: number | string;
  breeding_status?: string;
  farm_section?: string;
  lastBreeding?: string;
};

type PigListSectionProps = {
  title: string;
  pigs: Pig[];
  loading: boolean;
  emptyMessage?: string;
  onEdit: (pig: Pig) => void;
  onDelete: (id: string) => void;
};

export function PigListSection({
  title,
  pigs,
  loading,
  emptyMessage = "No animals in this group.",
  onEdit,
  onDelete,
}: PigListSectionProps) {
  return (
    <div>
      <h2 className="text-lg font-semibold mb-2">
        {title} ({pigs.length})
      </h2>
      <BreedingStockMobileList
        pigs={pigs}
        loading={loading}
        emptyMessage={emptyMessage}
        onEdit={onEdit}
        onDelete={onDelete}
      />
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>No.</TableHead>
              <TableHead>Pig ID</TableHead>
              <TableHead>Birth Date</TableHead>
              <TableHead>Breed</TableHead>
              <TableHead>Gender</TableHead>
              <TableHead>Age</TableHead>
              <TableHead>Weight</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last Breeding</TableHead>
              <TableHead>Section</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-4">
                  Loading...
                </TableCell>
              </TableRow>
            ) : pigs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center text-muted-foreground py-8">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              pigs.map((pig, index) => (
                <TableRow key={pig.id}>
                  <TableCell className="font-medium">{index + 1}</TableCell>
                  <TableCell className="font-medium">{pig.pig_id}</TableCell>
                  <TableCell>{pig.birth_date ? pig.birth_date.substring(0, 10) : "-"}</TableCell>
                  <TableCell>{pig.breed}</TableCell>
                  <TableCell>{pig.gender}</TableCell>
                  <TableCell>{pig.age}</TableCell>
                  <TableCell>{pig.weight}</TableCell>
                  <TableCell>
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
                  </TableCell>
                  <TableCell>{pig.lastBreeding || "-"}</TableCell>
                  <TableCell>{pig.farm_section}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <span className="sr-only">Open menu</span>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => onEdit(pig)}>
                          <Edit className="mr-2 h-4 w-4" /> Edit Record
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => onDelete(pig.id)}
                          className="text-destructive"
                        >
                          <Trash2 className="mr-2 h-4 w-4" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
