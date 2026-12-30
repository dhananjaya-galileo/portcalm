import HrbpReportsLayout from "@/components/modules/hrbp-reports/HrbpReportsLayout";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <HrbpReportsLayout basePath="/hrbp-head/division-reports">{children}</HrbpReportsLayout>;
}
