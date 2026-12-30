"use client";

import { createContext, useContext, type ReactNode } from "react";

const DEFAULT_BASE_PATH = "/visa/team";

const VisaBasePathContext = createContext<string>(DEFAULT_BASE_PATH);

export function VisaBasePathProvider({
  basePath = DEFAULT_BASE_PATH,
  children,
}: {
  basePath?: string;
  children: ReactNode;
}) {
  return (
    <VisaBasePathContext.Provider value={basePath}>
      {children}
    </VisaBasePathContext.Provider>
  );
}

export function useVisaBasePath() {
  return useContext(VisaBasePathContext);
}
