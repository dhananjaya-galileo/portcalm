import { prisma } from "./src/lib/prisma";

async function main() {
  const candidate = await prisma.candidate.findFirst({
    where: { email: "rayl@gmail.com" },
    select: { id: true, fullName: true, isExpat: true },
  });
  console.log("candidate:", candidate);
  if (!candidate) return;

  const doc = await prisma.candidateDocument.findFirst({
    where: { candidateId: candidate.id, documentType: "OFFER-LOCAL" },
  });
  console.log("OFFER-LOCAL doc:", doc);

  const smApproval = await prisma.approvalTransaction.findFirst({
    where: { formId: candidate.id, role: "SENIOR_MANAGER_HR", action: "APPROVED" },
  });
  console.log("SeniorManagerHR approval transaction:", smApproval);

  const allTx = await prisma.approvalTransaction.findMany({
    where: { formId: candidate.id },
    select: { role: true, action: true, actedAt: true },
    orderBy: { actedAt: "asc" },
  });
  console.log("all approval transactions:", allTx);
}

main().then(() => process.exit(0)).catch((e: any) => { console.error(e); process.exit(1); });
