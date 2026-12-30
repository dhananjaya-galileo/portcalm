"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FileText, Send, Clock, Eye, Loader2 } from "lucide-react";
import { getPoeaCandidates, type PoeaCandidate } from "@/api/visa-poea";
import type { PoeaStatus } from "@/api/visa-poea";

const statusColor: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  RETURNED: "bg-rose-100 text-rose-800",
};

const FILTER_TO_STATUS: Record<string, PoeaStatus | undefined> = {
  total: undefined,
  pending: "PENDING",
  approved: "APPROVED",
  reverted: "RETURNED",
};

const FILTER_LABELS: Record<string, string> = {
  total: "Total",
  pending: "Pending",
  approved: "Approved",
  reverted: "Reverted",
};

interface PoeaProcessingPageProps {
  onRefresh?: () => void;
}

export default function PoeaProcessingPage({
  onRefresh,
}: PoeaProcessingPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const filter = searchParams.get("filter") || "pending";
  const status = FILTER_TO_STATUS[filter] ?? "PENDING";

  const [candidates, setCandidates] = useState<PoeaCandidate[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCandidates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPoeaCandidates(status);
      if (res?.success && res?.data) {
        setCandidates(res.data);
      } else {
        setCandidates([]);
      }
    } catch {
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const setFilter = (f: string) => {
    router.push(`/visa/poea?filter=${f}`);
  };

  return (
    <div>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  POEA Applications
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  View and process POEA visa applications by status.
                </p>
              </div>
              {onRefresh && (
                <Button variant="outline" size="sm" onClick={onRefresh}>
                  Refresh
                </Button>
              )}
            </div>
            <div>
              <Tabs value={filter} onValueChange={setFilter}>
                <TabsList className="grid w-full max-w-md grid-cols-4">
                  {(["total", "pending", "approved", "reverted"] as const).map(
                    (f) => (
                      <TabsTrigger key={f} value={f}>
                        {FILTER_LABELS[f]}
                      </TabsTrigger>
                    ),
                  )}
                </TabsList>
              </Tabs>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Nationality</TableHead>
                <TableHead>Position</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="w-[100px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12">
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span className="text-muted-foreground">
                        Loading applications…
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : candidates.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="text-center text-muted-foreground py-12"
                  >
                    No POEA applications in this list.
                  </TableCell>
                </TableRow>
              ) : (
                candidates.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-mono text-sm">
                      {row.employeeId || row.employeeNo || "—"}
                    </TableCell>
                    <TableCell>
                      {row.fullName || row.nameWithInitials}
                    </TableCell>
                    <TableCell>{row.nationality || "—"}</TableCell>
                    <TableCell>{row.positionAppliedFor || "—"}</TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={statusColor[row.status ?? ""] ?? ""}
                      >
                        {row.status || "PENDING"}
                      </Badge>
                    </TableCell>
                    <TableCell className="flex items-center gap-1 text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      {row.createdAt
                        ? new Date(row.createdAt).toLocaleDateString(
                            undefined,
                            {
                              dateStyle: "short",
                            },
                          )
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mr-1"
                        onClick={() => router.push(`/visa/poea/${row.id}`)}
                        title="View"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => router.push(`/visa/poea/${row.id}`)}
                        title="Process"
                      >
                        <Send className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
