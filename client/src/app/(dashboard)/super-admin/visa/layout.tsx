import { VisaBasePathProvider } from "@/contexts/VisaBasePathContext";

export default function SuperAdminVisaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <VisaBasePathProvider basePath="/super-admin/visa">
      {children}
    </VisaBasePathProvider>
  );
}
