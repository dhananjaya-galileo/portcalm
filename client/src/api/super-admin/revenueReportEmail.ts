// client/src/api/super-admin/revenueReportEmail.ts

import { fetchData } from "..";

export interface StakeholderUser {
  id: string;
  name: string | null;
  email: string;
  role: string;
}

export interface RevenueReportEmailRecipient {
  userId: string;
  name: string | null;
  email: string;
}

export interface RevenueReportEmailRun {
  id: string;
  reportMonth: string; // "YYYY-MM"
  trigger: "SCHEDULED" | "MANUAL";
  // QUEUED until the email worker sends it
  status: "QUEUED" | "SUCCESS" | "FAILED";
  recipients: RevenueReportEmailRecipient[];
  error: string | null;
  ranAt: string; // when it was queued
  sentAt: string | null;
}

export interface RevenueReportEmailSettings {
  isActive: boolean;
  cutoffDay: number;
  sendTime: string; // "HH:mm"
  stakeholders: StakeholderUser[];
  emailMessage: string;
  nextSendAt: string;
  nextReportMonth: string;
  sendNowReportMonth: string;
  lastSentAt: string | null;
  recentRuns: RevenueReportEmailRun[];
  updatedAt: string;
}

export interface UpdateRevenueReportEmailSettingsInput {
  isActive: boolean;
  cutoffDay: number;
  sendTime: string;
  stakeholderUserIds: string[];
}

export const getRevenueReportEmailSettings = async () => {
  const res = await fetchData({ endpoint: "/revenue-report-email/settings", method: "GET" });
  return res.data as RevenueReportEmailSettings;
};

export const updateRevenueReportEmailSettings = async (data: UpdateRevenueReportEmailSettingsInput) => {
  const res = await fetchData({ endpoint: "/revenue-report-email/settings", method: "PUT", data });
  return res.data as RevenueReportEmailSettings;
};

export const searchRevenueReportStakeholders = async (search: string) => {
  const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
  const res = await fetchData({ endpoint: `/revenue-report-email/users${qs}`, method: "GET" });
  return (res?.data ?? []) as StakeholderUser[];
};

export const sendRevenueReportEmailNow = async () => {
  const res = await fetchData({ endpoint: "/revenue-report-email/send-now", method: "POST" });
  return res.data as RevenueReportEmailRun;
};
