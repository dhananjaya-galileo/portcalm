import { Prisma } from "../../../../prisma/generated/prisma/client";
type CandidateBase = Prisma.CandidateGetPayload<{}>;
type CandidateWithRelations = Prisma.CandidateGetPayload<{
    include: {
        visaImmigration: true;
        emergencyContacts: true;
        languageSkills: true;
        computerSkills: true;
        previousEmployments: true;
        educations: true;
        personalReferences: true;
        documents: true;
        allowances: true;
        variablePays: true;
    };
}>;

export { CandidateWithRelations, CandidateBase };