"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  LockOpen, RefreshCw, Trash2, Clock, Mail, ShieldOff,
  Search, ChevronLeft, ChevronRight, X, Loader2,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  getLockedAccounts,
  unlockAccount,
  getForgotPasswordCooldowns,
  resetForgotPasswordCooldown,
  type LockedAccount,
  type ForgotPasswordCooldown,
  type SecurityConfigPagination,
} from "@/api/super-admin";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const PAGE_LIMIT = 10;

function formatTtl(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (s > 0 && h === 0) parts.push(`${s}s`);
  return parts.join(" ") || "< 1s";
}

function SectionHeader({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      <p className="text-sm text-gray-500 mt-0.5">{description}</p>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return <div className="text-center py-10 text-gray-400 text-sm">{message}</div>;
}

interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
  pending?: boolean;
  placeholder?: string;
}

function SearchBar({ value, onChange, pending = false, placeholder = "Search by email…" }: SearchBarProps) {
  return (
    <div className="relative w-fit">
      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-72 pl-8 pr-8 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
        {pending ? (
          <Loader2 size={13} className="animate-spin text-gray-400" />
        ) : value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="text-gray-400 hover:text-gray-600 cursor-pointer"
          >
            <X size={13} />
          </button>
        ) : null}
      </span>
    </div>
  );
}

interface PaginatorProps {
  pagination: SecurityConfigPagination;
  onPage: (p: number) => void;
  loading: boolean;
}

function Paginator({ pagination, onPage, loading }: PaginatorProps) {
  const { page, totalPages, total, limit } = pagination;
  if (totalPages <= 1 && total === 0) return null;

  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  return (
    <div className="flex items-center justify-between pt-3 border-t border-gray-100 mt-2">
      <span className="text-xs text-gray-400">
        {total === 0 ? "No results" : `${from}–${to} of ${total}`}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          disabled={page <= 1 || loading}
          className="p-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronLeft size={14} />
        </button>
        <span className="text-xs text-gray-600 px-2 min-w-[60px] text-center">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={page >= totalPages || loading}
          className="p-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

const EMPTY_PAGINATION: SecurityConfigPagination = { total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 1 };

export default function SecurityConfigPage() {
  // ── Locked accounts state ─────────────────────────────────────────────
  const [lockedAccounts, setLockedAccounts] = useState<LockedAccount[]>([]);
  const [lockedPagination, setLockedPagination] = useState<SecurityConfigPagination>(EMPTY_PAGINATION);
  const [lockedSearch, setLockedSearch] = useState("");
  const [lockedPage, setLockedPage] = useState(1);
  const [loadingLocked, setLoadingLocked] = useState(false);

  // ── Cooldowns state ───────────────────────────────────────────────────
  const [cooldowns, setCooldowns] = useState<ForgotPasswordCooldown[]>([]);
  const [cooldownPagination, setCooldownPagination] = useState<SecurityConfigPagination>(EMPTY_PAGINATION);
  const [cooldownSearch, setCooldownSearch] = useState("");
  const [cooldownPage, setCooldownPage] = useState(1);
  const [loadingCooldowns, setLoadingCooldowns] = useState(false);

  // ── Action state ──────────────────────────────────────────────────────
  const [unlocking, setUnlocking] = useState<string | null>(null);
  const [resetting, setResetting] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);

  // ── Debounce / pending state ──────────────────────────────────────────
  const [lockedPending, setLockedPending] = useState(false);
  const [cooldownPending, setCooldownPending] = useState(false);
  const lockedDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cooldownDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockedFirstRender = useRef(true);
  const cooldownFirstRender = useRef(true);

  // ── Fetch locked accounts ─────────────────────────────────────────────
  const fetchLockedAccounts = useCallback(async (search: string, page: number) => {
    setLockedPending(false);
    setLoadingLocked(true);
    try {
      const res = await getLockedAccounts({ search, page, limit: PAGE_LIMIT });
      setLockedAccounts(res.data);
      setLockedPagination(res.pagination);
    } catch {
      toast.error("Failed to load locked accounts");
    } finally {
      setLoadingLocked(false);
    }
  }, []);

  // ── Fetch cooldowns ───────────────────────────────────────────────────
  const fetchCooldowns = useCallback(async (search: string, page: number) => {
    setCooldownPending(false);
    setLoadingCooldowns(true);
    try {
      const res = await getForgotPasswordCooldowns({ search, page, limit: PAGE_LIMIT });
      setCooldowns(res.data);
      setCooldownPagination(res.pagination);
    } catch {
      toast.error("Failed to load forgot-password cooldowns");
    } finally {
      setLoadingCooldowns(false);
    }
  }, []);

  // ── Debounced search — locked accounts ────────────────────────────────
  useEffect(() => {
    if (lockedFirstRender.current) {
      lockedFirstRender.current = false;
      fetchLockedAccounts("", 1);
      return;
    }
    setLockedPending(true);
    if (lockedDebounce.current) clearTimeout(lockedDebounce.current);
    lockedDebounce.current = setTimeout(() => {
      setLockedPage(1);
      fetchLockedAccounts(lockedSearch, 1);
    }, 500);
    return () => { if (lockedDebounce.current) clearTimeout(lockedDebounce.current); };
  }, [lockedSearch, fetchLockedAccounts]);

  // ── Debounced search — cooldowns ──────────────────────────────────────
  useEffect(() => {
    if (cooldownFirstRender.current) {
      cooldownFirstRender.current = false;
      fetchCooldowns("", 1);
      return;
    }
    setCooldownPending(true);
    if (cooldownDebounce.current) clearTimeout(cooldownDebounce.current);
    cooldownDebounce.current = setTimeout(() => {
      setCooldownPage(1);
      fetchCooldowns(cooldownSearch, 1);
    }, 500);
    return () => { if (cooldownDebounce.current) clearTimeout(cooldownDebounce.current); };
  }, [cooldownSearch, fetchCooldowns]);

  // ── Page changes ──────────────────────────────────────────────────────
  const handleLockedPage = (p: number) => {
    setLockedPage(p);
    fetchLockedAccounts(lockedSearch, p);
  };

  const handleCooldownPage = (p: number) => {
    setCooldownPage(p);
    fetchCooldowns(cooldownSearch, p);
  };

  // ── Actions ───────────────────────────────────────────────────────────
  const handleUnlock = async (email: string) => {
    setConfirmEmail(null);
    setUnlocking(email);
    try {
      await unlockAccount(email);
      toast.success(`Unlocked: ${email}`);
      await fetchLockedAccounts(lockedSearch, lockedPage);
    } catch {
      toast.error("Failed to unlock account");
    } finally {
      setUnlocking(null);
    }
  };

  const handleResetCooldown = async (email: string) => {
    setResetting(email);
    try {
      await resetForgotPasswordCooldown(email);
      toast.success(`Cooldown cleared: ${email}`);
      await fetchCooldowns(cooldownSearch, cooldownPage);
    } catch {
      toast.error("Failed to reset cooldown");
    } finally {
      setResetting(null);
    }
  };

  return (
    <>
      <AlertDialog open={confirmEmail !== null} onOpenChange={(open) => { if (!open) setConfirmEmail(null); }}>
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Unlock account?</AlertDialogTitle>
            <AlertDialogDescription>
              This will immediately remove the 24-hour login lockout for{" "}
              <span className="font-medium text-gray-900 break-all">{confirmEmail}</span>.
              The user will be able to log in again right away.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={unlocking !== null} className="cursor-pointer disabled:cursor-not-allowed">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={unlocking !== null}
              className="bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:cursor-not-allowed"
              onClick={() => confirmEmail && handleUnlock(confirmEmail)}
            >
              {unlocking ? "Unlocking…" : "Yes, unlock"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="space-y-8">
        {/* Page Header */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Security Config</h1>
          <p className="text-gray-500 mt-1 text-sm">
            Manage Redis-backed login lockouts and forgot-password rate limits.
          </p>
        </div>

        {/* ── Login Lockouts ─────────────────────────────────────────────── */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <SectionHeader
              title="Login Lockouts"
              description="Accounts blocked for 24 hours after too many failed login attempts."
            />
            <button
              type="button"
              onClick={() => fetchLockedAccounts(lockedSearch, lockedPage)}
              disabled={loadingLocked}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <RefreshCw size={14} className={loadingLocked ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          <SearchBar
            value={lockedSearch}
            onChange={(v) => setLockedSearch(v)}
            pending={lockedPending}
            placeholder="Search by email…"
          />

          {loadingLocked ? (
            <div className="py-8 text-center text-sm text-gray-400">Loading…</div>
          ) : lockedAccounts.length === 0 ? (
            <EmptyState message={lockedSearch ? "No locked accounts match your search." : "No accounts are currently locked."} />
          ) : (
            <div className="divide-y divide-gray-100">
              {lockedAccounts.map((account) => (
                <div key={account.email} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                      <ShieldOff size={14} className="text-red-500" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{account.email}</p>
                      <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                        <Clock size={11} />
                        Expires in {formatTtl(account.ttlSeconds)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmEmail(account.email)}
                    disabled={unlocking === account.email}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <LockOpen size={13} />
                    {unlocking === account.email ? "Unlocking…" : "Unlock"}
                  </button>
                </div>
              ))}
            </div>
          )}

          <Paginator pagination={lockedPagination} onPage={handleLockedPage} loading={loadingLocked} />
        </div>

        {/* ── Forgot Password Cooldowns ──────────────────────────────────── */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <SectionHeader
              title="Forgot Password Cooldowns"
              description="Users who must wait 15 minutes before requesting another password reset."
            />
            <button
              type="button"
              onClick={() => fetchCooldowns(cooldownSearch, cooldownPage)}
              disabled={loadingCooldowns}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <RefreshCw size={14} className={loadingCooldowns ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          <SearchBar
            value={cooldownSearch}
            onChange={(v) => setCooldownSearch(v)}
            pending={cooldownPending}
            placeholder="Search by email…"
          />

          {loadingCooldowns ? (
            <div className="py-8 text-center text-sm text-gray-400">Loading…</div>
          ) : cooldowns.length === 0 ? (
            <EmptyState message={cooldownSearch ? "No cooldowns match your search." : "No active forgot-password cooldowns."} />
          ) : (
            <div className="divide-y divide-gray-100">
              {cooldowns.map((cooldown) => (
                <div key={cooldown.email} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                      <Mail size={14} className="text-amber-500" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{cooldown.email}</p>
                      <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                        <Clock size={11} />
                        Expires in {formatTtl(cooldown.ttlSeconds)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleResetCooldown(cooldown.email)}
                    disabled={resetting === cooldown.email}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-white bg-amber-500 rounded-lg hover:bg-amber-600 disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Trash2 size={13} />
                    {resetting === cooldown.email ? "Clearing…" : "Clear"}
                  </button>
                </div>
              ))}
            </div>
          )}

          <Paginator pagination={cooldownPagination} onPage={handleCooldownPage} loading={loadingCooldowns} />
        </div>
      </div>
    </>
  );
}
