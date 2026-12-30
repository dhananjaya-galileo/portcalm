"use client";

import { useParams } from "next/navigation";
import { MoveInForm } from "@/components/modules/shared/transfer/MoveInForm";

export default function HrbpMoveInPage() {
  const { id } = useParams<{ id: string }>();
  return <MoveInForm transferId={id} backHref="/hrbp/transfers/move-in" />;
}
