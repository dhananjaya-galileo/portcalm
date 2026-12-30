// validation/employmentApplication.schema.ts

import { z } from 'zod';

const linguisticSkillSchema = z.object({
  speak: z.enum(['Excellent', 'Good', 'Fair', 'Poor', 'None']),
  read: z.enum(['Excellent', 'Good', 'Fair', 'Poor', 'None']),
  write: z.enum(['Excellent', 'Good', 'Fair', 'Poor', 'None']),
});

const previousEmploymentSchema = z.object({
  companyName: z.string().min(1, 'Company name is required'),
  employmentPeriod: z.string().min(1, 'Employment period is required'),
  reasonOfLeaving: z.string().optional(),
});

const personalReferenceSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  designation: z.string().min(1, 'Designation is required'),
  contactNo: z.string().min(1, 'Contact number is required'),
  emailAddress: z.string().email('Invalid email address').optional(),
});

export const employmentApplicationSchema = z.object({
  // Position Info
  positionAppliedFor: z.string().min(1, 'Position applied for is required'),
  howHeardAboutJob: z.string().optional(),

  // Personal Information (MANDATORY)
  fullName: z.string().min(1, 'Full name is required'),
  nameWithInitials: z.string().min(1, 'Name with initials is required'),
  calledName: z.string().optional(),
  dateOfBirth: z.string().datetime().or(z.date()),
  placeOfBirth: z.string().min(1, 'Place of birth is required'),
  gender: z.enum(['Male', 'Female', 'Other']),
  maritalStatus: z.enum(['Single', 'Married', 'Divorced', 'Widowed']),
  religion: z.string().min(1, 'Religion is required'),
  nicOrPassport: z.string().min(1, 'NIC or Passport number is required'),
  expatOrLocal: z.enum(['Expat', 'Local']),
  nationality: z.string().min(1, 'Nationality is required'),
  tinNumber: z.string().optional(),
  contactNumber: z.string().min(1, 'Contact number is required'),
  emailAddress: z.string().email('Invalid email address'),
  permanentAddress: z.string().min(1, 'Permanent address is required'),
  residentialAddress: z.string().min(1, 'Residential address is required'),
  countryOfResidence: z.string().min(1, 'Country of residence is required'),
  provinceOrState: z.string().optional(),

  // Passport Information (MANDATORY)
  passportNumber: z.string().optional(),
  passportPlaceIssued: z.string().optional(),
  passportDateIssued: z.string().datetime().or(z.date()).optional(),
  passportDateExpiry: z.string().datetime().or(z.date()).optional(),
  passportNationality: z.string().optional(),
  passportComments: z.string().optional(),

  // Emergency Contact (MANDATORY)
  emergencyContactName: z.string().min(1, 'Emergency contact name is required'),
  emergencyContactRelationship: z.string().min(1, 'Relationship is required'),
  emergencyContactAddress: z.string().min(1, 'Emergency contact address is required'),
  emergencyContactEmail: z.string().email().optional(),
  emergencyContactOfficeNo: z.string().optional(),
  emergencyContactMobileNo: z.string().min(1, 'Emergency mobile number is required'),

  // Linguistic Skills
  linguisticSkills: z.object({
    english: linguisticSkillSchema.optional(),
    sinhala: linguisticSkillSchema.optional(),
    tamil: linguisticSkillSchema.optional(),
    mandarin: linguisticSkillSchema.optional(),
    hindi: linguisticSkillSchema.optional(),
    other: z.object({
      language: z.string().optional(),
      skills: linguisticSkillSchema.optional(),
    }).optional(),
  }),

  // Computer Skills
  computerSkills: z.array(z.string()).default([]),

  // Current Employment
  currentCompanyName: z.string().optional(),
  currentHeadSupervisor: z.string().optional(),
  currentEmploymentPeriod: z.string().optional(),
  currentTelephoneNumber: z.string().optional(),
  currentPositionHeld: z.string().optional(),
  currentSalaryDrawn: z.string().optional(),
  currentReasonOfLeaving: z.string().optional(),

  // Previous Employment
  previousEmployment: z.array(previousEmploymentSchema).optional(),

  // Education Qualifications
  primaryEducation: z.string().optional(),
  primaryEducationYear: z.string().datetime().or(z.date()).optional(),
  secondaryEducation: z.string().optional(),
  secondaryEducationYear: z.string().datetime().or(z.date()).optional(),
  advanceLevelEducation: z.string().optional(),
  advanceLevelYear: z.string().datetime().or(z.date()).optional(),
  higherEducation: z.string().optional(),
  higherEducationYear: z.string().datetime().or(z.date()).optional(),
  professionalEducation: z.string().optional(),
  professionalEducYear: z.string().datetime().or(z.date()).optional(),

  // Health (MANDATORY)
  physicalDisability: z.string().optional(),
  majorIllnesses: z.string().optional(),

  // Personal References
  personalReferences: z.array(personalReferenceSchema).optional(),

  // Previous Employment with Port City BPO
  previousPortCityDate: z.string().datetime().or(z.date()).optional(),
  previousPortCityPosition: z.string().optional(),
  previousPortCityDivision: z.string().optional(),

  // Bank Account Details (MANDATORY)
  bankName: z.string().optional(),
  bankAccountNumber: z.string().optional(),
  bankBranch: z.string().optional(),
  accountHolderName: z.string().optional(),

  // Connections
  connectionsAtPortCity: z.string().optional(),
});

export type EmploymentApplicationInput = z.infer<typeof employmentApplicationSchema>;