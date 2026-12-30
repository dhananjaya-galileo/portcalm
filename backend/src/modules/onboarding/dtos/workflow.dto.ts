import { CandidateType, OnboardingStatus } from "../../../../prisma/generated/prisma/enums";


export type OnboardingFormDTO = {
  id: string;
  candidateName: string;
  candidateType: CandidateType;
  workflowId: string;
  currentStepOrder: number;
  createdBy: string;
  status: OnboardingStatus;
};