import { create } from "zustand";

interface OfferLetterState {
  offerLetters: Record<string, string>; // candidateId -> blobUrl
  setOfferLetter: (candidateId: string, url: string) => void;
  getOfferLetter: (candidateId: string) => string | null;
  clearOfferLetter: (candidateId: string) => void;
}

export const useOfferLetterStore = create<OfferLetterState>((set, get) => ({
  offerLetters: {},

  setOfferLetter: (candidateId, url) =>
    set((state) => ({
      offerLetters: { ...state.offerLetters, [candidateId]: url },
    })),

  getOfferLetter: (candidateId) =>
    get().offerLetters[candidateId] || null,

  clearOfferLetter: (candidateId) =>
    set((state) => {
      const updated = { ...state.offerLetters };
      delete updated[candidateId];
      return { offerLetters: updated };
    }),
}));
