"use client";

import { useParams } from "next/navigation";
import { MoveOutChecklistForm } from "@/components/modules/shared/transfer/MoveOutChecklistForm";

export default function DivisionErMoveOutPage() {
  const { id } = useParams<{ id: string }>();
  return <MoveOutChecklistForm transferId={id} backHref="/division-er/transfers/move-out" />;
}
