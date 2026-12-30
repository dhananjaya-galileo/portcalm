import GeneralHRApprovalListPage from "@/components/modules/executive/pages/GeneralHRApprovalListPage";

export default function GMApprovalsPage() {
  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <GeneralHRApprovalListPage pendingAtRole="GM" />
    </div>
  );
}
