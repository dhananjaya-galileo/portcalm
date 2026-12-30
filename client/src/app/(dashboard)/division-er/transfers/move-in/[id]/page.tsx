"use client";

import { useParams } from "next/navigation";
import { MoveInForm } from "@/components/modules/shared/transfer/MoveInForm";

export default function DivisionErMoveInPage() {
  const { id } = useParams<{ id: string }>();
  return <MoveInForm transferId={id} backHref="/division-er/transfers/move-in" />;
}
