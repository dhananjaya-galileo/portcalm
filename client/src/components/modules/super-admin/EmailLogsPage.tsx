"use client";

import { useState, useEffect, useCallback } from "react";
import {
  getEmailLogs,
  getEmailLogContent,
  type EmailLogEvent,
  type EmailLogContent,
} from "@/api/audit-logs";
import ReusableTable from "@/components/modules/executive/ui/data-table";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Mail, Search, RefreshCw, ChevronLeft, ChevronRight, Eye, Loader2 } from "lucide-react";

const EVENT_OPTIONS = [
  "delivered",
  "opened",
  "clicks",
  "bounces",
  "hardBounces",
  "softBounces",
  "spam",
  "blocked",
  "deferred",
  "invalid",
  "unsubscribed",
  "error",
] as const;

const eventBadgeClass = (event: string): string => {
  const e = event.toLowerCase();
  if (e === "delivered") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (e === "opened" || e === "clicks") return "bg-blue-50 text-blue-700 border-blue-200";
  if (e.includes("bounce") || e === "blocked" || e === "spam" || e === "error") {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-gray-50 text-gray-700 border-gray-200";
};

const defaultDateRange = () => {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 30);
  const fmt = (d: Date) => d.toISOString().split("T")[0];
  return { startDate: fmt(start), endDate: fmt(end) };
};

export default function EmailLogsPage() {
  const [events, setEvents] = useState<EmailLogEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [debouncedEmail, setDebouncedEmail] = useState("");
  const [eventType, setEventType] = useState<string>("all");
  const [{ startDate, endDate }, setDateRange] = useState(defaultDateRange);
  const [itemsPerPage, setItemsPerPage] = useState(20);

  // Filtering to our own sender happens after the Brevo fetch (see backend),
  // so raw offset/limit paging doesn't line up with "page N" — the backend
  // hands back the exact raw cursor (`nextOffset`) to resume from. We keep a
  // stack of prior offsets so "Prev" can walk back through visited cursors.
  const [offset, setOffset] = useState(0);
  const [offsetStack, setOffsetStack] = useState<number[]>([]);
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [pageIndex, setPageIndex] = useState(1);

  const fetchLogs = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const res = await getEmailLogs({
        offset,
        limit: itemsPerPage,
        email: debouncedEmail.trim() || undefined,
        event: eventType === "all" ? undefined : eventType,
        startDate,
        endDate,
      });
      if (!res) throw new Error("Failed to load email logs.");
      setEvents(res.data);
      setNextOffset(res.pagination.nextOffset);
      setHasMore(res.pagination.hasMore);
    } catch (error) {
      setFetchError(
        error instanceof Error ? error.message : "Failed to load email logs. Please try again."
      );
      setEvents([]);
      setHasMore(false);
    } finally {
      setIsLoading(false);
    }
  }, [offset, itemsPerPage, debouncedEmail, eventType, startDate, endDate]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedEmail(email), 400);
    return () => clearTimeout(t);
  }, [email]);

  useEffect(() => {
    setOffset(0);
    setOffsetStack([]);
    setPageIndex(1);
  }, [debouncedEmail, eventType, startDate, endDate, itemsPerPage]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handlePrev = () => {
    setOffsetStack((stack) => {
      const prev = stack[stack.length - 1] ?? 0;
      setOffset(prev);
      return stack.slice(0, -1);
    });
    setPageIndex((p) => Math.max(1, p - 1));
  };

  const handleNext = () => {
    setOffsetStack((stack) => [...stack, offset]);
    setOffset(nextOffset);
    setPageIndex((p) => p + 1);
  };

  const [viewOpen, setViewOpen] = useState(false);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);
  const [viewContent, setViewContent] = useState<EmailLogContent | null>(null);

  const handleView = async (messageId: string) => {
    setViewOpen(true);
    setViewLoading(true);
    setViewError(null);
    setViewContent(null);
    try {
      const content = await getEmailLogContent(messageId);
      if (!content) throw new Error("Failed to load email content.");
      setViewContent(content);
    } catch (error) {
      setViewError(
        error instanceof Error ? error.message : "Failed to load email content."
      );
    } finally {
      setViewLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const columns = [
    {
      key: "date",
      header: "Date",
      render: (item: EmailLogEvent) => (
        <span className="text-sm text-gray-700 whitespace-nowrap">{formatDate(item.date)}</span>
      ),
    },
    {
      key: "email",
      header: "Recipient",
      render: (item: EmailLogEvent) => (
        <span className="text-sm text-gray-900">{item.email}</span>
      ),
    },
    {
      key: "from",
      header: "Sender",
      render: (item: EmailLogEvent) => (
        <span className="text-sm text-gray-700">{item.from ?? "—"}</span>
      ),
    },
    {
      key: "event",
      header: "Event",
      render: (item: EmailLogEvent) => (
        <Badge variant="outline" className={`text-xs font-normal ${eventBadgeClass(item.event)}`}>
          {item.event}
        </Badge>
      ),
    },
    {
      key: "subject",
      header: "Subject",
      render: (item: EmailLogEvent) => (
        <span className="text-sm text-gray-700 truncate block max-w-[320px]">
          {item.subject ?? "—"}
        </span>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      render: (item: EmailLogEvent) => (
        <span className="text-sm text-gray-500 truncate block max-w-[220px]">
          {item.reason ?? "—"}
        </span>
      ),
    },
    {
      key: "messageId",
      header: "Message ID",
      render: (item: EmailLogEvent) => (
        <span className="text-xs text-gray-400 truncate block max-w-[160px]">
          {item.messageId}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (item: EmailLogEvent) => (
        <Button
          variant="outline"
          size="sm"
          className="gap-2"
          onClick={() => handleView(item.messageId)}
        >
          <Eye className="h-4 w-4" />
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 w-full min-w-0 max-w-full">
      <div className="mx-auto max-w-7xl w-full min-w-0 p-4 md:p-6 space-y-6">
        {fetchError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center justify-between gap-3">
            <span>{fetchError}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFetchError(null);
                fetchLogs();
              }}
              className="shrink-0"
            >
              Try again
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Email Logs</h1>
            <p className="text-gray-600 mt-1">
              Live delivery/open/bounce events for transactional emails, sourced from Brevo.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-4 py-2 bg-white rounded-lg border border-gray-300">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-blue-500" />
                <span className="text-sm font-medium text-gray-700">
                  {events.length} event{events.length !== 1 ? "s" : ""}
                </span>
              </div>
            </div>
            <Button variant="outline" onClick={fetchLogs} disabled={isLoading} className="gap-2">
              <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
              {isLoading ? "Refreshing..." : "Refresh"}
            </Button>
          </div>
        </div>

        <Card className="bg-white border border-gray-200">
          <CardContent className="p-6">
            <div className="flex flex-wrap items-end gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Search by recipient email..."
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Event</span>
                <Select value={eventType} onValueChange={setEventType}>
                  <SelectTrigger className="h-10 w-40 border-slate-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All events</SelectItem>
                    {EVENT_OPTIONS.map((e) => (
                      <SelectItem key={e} value={e}>
                        {e}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">From</span>
                <input
                  type="date"
                  value={startDate}
                  max={endDate}
                  onChange={(e) => setDateRange((prev) => ({ ...prev, startDate: e.target.value }))}
                  className="h-10 px-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">To</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setDateRange((prev) => ({ ...prev, endDate: e.target.value }))}
                  className="h-10 px-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-slate-500">Rows per page</span>
                <Select
                  value={String(itemsPerPage)}
                  onValueChange={(v) => setItemsPerPage(Number(v))}
                >
                  <SelectTrigger className="h-10 w-32 border-slate-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[10, 20, 50, 100].map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n} / page
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border border-gray-200 w-full min-w-0 overflow-hidden">
          <CardContent className="p-0 w-full min-w-0 overflow-hidden">
            <ReusableTable
              data={events}
              columns={columns}
              loading={isLoading}
              emptyMessage="No email events found for the selected filters."
              hoverEffect
              striped
            />
            {!isLoading && (
              <div className="border-t border-gray-100 bg-gradient-to-r from-blue-50/20 to-white px-6 py-4 flex items-center justify-between">
                <span className="text-sm text-gray-600">Page {pageIndex}</span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handlePrev}
                    disabled={offsetStack.length === 0}
                    className="gap-1"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleNext}
                    disabled={!hasMore}
                    className="gap-1"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="bg-white max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{viewContent?.subject ?? "Email content"}</DialogTitle>
            <DialogDescription>
              {viewContent
                ? `To ${viewContent.email} · ${formatDate(viewContent.date)}`
                : "Loading the full sent email from Brevo..."}
            </DialogDescription>
          </DialogHeader>

          {viewLoading && (
            <div className="flex items-center justify-center gap-2 py-12 text-gray-500">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">Loading email content...</span>
            </div>
          )}

          {!viewLoading && viewError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {viewError}
            </div>
          )}

          {!viewLoading && !viewError && viewContent && (
            <div className="space-y-4">
              {viewContent.events.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {viewContent.events.map((ev, idx) => (
                    <Badge
                      key={`${ev.name}-${ev.time}-${idx}`}
                      variant="outline"
                      className={`text-xs font-normal ${eventBadgeClass(ev.name)}`}
                    >
                      {ev.name} · {formatDate(ev.time)}
                    </Badge>
                  ))}
                </div>
              )}
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <iframe
                  srcDoc={viewContent.body}
                  sandbox=""
                  title="Email content preview"
                  className="w-full h-[50vh] bg-white"
                />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
