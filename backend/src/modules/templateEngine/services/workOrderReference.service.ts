import path from "path";
import {
  GenerateWorkOrderReferenceDto,
  WorkOrderReferenceExcelData,
  WorkOrderReferenceItemDto,
} from "../dtos/work-order-reference.dto";
import { WorkOrderReferenceExcelGenerator } from "../pdf-templates/workOrderReferenceExcelGenerator";
// import { WorkOrderReferenceExcelGenerator } from "../../../templates/workOrderReferenceExcelGenerator";

export class WorkOrderReferenceService {
  constructor(
    private excelGenerator = new WorkOrderReferenceExcelGenerator(),
  ) {}

  validateWorkOrderReferenceData(dto: GenerateWorkOrderReferenceDto): string[] {
    const errors: string[] = [];

    if (!dto.refNumber?.trim()) errors.push("refNumber is required");
    if (!dto.contactPerson?.trim()) errors.push("contactPerson is required");
    if (!dto.clientCode?.trim()) errors.push("clientCode is required");
    if (!dto.email?.trim()) errors.push("email is required");
    if (!dto.clientDivision?.trim()) errors.push("clientDivision is required");
    if (!dto.currency?.trim()) errors.push("currency is required");
    if (!dto.description?.trim()) errors.push("description is required");
    if (!dto.customerName?.trim()) errors.push("customerName is required");
    if (!dto.customerLocation?.trim())
      errors.push("customerLocation is required");

    if (!dto.items?.length) errors.push("At least one item is required");

    dto.items?.forEach((i: WorkOrderReferenceItemDto, idx: number) => {
      if (!i.requestNumber?.trim())
        errors.push(`Item ${idx + 1}: requestNumber required`);
      if (!i.name?.trim()) errors.push(`Item ${idx + 1}: name required`);
      if (!i.passportNumber?.trim())
        errors.push(`Item ${idx + 1}: passportNumber required`);
      if (!i.glCode?.trim()) errors.push(`Item ${idx + 1}: glCode required`);
      if (i.amount == null) errors.push(`Item ${idx + 1}: amount required`);
    });

    return errors;
  }

  prepareExcelData(
    visaApplicationId: string,
    dto: GenerateWorkOrderReferenceDto,
  ): WorkOrderReferenceExcelData {
    return {
      visaApplicationId,
      ...dto,
      date: new Date().toISOString(),
      fileName: `work-order-reference-${visaApplicationId}-${Date.now()}.xlsx`,
    };
  }

  async generateWorkOrderReference(
    applicationId: string,
    dto: GenerateWorkOrderReferenceDto,
    userId?: string,
    userName?: string,
  ) {
    const errors = this.validateWorkOrderReferenceData(dto);
    if (errors.length) throw new Error(errors.join(", "));

    if (!dto.generatedBy && userId) dto.generatedBy = userId;
    if (!dto.generatedByName && userName) dto.generatedByName = userName;

    const excelData = this.prepareExcelData(applicationId, dto);

    const logoPath = path.join(process.cwd(), "public", "PortCityBpo.png");

    console.log(logoPath);

    const buffer = await this.excelGenerator.generateExcelBuffer(
      excelData,
      logoPath,
    );

    return {
      buffer,
      fileName: excelData.fileName,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }
}

export const workOrderReferenceService = new WorkOrderReferenceService();
