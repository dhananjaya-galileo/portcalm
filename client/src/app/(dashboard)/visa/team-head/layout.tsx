import { VisaBasePathProvider } from "@/contexts/VisaBasePathContext";

export default function VisaTeamHeadLayout({ children }: { children: React.ReactNode }) {
  return (
    <VisaBasePathProvider basePath="/visa/team-head">
      {children}
    </VisaBasePathProvider>
  );
}
