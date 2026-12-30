"use client";

import { useParams } from "next/navigation";
import { MoveOutChecklistForm } from "@/components/modules/shared/transfer/MoveOutChecklistForm";

export default function HrbpMoveOutPage() {
  const { id } = useParams<{ id: string }>();
  return <MoveOutChecklistForm transferId={id} backHref="/hrbp/transfers/move-out" />;
}
