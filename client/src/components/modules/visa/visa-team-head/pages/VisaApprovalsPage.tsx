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
import { CheckCircle, XCircle, Eye, Clock } from "lucide-react";

const DUMMY_APPROVALS = [
  {
    id: "V-2024-101",
    name: "Ahmed Hassan",
    visaType: "Entry Visa",
    reviewedBy: "Reviewer 1",
    reviewedAt: "2024-01-28",
  },
  {
    id: "V-2024-104",
    name: "Sophie Dubois",
    visaType: "Entry Visa",
    reviewedBy: "Reviewer 2",
    reviewedAt: "2024-01-25",
  },
  {
    id: "V-2024-106",
    name: "Yuki Nakamura",
    visaType: "Work Visa",
    reviewedBy: "Reviewer 1",
    reviewedAt: "2024-01-29",
  },
];

export default function VisaApprovalsPage() {
  return (
    <div className="p-6 space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-emerald-600" />
            Visa Approvals (Team Head)
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Final approve or reject applications recommended by reviewers (
            {DUMMY_APPROVALS.length})
          </p>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Application ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Visa Type</TableHead>
                <TableHead>Reviewed By</TableHead>
                <TableHead>Reviewed At</TableHead>
                <TableHead className="w-[180px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {DUMMY_APPROVALS.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-sm">{row.id}</TableCell>
                  <TableCell>{row.name}</TableCell>
                  <TableCell>{row.visaType}</TableCell>
                  <TableCell>{row.reviewedBy}</TableCell>
                  <TableCell className="flex items-center gap-1 text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {row.reviewedAt}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="sm" className="mr-1">
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="default"
                      size="sm"
                      className="mr-1 bg-emerald-600 hover:bg-emerald-700"
                    >
                      <CheckCircle className="h-4 w-4 mr-1" />
                      Approve
                    </Button>
                    <Button variant="destructive" size="sm">
                      <XCircle className="h-4 w-4 mr-1" />
                      Reject
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
