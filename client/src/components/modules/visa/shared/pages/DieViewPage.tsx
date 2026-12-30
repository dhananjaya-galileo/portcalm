import DieCandidateBatchPage from "./DieCandidateBatchPage";
import DieEmployeeBatchPage from "./DieEmployeeBatchPage";
import DieDependantBatchPage from "./DieDependantBatchPage";

interface DieViewPageProps {
  batchId: string;
  pcecRefNo?: string;
  batchType?: "CANDIDATE" | "EMPLOYEE" | "DEPENDANT" | string | null;
  readOnly?: boolean;
  refreshKey?: number;
  onEntryChanged?: () => void;
}

export default function DieViewPage({ batchId, batchType, readOnly, refreshKey, onEntryChanged }: DieViewPageProps) {
  if (batchType === "DEPENDANT") {
    return <DieDependantBatchPage batchId={batchId} readOnly={readOnly} refreshKey={refreshKey} />;
  }
  if (batchType === "EMPLOYEE") {
    return <DieEmployeeBatchPage batchId={batchId} readOnly={readOnly} refreshKey={refreshKey} onEntryChanged={onEntryChanged} />;
  }
  return <DieCandidateBatchPage batchId={batchId} readOnly={readOnly} refreshKey={refreshKey} batchType={batchType} onEntryChanged={onEntryChanged} />;
}
