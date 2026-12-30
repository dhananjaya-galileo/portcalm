import { VisaBasePathProvider } from "@/contexts/VisaBasePathContext";

export default function VisaTeamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <VisaBasePathProvider basePath="/visa/team">
      {children}
    </VisaBasePathProvider>
  );
}
