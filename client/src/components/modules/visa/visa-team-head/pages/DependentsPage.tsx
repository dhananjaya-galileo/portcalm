"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Users, Eye, UserPlus } from "lucide-react";

type DependentRow = {
  id: string;
  dependentName: string;
  relation: string;
  holderName: string;
  holderVisaId: string;
  status: string;
};

export default function DependentsPage() {
  // TODO: Load dependents from API
  const dependents: DependentRow[] = [];

  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Dependent Management
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Dependents linked to visa holders. Data loads from API.
          </p>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Dependent ID</TableHead>
                <TableHead>Dependent Name</TableHead>
                <TableHead>Relation</TableHead>
                <TableHead>Visa Holder</TableHead>
                <TableHead>Holder Visa ID</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[80px]">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dependents.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="text-center text-muted-foreground py-12"
                  >
                    No dependents found. Add dependents or load from API.
                  </TableCell>
                </TableRow>
              ) : (
                dependents.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-sm">
                      {row.id}
                    </TableCell>
                    <TableCell>{row.dependentName}</TableCell>
                    <TableCell>{row.relation}</TableCell>
                    <TableCell>{row.holderName}</TableCell>
                    <TableCell className="font-mono text-sm">
                      {row.holderVisaId}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={
                          row.status === "Active"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }
                      >
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <Button>
          <UserPlus className="h-4 w-4 mr-2" />
          Add Dependent
        </Button>
      </div>
    </div>
  );
}
