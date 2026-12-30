import ExcelJS from "exceljs";
import { PayrollStatus } from "../../../../prisma/generated/prisma/client";
import { BaseService } from "../../../core/BaseService";
import { prisma } from "../../../lib/prisma";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { PayrollRepository } from "../repositories/payroll.repository";

type BankFormat = "GENERIC" | "BOC" | "SAMPATH" | "HNB" | "PEOPLES";

/* -------------------------------------------------------------------------- */
/*                            FORMAT BUILDERS                                 */
/* -------------------------------------------------------------------------- */

async function buildGenericXlsx(payrolls: any[], cycle: any): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Bank File");

  sheet.columns = [
    { header: "EmployeeNo", key: "employeeNo", width: 14 },
    { header: "FullName", key: "fullName", width: 24 },
    { header: "BankName", key: "bankName", width: 20 },
    { header: "BankCode", key: "bankCode", width: 12 },
    { header: "BranchCode", key: "branchCode", width: 14 },
    { header: "AccountNumber", key: "accountNumber", width: 24 },
    { header: "AccountHolderName", key: "accountHolderName", width: 24 },
    { header: "NetSalary", key: "netSalary", width: 14 },
    { header: "Month", key: "month", width: 8 },
    { header: "Year", key: "year", width: 8 },
  ];

  payrolls.forEach((p) => {
    const emp = p.employee;
    const row = sheet.addRow({
      employeeNo: emp.employeeNo ?? "",
      fullName: emp.fullName ?? "",
      bankName: emp.bankName ?? "",
      bankCode: emp.bankCode ?? "",
      branchCode: emp.branchCode ?? "",
      accountNumber: String(emp.bankAccountNumber ?? ""),
      accountHolderName: emp.accountHolderName ?? "",
      netSalary: parseFloat(p.netSalary),
      month: cycle.month,
      year: cycle.year,
    });
    // Force account number cell to text — prevents Excel/LibreOffice from converting to scientific notation
    row.getCell("accountNumber").numFmt = "@";
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

async function buildBocXlsx(payrolls: any[], cycle: any): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Bank File");

  sheet.columns = [
    { header: "SEQ", key: "seq", width: 8 },
    { header: "ACCOUNT_NO", key: "accountNo", width: 24 },
    { header: "ACCOUNT_NAME", key: "accountName", width: 24 },
    { header: "BANK_CODE", key: "bankCode", width: 12 },
    { header: "BRANCH_CODE", key: "branchCode", width: 14 },
    { header: "AMOUNT", key: "amount", width: 14 },
    { header: "PAYMENT_DETAILS", key: "paymentDetails", width: 30 },
    { header: "CURRENCY", key: "currency", width: 10 },
  ];

  payrolls.forEach((p, idx) => {
    const emp = p.employee;
    const row = sheet.addRow({
      seq: idx + 1,
      accountNo: String(emp.bankAccountNumber ?? ""),
      accountName: emp.accountHolderName ?? emp.fullName ?? "",
      bankCode: emp.bankCode ?? "7010",
      branchCode: emp.branchCode ?? "",
      amount: parseFloat(p.netSalary).toFixed(2),
      paymentDetails: `SALARY ${String(cycle.month).padStart(2, "0")}/${cycle.year}`,
      currency: "USD",
    });
    row.getCell("accountNo").numFmt = "@";
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

async function buildSampathXlsx(payrolls: any[], cycle: any): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Bank File");

  sheet.columns = [
    { header: "REFERENCE_NO", key: "referenceNo", width: 20 },
    { header: "DATE", key: "date", width: 14 },
    { header: "CURRENCY", key: "currency", width: 10 },
    { header: "TRANSACTION_AMOUNT", key: "transactionAmount", width: 18 },
    { header: "SENDER_ACCOUNT", key: "senderAccount", width: 24 },
    { header: "SENDER_NAME", key: "senderName", width: 24 },
    { header: "BENEFICIARY_ACCOUNT", key: "beneficiaryAccount", width: 24 },
    { header: "BENEFICIARY_NAME", key: "beneficiaryName", width: 24 },
    { header: "BANK_CODE", key: "bankCode", width: 12 },
    { header: "BRANCH_CODE", key: "branchCode", width: 14 },
    { header: "TRANSACTION_TYPE", key: "transactionType", width: 16 },
    { header: "PURPOSE", key: "purpose", width: 30 },
  ];

  const payDate = new Date(cycle.year, cycle.month - 1, 28);
  const dateStr = `${payDate.getFullYear()}/${String(payDate.getMonth() + 1).padStart(2, "0")}/${String(payDate.getDate()).padStart(2, "0")}`;
  const periodRef = `${cycle.year}${String(cycle.month).padStart(2, "0")}`;

  payrolls.forEach((p, idx) => {
    const emp = p.employee;
    const row = sheet.addRow({
      referenceNo: `SAL${periodRef}${String(idx + 1).padStart(5, "0")}`,
      date: dateStr,
      currency: "USD",
      transactionAmount: parseFloat(p.netSalary).toFixed(2),
      senderAccount: String(emp.companyBankAccount ?? ""),
      senderName: emp.companyName ?? "PORT CITY BPO",
      beneficiaryAccount: String(emp.bankAccountNumber ?? ""),
      beneficiaryName: emp.accountHolderName ?? emp.fullName ?? "",
      bankCode: emp.bankCode ?? "",
      branchCode: emp.branchCode ?? "",
      transactionType: "CREDIT",
      purpose: `SALARY ${String(cycle.month).padStart(2, "0")}/${cycle.year}`,
    });
    row.getCell("senderAccount").numFmt = "@";
    row.getCell("beneficiaryAccount").numFmt = "@";
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

async function buildHnbXlsx(payrolls: any[], cycle: any): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Bank File");

  sheet.columns = [
    { header: "RECORD_TYPE", key: "recordType", width: 12 },
    { header: "ACCOUNT_NUMBER", key: "accountNumber", width: 24 },
    { header: "ACCOUNT_NAME", key: "accountName", width: 24 },
    { header: "AMOUNT", key: "amount", width: 14 },
    { header: "PAYMENT_DATE", key: "paymentDate", width: 14 },
    { header: "REFERENCE", key: "reference", width: 20 },
    { header: "BANK_CODE", key: "bankCode", width: 12 },
  ];

  const payDate = new Date(cycle.year, cycle.month - 1, 28);
  const payDateStr = `${String(payDate.getDate()).padStart(2, "0")}/${String(payDate.getMonth() + 1).padStart(2, "0")}/${payDate.getFullYear()}`;

  payrolls.forEach((p) => {
    const emp = p.employee;
    const row = sheet.addRow({
      recordType: "C",
      accountNumber: String(emp.bankAccountNumber ?? ""),
      accountName: emp.accountHolderName ?? emp.fullName ?? "",
      amount: parseFloat(p.netSalary).toFixed(2),
      paymentDate: payDateStr,
      reference: `SAL${cycle.year}${String(cycle.month).padStart(2, "0")}`,
      bankCode: emp.bankCode ?? "7083",
    });
    row.getCell("accountNumber").numFmt = "@";
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

async function buildPeoplesXlsx(payrolls: any[], cycle: any): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Bank File");

  sheet.columns = [
    { header: "SL_NO", key: "slNo", width: 8 },
    { header: "ACCOUNT_NO", key: "accountNo", width: 24 },
    { header: "ACCOUNT_HOLDER", key: "accountHolder", width: 24 },
    { header: "AMOUNT", key: "amount", width: 14 },
    { header: "NARRATION", key: "narration", width: 30 },
  ];

  payrolls.forEach((p, idx) => {
    const emp = p.employee;
    const row = sheet.addRow({
      slNo: idx + 1,
      accountNo: String(emp.bankAccountNumber ?? ""),
      accountHolder: emp.accountHolderName ?? emp.fullName ?? "",
      amount: parseFloat(p.netSalary).toFixed(2),
      narration: `SALARY ${String(cycle.month).padStart(2, "0")}/${cycle.year}`,
    });
    row.getCell("accountNo").numFmt = "@";
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/* -------------------------------------------------------------------------- */
/*                            BANK FILE SERVICE                               */
/* -------------------------------------------------------------------------- */

export class BankFileService extends BaseService {
  private repository = new PayrollRepository();

  async generateBankFile(
    cycleId: string,
    generatedBy: string,
    bankName?: string,
    format: BankFormat = "GENERIC",
  ) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) throw new ErrorHandler("Payroll cycle not found", 404);
    if (cycle.status !== PayrollStatus.APPROVED && cycle.status !== PayrollStatus.PAID)
      throw new ErrorHandler("Bank file can only be generated for APPROVED or PAID cycles", 400);

    const payrolls = await this.repository.findPayrollsForReport(cycleId);
    if (!payrolls.length)
      throw new ErrorHandler("No payroll records found for this cycle", 400);

    // Build file content based on format
    let fileContent: Buffer;

    switch (format) {
      case "BOC":
        fileContent = await buildBocXlsx(payrolls, cycle);
        break;
      case "SAMPATH":
        fileContent = await buildSampathXlsx(payrolls, cycle);
        break;
      case "HNB":
        fileContent = await buildHnbXlsx(payrolls, cycle);
        break;
      case "PEOPLES":
        fileContent = await buildPeoplesXlsx(payrolls, cycle);
        break;
      default:
        fileContent = await buildGenericXlsx(payrolls, cycle);
    }
    const fileExt = "xlsx";

    const fileVersion = await this.repository.getNextBankFileVersion(cycleId);
    const fileName = `bank_file_${cycle.year}_${String(cycle.month).padStart(2, "0")}_${format}_v${fileVersion}.${fileExt}`;

    const bankFile = await this.repository.createBankFile({
      cycleId,
      fileName,
      fileVersion,
      bankName: bankName ?? format,
      generatedBy,
    });

    return { bankFile, fileContent, fileName, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
  }

  async getBankFilesByCycle(cycleId: string) {
    const cycle = await this.repository.findCycleById(cycleId);
    if (!cycle) {
      throw new ErrorHandler("Payroll cycle not found", 404);
    }

    const bankFiles = await this.repository.findBankFilesByCycle(cycleId);

    const userIds = [
      ...new Set(
        bankFiles
          .map((f) => f.generatedBy)
          .filter((id): id is string => !!id)
      ),
    ];

    const users = await prisma.user.findMany({
      where: {
        id: { in: userIds },
      },
      select: {
        id: true,
        name: true,
      },
    });

    const userMap: Record<string, string> = {};
    users.forEach((u) => {
      if (u.name) {
        userMap[u.id] = u.name;
      }
    });

    const updatedBankFiles = bankFiles.map((f) => ({
      ...f,
      generatedBy: f.generatedBy
        ? userMap[f.generatedBy] ?? null
        : null,
    }));

    return updatedBankFiles;
  }
}
