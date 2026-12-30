// Runtime validation is handled entirely by Zod (validators/finance.schema.ts).
// These classes/types exist solely for TypeScript type safety in the service layer.

import z from "zod";
import { feeItemSchema } from "../validators/finance.schema";

export class SubDivisionDto {
  lobName!: string;
  lobCode!: string;
  hrbpHeadId?: string;
  hrbpId?: string;
  divisionHeadId?: string;
  divisionErId?: string;
  location!: string[];
  shiftTime?: string | string[];
}

export class UpdateSubDivisionDto {
  id?: string;
  lobName?: string;
  lobCode?: string;
  hrbpHeadId?: string;
  hrbpId?: string;
  divisionHeadId?: string;
  divisionErId?: string;
  location?: string[];
  shiftTime?: string | string[];
  isActive?: boolean;
}

export class CompanyDto {
  companyName!: string;
  productCode!: string;
  registrationNumber!: string;
  address?: string;
  phone!: string;
  ownerName!: string;
  email!: string;
  countryName!: string;
  signedDate?: string;
  agreementValidityPeriod?: string;
}

export class UpdateCompanyDto {
  companyName?: string;
  countryName!: string;
  productCode?: string;
  registrationNumber?: string;
  address?: string;
  phone?: string;
  ownerName?: string;
  email?: string;
  isActive?: boolean;
  signedDate?: string;
  agreementValidityPeriod?: string;
}

// ─────────────────────────────────────────────
// Fee enums (mirror Zod enums in finance.schema.ts)
// ─────────────────────────────────────────────
export type FeeCategoryType = "FIXED" | "LOCAL_EMPLOYEE" | "EXPAT_EMPLOYEE";

export type FeeTypeType =
  | "REGISTRATION"
  | "SERVICE_FEE"
  | "SECURITY_DEPOSIT"
  | "ONBOARDING_FEE"
  | "HR_MANAGEMENT"
  | "VISA_PROCESSING"
  | "CUSTOM";

export type CurrencyType = "USD" | "PERCENTAGE";

export type FeePeriodicity = "ONE_TIME" | "MONTHLY" | "ANNUAL";

export type FeeItem = z.infer<typeof feeItemSchema>;

// ─────────────────────────────────────────────
// Fee item — one row per fee in the flat array
// ─────────────────────────────────────────────
export class FeeItemDto {
  category!: FeeCategoryType;
  feeType!: FeeTypeType;
  feeName?: string;
  amount!: number;
  currencyType!: CurrencyType;
  periodicity!: FeePeriodicity;
  sortOrder?: number;

  static buildFeeJsonStructure(fees: FeeItemDto[]): {
    fixedFees: Record<string, any>;
    localEmployeeFees: Record<string, any>;
    expatEmployeeFees: Record<string, any>;
  } {
    const feeTypeToKey: Record<string, string> = {
      REGISTRATION: "registration",
      SERVICE_FEE: "serviceFee",
      SECURITY_DEPOSIT: "securityDeposit",
      ONBOARDING_FEE: "onboardingFee",
      HR_MANAGEMENT: "hrManagement",
    };

    const fixedFees: Record<string, any> = { customFees: [] };
    const localEmployeeFees: Record<string, any> = {};
    const expatEmployeeFees: Record<string, any> = { visaProcessingFees: [] };

    for (const fee of fees) {
      const feeData: Record<string, any> = {
        amount: fee.amount,
        currencyType: fee.currencyType,
        periodicity: fee.periodicity,
      };
      if (fee.sortOrder !== undefined) feeData.sortOrder = fee.sortOrder;

      if (fee.category === "FIXED") {
        if (fee.feeType === "CUSTOM") {
          fixedFees.customFees.push({ ...feeData, feeName: fee.feeName ?? "" });
        } else {
          const key = feeTypeToKey[fee.feeType];
          if (key) fixedFees[key] = feeData;
        }
      } else if (fee.category === "LOCAL_EMPLOYEE") {
        const key = feeTypeToKey[fee.feeType];
        if (key) localEmployeeFees[key] = feeData;
      } else if (fee.category === "EXPAT_EMPLOYEE") {
        if (fee.feeType === "VISA_PROCESSING") {
          // Save as array — preserves all visa fee entries as-is
          expatEmployeeFees.visaProcessingFees.push({ ...feeData, name: fee.feeName ?? "" });
        } else {
          const key = feeTypeToKey[fee.feeType];
          if (key) expatEmployeeFees[key] = feeData;
        }
      }
    }

    return { fixedFees, localEmployeeFees, expatEmployeeFees };
  }

  static fromStoredFormat(stored: { fixedFees: any; localEmployeeFees: any; expatEmployeeFees: any }): FeeItem[] {
    const items: FeeItem[] = [];
    const ff = (stored.fixedFees as any) || {};
    const lf = (stored.localEmployeeFees as any) || {};
    const ef = (stored.expatEmployeeFees as any) || {};
    let sortOrder = 1;
    const add = (item: Omit<FeeItem, 'sortOrder'>) => items.push({ ...item, sortOrder: sortOrder++ });

    // Reads from new object format { amount, currencyType, periodicity }
    // or old flat format (key = amount, key+'Currency', key+'Periodicity')
    const readFee = (obj: any, key: string, defaultCurrency = 'USD', defaultPeriodicity = 'ONE_TIME') => {
      const val = obj[key];
      if (val == null) return null;
      if (typeof val === 'object' && !Array.isArray(val)) {
        return { amount: val.amount ?? 0, currencyType: val.currencyType || defaultCurrency, periodicity: val.periodicity || defaultPeriodicity };
      }
      return { amount: Number(val), currencyType: obj[`${key}Currency`] || defaultCurrency, periodicity: obj[`${key}Periodicity`] || defaultPeriodicity };
    };

    const reg = readFee(ff, 'registration', 'USD', 'MONTHLY');
    if (reg) add({ category: 'FIXED', feeType: 'REGISTRATION', ...reg });

    const svc = readFee(ff, 'serviceFee', 'USD', 'MONTHLY');
    if (svc) add({ category: 'FIXED', feeType: 'SERVICE_FEE', ...svc });

    const sec = readFee(ff, 'securityDeposit', 'USD', 'ONE_TIME');
    if (sec) add({ category: 'FIXED', feeType: 'SECURITY_DEPOSIT', ...sec });

    if (Array.isArray(ff.customFees)) {
      for (const cf of ff.customFees) {
        add({ category: 'FIXED', feeType: 'CUSTOM', feeName: cf.feeName || cf.name, amount: cf.amount || 0, currencyType: cf.currencyType || cf.currency || 'USD', periodicity: cf.periodicity || 'ONE_TIME' });
      }
    }

    const loOnboard = readFee(lf, 'onboardingFee', 'USD', 'ONE_TIME');
    if (loOnboard) add({ category: 'LOCAL_EMPLOYEE', feeType: 'ONBOARDING_FEE', ...loOnboard });

    const loHR = readFee(lf, 'hrManagement', 'USD', 'MONTHLY');
    if (loHR) add({ category: 'LOCAL_EMPLOYEE', feeType: 'HR_MANAGEMENT', ...loHR });

    const exOnboard = readFee(ef, 'onboardingFee', 'USD', 'ONE_TIME');
    if (exOnboard) add({ category: 'EXPAT_EMPLOYEE', feeType: 'ONBOARDING_FEE', ...exOnboard });

    const exHR = readFee(ef, 'hrManagement', 'USD', 'MONTHLY');
    if (exHR) add({ category: 'EXPAT_EMPLOYEE', feeType: 'HR_MANAGEMENT', ...exHR });

    // Legacy single visa field (backward compat for old records)
    if (ef.visaProcessing != null && !Array.isArray(ef.visaProcessingFees)) {
      const vp = readFee(ef, 'visaProcessing', 'USD', 'ONE_TIME');
      if (vp) add({ category: 'EXPAT_EMPLOYEE', feeType: 'VISA_PROCESSING', ...vp });
    }
    // New array format (DTO format)
    if (Array.isArray(ef.visaProcessingFees)) {
      for (const vf of ef.visaProcessingFees) {
        add({ category: 'EXPAT_EMPLOYEE', feeType: 'VISA_PROCESSING', feeName: vf.name, amount: vf.amount || 0, currencyType: vf.currencyType || vf.currency || 'USD', periodicity: vf.periodicity || 'ONE_TIME' });
      }
    }

    return items;
  }
}

export class UpdateFeeItemDto {
  category?: FeeCategoryType;
  feeType?: FeeTypeType;
  feeName?: string;
  amount?: number;
  currencyType?: CurrencyType;
  periodicity?: FeePeriodicity;
  sortOrder?: number;
}

export class CreateDivisionDto {
  company!: CompanyDto;
  subDivisions?: SubDivisionDto[];
  feeConfiguration?: FeeItemDto[];
}

export class UpdateDivisionDto {
  company?: UpdateCompanyDto;
  subDivisions?: UpdateSubDivisionDto[];
  feeConfiguration?: UpdateFeeItemDto[];
}

export class SubdivisionDetails {
  id?: string;
  lobCode?: string;
  lobName?: string;
  location?: string[];
  shiftTime?: string;
  isActive?: boolean;
  hrbpId?: string;
  hrbpHeadId?: string;
  divisionErId?: string;
  divisionHeadId?: string;
}

export class DivisionWithRole {
  id?: string;
  companyName?: string;
  productCode?: string;
  agreementValidityPeriod?: string | null;
  isActive?: boolean;
  userDetails?: string;
  subdivisions?: SubdivisionDetails[];
}
