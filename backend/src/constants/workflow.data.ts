export const WORKFLOWS = [
  {
    workflow: {
      code: "LOCAL_ONBOARDING_PROCESSING",
      name: "Local Onboarding Workflow",
      isActive: true,
    },
    workflowSteps: [
      {
        stepOrder: 0,
        role: "DIVISION_ER",
        conditionField: "candidateType",
        conditionValue: "LOCAL",
      },
      {
        stepOrder: 1,
        role: "DIVISION_HEAD",
        conditionField: "candidateType",
        conditionValue: "LOCAL",
      },
      {
        stepOrder: 2,
        role: "ONBOARDING_REVIEWER",
        conditionField: "candidateType",
        conditionValue: "LOCAL",
      },
      {
        stepOrder: 3,
        role: "ONBOARDING_APPROVER",
        conditionField: "candidateType",
        conditionValue: "LOCAL",
      },
      {
        stepOrder: 4,
        role: "SENIOR_MANAGER_HR",
        conditionField: "candidateType",
        conditionValue: "LOCAL",
      },
      {
        stepOrder: 5,
        role: "CANDIDATE",
        conditionField: "candidateType",
        conditionValue: "LOCAL",
      },
      {
        stepOrder: 6,
        role: "GM",
        conditionField: "candidateType",
        conditionValue: "LOCAL",
      },
    ],
  },
  {
    workflow: {
      code: "VISA_PROCESSING_POEA",
      name: "Visa Workflow for POEA",
      isActive: true,
    },
    workflowSteps: [
      {
        stepOrder: 0,
        role: "DIVISION_ER",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 1,
        role: "DIVISION_HEAD",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 2,
        role: "POEA_VISA_PROCESSOR",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 3,
        role: "VISA_APPROVER",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 4,
        role: "VISA_TEAM_HEAD",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 5,
        role: "SENIOR_MANAGER_HR",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 6,
        role: "VISA_TEAM",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      }
    ],
  },
  {
    workflow: {
      code: "VISA_PROCESSING_LE_ENTRY_VISA",
      name: "Visa Workflow for LE/Entry Visa",
      isActive: true,
    },
    workflowSteps: [
      {
        stepOrder: 0,
        role: "DIVISION_ER",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 1,
        role: "DIVISION_HEAD",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 2,
        role: "VISA_REVIEWER",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 3,
        role: "VISA_APPROVER",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 4,
        role: "VISA_TEAM_HEAD",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 5,
        role: "SENIOR_MANAGER_HR",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      },
      {
        stepOrder: 6,
        role: "VISA_TEAM",
        conditionField: "candidateType",
        conditionValue: "EXPAT",
      }
    ],
  },
  {
    workflow: {
      code: "INTERNAL_TRANSFER",
      name: "Internal Transfer Workflow",
      isActive: true,
    },
    workflowSteps: [
      {
        stepOrder: 1,
        role: "HRBP_HEAD",
      },
      {
        stepOrder: 2,
        role: "HRBP",
      },
      {
        stepOrder: 3,
        role: "DIVISION_HEAD",
      },
    ],
  },
]