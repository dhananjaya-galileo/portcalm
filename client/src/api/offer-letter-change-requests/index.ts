import { fetchData } from "..";

export type OfferLetterChangeType =
  | "DATE_OF_JOINING"
  | "DESIGNATION"
  | "SALARY"
  | "CONTRACT_PERIOD"
  | "OTHER";

export const submitOfferLetterChangeRequest = async (payload: {
  changeType: OfferLetterChangeType;
  requestedDetails: string;
}) =>
  fetchData({
    endpoint: "/onboarding/offer-letter-change-requests",
    method: "POST",
    params: payload,
  });

export const getMyActiveOfferLetterChangeRequest = async () =>
  fetchData({
    endpoint: "/onboarding/offer-letter-change-requests/my-active-request",
    method: "GET",
    cache: "no-store",
  });

export const getActiveChangeRequestForCandidate = async (candidateId: string) =>
  fetchData({
    endpoint: `/onboarding/offer-letter-change-requests/candidate/${candidateId}`,
    method: "GET",
    cache: "no-store",
  });

/** Called by whichever role (Division ER or Division Head) actually onboarded the candidate. */
export const editAndAdvanceByCreator = async (
  candidateId: string,
  payload: Record<string, unknown>,
) =>
  fetchData({
    endpoint: `/onboarding/offer-letter-change-requests/candidate/${candidateId}/edit-and-advance`,
    method: "PUT",
    params: payload,
  });

export const rejectOfferLetterChangeRequest = async (
  candidateId: string,
  comment: string,
) =>
  fetchData({
    endpoint: `/onboarding/offer-letter-change-requests/candidate/${candidateId}/reject`,
    method: "POST",
    params: { comment },
  });
