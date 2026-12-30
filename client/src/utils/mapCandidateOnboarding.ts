import { EmployeeOnboardingForm } from "@/types/candidate-onboarding-form";
import { CandidateOnboardingPayload } from "@/types/candidate-onboarding-payload";

export const mapEmployeeFormToPayload = (
  values: EmployeeOnboardingForm,
): CandidateOnboardingPayload => {
  const isExpat = values.employeeType === "Expat";

  return {
    employeeId: values.employeeId,
    employeeNo: values.employeeNo,
    hrNo: values.hrNo,

    fullName: values.fullName,
    nameWithInitials: values.nameWithInitials,
    preferredName: values.calledName,

    dateOfBirth: values.dateOfBirth,
    placeOfBirth: values.placeOfBirth,

    gender: values.gender?.toUpperCase() === "FEMALE" ? "FEMALE" : "MALE",

    maritalStatus: values.maritalStatus,
    nationality: values.nationality,

    nicOrPassport: values.nicOrPassport,
    tinNumber: values.tinNumber,

    contactNumber: `${values.countryCode}${values.phoneNumber}`,
    email: values.email,

    permanentAddress: values.permanentAddress,
    residentialAddress: values.residentialAddress,
    countryOfResidence: values.countryOfResidence,
    province: values.province,

    isExpat,
    residencyType: isExpat ? "EXPAT" : "LOCAL",

    designation: values.designation,
    divisionCode: values.divisionCode,
    subdivisionCode: values.subdivisionCode,

    employmentType: values.employmentType,
    commencementDate: values.commencementDate,
    probationPeriod: values.probationPeriod,

    shiftTime: values.shiftTime,
    workLocation: values.workLocation,

    basicSalary: values.basicSalary,
    allowance: values.allowance,
    epfEtfDeduction: values.epfEtfDeduction,
    otherAllowance: values.otherAllowance,
    currencyType: values.currencyType,

    bankName: values.bankName,
    bankAccountNumber: values.bankAccountNumber,
    accountHolderName: values.bankAccountName,
    bankBranch: values.bankBranch,
    branchCode: values.branchCode,
    swiftCode: values.swiftCode,

    emergencyContacts:
      Array.isArray(values.emergencyContact) && values.emergencyContact.length
        ? values.emergencyContact.map(
            (c: {
              name: any;
              relationship: any;
              address: any;
              email: any;
              mobile: any;
              officeNumber: any;
            }) => ({
              contactPersonName: c.name,
              relationship: c.relationship,
              address: c.address,
              emailAddress: c.email,
              mobileNumber: c.mobile,
              officeNumber: c.officeNumber,
            }),
          )
        : [],
  };
};
