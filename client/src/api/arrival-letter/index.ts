import { fetchData } from "..";

export interface ArrivalLetterEntry {
  id: string;
  applicantType: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT";
  fullName: string;
  passportNumber: string;
  nationality: string;
  designation: string;
  flightNumber: string | null;
  arrivalTime: string | null;
  arrivalDate: string;
}

export interface ArrivalLetterAuditLog {
  id: string;
  action: string;
  actorName: string | null;
  actorRole: string | null;
  details: any;
  createdAt: string;
}

export interface ArrivalLetterItem {
  id: string;
  letterNo: string | null;
  arrivalDate: string;
  generatedDate: string;
  version: number;
  status: "PENDING_APPROVAL" | "APPROVED" | "SENT" | "SUPERSEDED" | "CANCELLED";
  isUrgent: boolean;
  pdfKey: string | null;
  downloadUrl?: string | null;
  approvedBy: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  sentAt: string | null;
  sentTo: string[];
  sentCc: string[];
  sentBy: string | null;
  supersededById: string | null;
  entries: ArrivalLetterEntry[];
  auditLogs?: ArrivalLetterAuditLog[];
  createdAt: string;
  updatedAt: string;
}

export interface ArrivalLetterSettings {
  id: string;
  dieRecipientEmails: string[];
  internalCcEmails: string[];
  dailyCutoffTime: string;
  leadDaysForGeneration: number;
  leExpiringWarningDays: number;
  letterAddress: string;
  signatoryName: string;
  signatoryTitle: string;
  signatoryPhone: string;
  hrHotline: string;
  visaOpsContact: string;
  ccLine: string;
  approverRoleId?: string | null;
}

export const getArrivalLetters = async (params: {
  page?: number;
  limit?: number;
  startDate?: string;
  endDate?: string;
  status?: string;
  search?: string;
}) => {
  const query = new URLSearchParams();
  if (params.page) query.append("page", String(params.page));
  if (params.limit) query.append("limit", String(params.limit));
  if (params.startDate) query.append("startDate", params.startDate);
  if (params.endDate) query.append("endDate", params.endDate);
  if (params.status) query.append("status", params.status);
  if (params.search) query.append("search", params.search);

  const res = await fetchData({
    endpoint: `/arrival-letters?${query.toString()}`,
    method: "GET",
  });
  return res as {
    success: boolean;
    data: {
      items: ArrivalLetterItem[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  };
};

export const getArrivalLetterById = async (id: string) => {
  const res = await fetchData({
    endpoint: `/arrival-letters/${id}`,
    method: "GET",
  });
  return res as { success: boolean; data: ArrivalLetterItem };
};

export const generateArrivalLetter = async (arrivalDate: string, isUrgent = false) => {
  const res = await fetchData({
    endpoint: "/arrival-letters/generate",
    method: "POST",
    params: { arrivalDate, isUrgent },
  });
  return res;
};

export const approveArrivalLetter = async (id: string, comment?: string) => {
  const res = await fetchData({
    endpoint: `/arrival-letters/${id}/approve`,
    method: "POST",
    params: { comment },
  });
  return res;
};

export const sendArrivalLetterToDie = async (
  id: string,
  options?: { recipientEmails?: string[]; ccEmails?: string[] },
) => {
  const res = await fetchData({
    endpoint: `/arrival-letters/${id}/send`,
    method: "POST",
    params: options || {},
  });
  return res;
};

export const getArrivalLetterSettings = async () => {
  const res = await fetchData({
    endpoint: "/arrival-letters/settings",
    method: "GET",
  });
  return res as { success: boolean; data: ArrivalLetterSettings };
};

export const updateArrivalLetterSettings = async (data: Partial<ArrivalLetterSettings>) => {
  const res = await fetchData({
    endpoint: "/arrival-letters/settings",
    method: "PUT",
    params: data,
  });
  return res;
};

