import { ClientServiceBasePathProvider } from "@/components/modules/client-service/shared";

export default function HrDataAnalystLayout({ children }: { children: React.ReactNode }) {
  // The shared Client Service report views link within this dashboard.
  return (
    <ClientServiceBasePathProvider basePath="/hr-data-analyst">{children}</ClientServiceBasePathProvider>
  );
}
