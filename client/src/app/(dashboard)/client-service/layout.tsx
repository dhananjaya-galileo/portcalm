import { ClientServiceBasePathProvider } from "@/components/modules/client-service/shared";

export default function Layout({ children }: { children: React.ReactNode }) {
  // Default bases: puts the shared report API back on the Client Service
  // endpoints if another dashboard (e.g. HRBP) pointed it elsewhere earlier.
  return <ClientServiceBasePathProvider>{children}</ClientServiceBasePathProvider>;
}
