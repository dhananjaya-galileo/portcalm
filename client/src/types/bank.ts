export interface BankBranch {
  id: string;
  name: string;
  code: string;
  swiftCode: string;
  bankId?: string;
}

export interface Bank {
  id: string;
  name: string;
  code: string;
  branches?: BankBranch[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateBankInput {
  name: string;
  code: string;
  branches?: { name: string; code: string; swiftCode: string }[];
}

export interface UpdateBankInput {
  name?: string;
  code?: string;
  branches?: { id?: string; name: string; code: string; swiftCode: string }[];
}
