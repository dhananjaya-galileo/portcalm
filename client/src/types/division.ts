export interface HRTeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
  department?: string;
}

export interface HRTeamResponse {
  hrbpTeam: HRTeamMember[];
  hrbpHeads: HRTeamMember[];
  divisionHeads: HRTeamMember[];
  divisionErTeam: HRTeamMember[];
}

export interface FeeType {
  id?: string;
  type: string;
  name?: string;
  currencyType: "USD" | "Percentage";
  amount: number;
  periodicity: string;
  category: "both" | "local" | "expat";
  isFixed?: boolean;
  isCustom?: boolean;
}

export interface FormSubDivision {
  id: string;
  name: string;
  code: string;
  location: string[];
  hrbp: string;
  hrbpLead: string;
  divisionHead: string;
  divisionEr: string;
}

export interface DivisionForm {
  companyName: string;
  companyRegistrationNumber: string;
  companyOwnerName: string;
  companyPhoneNumber: string;
  companyAddress: string;
  companyProductCode: string;
  companyEmail: string;
  subDivisions: FormSubDivision[];
  feeTypes: FeeType[];
}

export interface FormError {
  [key: string]: string;
}

export const PERIODICITY_OPTIONS = [
  "One Time",
  "Monthly",
  "Quarterly",
  "Half Yearly",
  "Yearly",
] as const;

export const initialFormState: DivisionForm = {
  companyName: "",
  companyRegistrationNumber: "",
  companyOwnerName: "",
  companyPhoneNumber: "",
  companyAddress: "",
  companyProductCode: "",
  companyEmail: "",
  subDivisions: [
    {
      id: "1",
      name: "",
      code: "",
      location: [""],
      hrbp: "",
      hrbpLead: "",
      divisionHead: "",
      divisionEr: "",
    },
  ],
  feeTypes: [],
};
