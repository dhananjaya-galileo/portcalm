import { readFile, unlink } from "fs/promises";
import path from "path";
import { BaseService } from "../../core/BaseService";
import ErrorHandler from "../../middlewares/errorHandler.middleware";
import { ForexRateRepository, FxRateType } from "./forexRate.repository";
import { prisma } from "../../lib/prisma";
import { S3Service } from "../../services/s3.service";
import { DOCUMENT_TYPES } from "../../config/documentTypes.config";

export class ForexRateService extends BaseService {
  private repository = new ForexRateRepository();
  private s3Service = new S3Service();

  async createFxRate(data: {
    date: string;
    rate: number;
    type?: FxRateType;
    fromCurrency?: string;
    toCurrency?: string;
    uploadedBy: string;
    file?: Express.Multer.File;
  }) {
    const rateDate = new Date(data.date);
    rateDate.setHours(0, 0, 0, 0);
    const type: FxRateType = data.type ?? "GENERAL";

    const existing = await this.repository.findByDate(rateDate, type);
    if (existing) {
      throw new ErrorHandler(
        `FX rate (${type}) already exists for date ${data.date}`,
        409,
      );
    }

    const fxRate = await this.repository.create({
      date: rateDate,
      rate: data.rate,
      type,
      fromCurrency: data.fromCurrency ?? "USD",
      toCurrency: data.toCurrency ?? "LKR",
      uploadedBy: data.uploadedBy,
      locked: true,
    } as any);

    // Push the locally-uploaded FX email image to fx/{fxRateId}/FX-EMAIL.{ext}
    let createdFxRate = fxRate;
    if (data.file) {
      const ext = path.extname(data.file.originalname).replace(".", "") || "jpg";
      const finalKey = this.s3Service.generateEntityKey(
        "fx",
        fxRate.id,
        DOCUMENT_TYPES.FX_EMAIL,
        undefined,
        ext,
      );
      const body = await readFile(data.file.path);
      await this.s3Service.uploadFile({
        key: finalKey,
        body,
        contentType: data.file.mimetype,
      });
      await unlink(data.file.path).catch(() => undefined);
      createdFxRate = await this.repository.update(fxRate.id, { fileKey: finalKey });
    }

    // Backfill petty cash records that have no fxRateId yet (scoped by work order type)
    if (type === "HCU") {
      await prisma.pettyCash.updateMany({
        where: { fxRateId: null, workOrderType: "HCU" },
        data: { fxRateId: createdFxRate.id },
      });
    } else {
      await prisma.pettyCash.updateMany({
        where: { fxRateId: null, workOrderType: { not: "HCU" } },
        data: { fxRateId: createdFxRate.id },
      });
    }

    return createdFxRate;
  }

  async getFxRateById(id: string) {
    const rate = await this.repository.findById(id);
    return this.ensureExists(rate, "FX rate not found");
  }

  async getFxRateByDate(date: string) {
    const rateDate = new Date(date);
    rateDate.setHours(0, 0, 0, 0);

    const rate = await this.repository.findByDate(rateDate);
    return this.ensureExists(rate, `FX rate not found for date ${date}`);
  }

  async getLatestFxRate(type: FxRateType = "GENERAL") {
    const rate = await this.repository.findLatest(type);
    return this.ensureExists(rate, "No FX rates available");
  }

  async findLatest(type: FxRateType = "GENERAL") {
    return this.repository.findLatest(type);
  }

  async listFxRates(page: number, limit: number, filters?: {
    fromDate?: string;
    toDate?: string;
    fromCurrency?: string;
    toCurrency?: string;
    type?: FxRateType;
  }) {
    const skip = (page - 1) * limit;

    const where: any = {};

    if (filters?.fromDate || filters?.toDate) {
      where.date = {};
      if (filters.fromDate) {
        where.date.gte = new Date(filters.fromDate);
      }
      if (filters.toDate) {
        where.date.lte = new Date(filters.toDate);
      }
    }

    if (filters?.fromCurrency) {
      where.fromCurrency = filters.fromCurrency;
    }

    if (filters?.toCurrency) {
      where.toCurrency = filters.toCurrency;
    }

    if (filters?.type) {
      where.type = filters.type;
    }

    const [items, totalCount] = await Promise.all([
      this.repository.findAll({
        skip,
        take: limit,
        where,
        orderBy: { date: "desc" },
      }),
      this.repository.count(where),
    ]);

    return {
      items,
      totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async updateFxRate(
    id: string,
    data: { rate?: number; locked?: boolean },
    _updatedBy: string,
  ) {
    const existing = await this.repository.findById(id);
    this.ensureExists(existing, "FX rate not found");

    if (existing!.locked && data.rate !== undefined) {
      throw new ErrorHandler("Cannot update a locked FX rate", 400);
    }

    return this.repository.update(id, {
      ...(data.rate !== undefined && { rate: data.rate }),
      ...(data.locked !== undefined && { locked: data.locked }),
    });
  }

  async deleteFxRate(id: string) {
    const existing = await this.repository.findById(id);
    this.ensureExists(existing, "FX rate not found");

    if (existing!.locked) {
      throw new ErrorHandler("Cannot delete a locked FX rate", 400);
    }

    return this.repository.delete(id);
  }

  async getDateRangeRates(startDate: string, endDate: string) {
    return this.repository.findByDateRange(
      new Date(startDate),
      new Date(endDate),
    );
  }
}
