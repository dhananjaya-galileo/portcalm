import { DivisionHeadLayoutClient } from "@/components/modules/division-head/DivisionHeadLayoutClient";

export default function DivisionHeadLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DivisionHeadLayoutClient>{children}</DivisionHeadLayoutClient>;
}
