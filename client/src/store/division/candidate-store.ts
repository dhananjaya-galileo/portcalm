import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Candidate } from "@/types/candidate";
import {
  getAllCandidateByDivision,
  getCandidateIdByDivision,
} from "@/api/onboarding-division";

interface CandidateStore {
  candidates: Candidate[];
  listLoading: boolean;
  listError: string | null;
  lastFetched: number | null;

  currentCandidate: Candidate | null;
  detailsLoading: boolean;
  detailsError: string | null;

  candidateCache: Record<string, { data: Candidate; timestamp: number }>;

  fetchCandidates: (forceRefresh?: boolean) => Promise<void>;
  fetchCandidate: (id: string, forceRefresh?: boolean) => Promise<void>;
  getCandidateById: (id: string) => Candidate | undefined;

  clearDetailsCache: () => void;
}

const LIST_CACHE_DURATION = 5 * 60 * 1000;
const DETAILS_CACHE_DURATION = 10 * 60 * 1000;

export const useCandidateStore = create<CandidateStore>()(
  persist(
    (set, get) => ({
      candidates: [],
      listLoading: false,
      listError: null,
      lastFetched: null,

      currentCandidate: null,
      detailsLoading: false,
      detailsError: null,

      candidateCache: {},

      fetchCandidates: async (forceRefresh = false) => {
        const state = get();

        if (
          !forceRefresh &&
          state.lastFetched &&
          Date.now() - state.lastFetched < LIST_CACHE_DURATION &&
          state.candidates.length > 0
        ) {
          return;
        }

        try {
          set({ listLoading: true, listError: null });
          const res = await getAllCandidateByDivision();
          set({
            candidates: res?.data ?? [],
            listLoading: false,
            lastFetched: Date.now(),
          });
        } catch (err) {
          console.error(err);
          set({
            listError: "Failed to load candidates",
            listLoading: false,
            lastFetched: null,
          });
        }
      },

      getCandidateById: (id: string) => {
        const state = get();
        return (
          state.candidates.find((c) => c.id === id) ||
          state.candidateCache[id]?.data
        );
      },

      fetchCandidate: async (id: string, forceRefresh = false) => {
        const state = get();

        // cache hit
        const cached = state.candidateCache[id];
        if (
          !forceRefresh &&
          cached &&
          Date.now() - cached.timestamp < DETAILS_CACHE_DURATION
        ) {
          set({
            currentCandidate: cached.data,
            detailsLoading: false,
            detailsError: null,
          });
          return;
        }

        try {
          set({
            detailsLoading: true,
            detailsError: null,
            // ❌ don't set currentCandidate null (avoid flicker)
          });

          const res = await getCandidateIdByDivision(id);
          const data = res?.data ?? res;

          if (!data) {
            set({
              currentCandidate: null,
              detailsLoading: false,
              detailsError: "Candidate not found",
            });
            return;
          }

          set((prev) => ({
            currentCandidate: data,
            detailsLoading: false,
            detailsError: null,
            candidateCache: {
              ...prev.candidateCache,
              [id]: { data, timestamp: Date.now() },
            },
          }));
        } catch (err) {
          console.error(err);
          set({
            detailsLoading: false,
            detailsError: "Failed to load candidate details",
          });
        }
      },

      clearDetailsCache: () => set({ candidateCache: {} }),
    }),
    {
      name: "candidate-store",
      partialize: (state) => ({
        candidates: state.candidates,
        lastFetched: state.lastFetched,
        candidateCache: state.candidateCache,
      }),
    },
  ),
);
