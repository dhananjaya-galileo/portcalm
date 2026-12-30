"use client";

import { useParams } from "next/navigation";
import { MoveOutApproval } from "@/components/modules/shared/transfer/MoveOutApproval";

export default function DivisionHeadMoveOutApprovalPage() {
  const { id } = useParams<{ id: string }>();
  return <MoveOutApproval transferId={id} backHref="/division-head/transfers/move-out" />;
}
