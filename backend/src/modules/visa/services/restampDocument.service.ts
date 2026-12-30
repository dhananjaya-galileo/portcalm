import {
  PDFDocument,
  PDFEmbeddedPage,
  PDFFont,
  PDFImage,
  PDFPage,
  StandardFonts,
  rgb,
} from "pdf-lib";
import { RestampDocumentRepository } from "../repository/restampDocument.repository";
import { S3Service } from "../../../services/s3.service";
import { DOCUMENT_TYPES } from "../../../config/documentTypes.config";
import { Logger } from "../../../utils/logger";
import {
  getPassportChangedAt,
  getRestampCycleStart,
} from "../utils/rvApplicationCycle";

const logger = Logger.getInstance();

/**
 * Passport attachment page layout (A4, points from the top): one title and
 * one bio page per half, images centred in 480 x 330 boxes.
 */
const PASSPORT_PAGE = {
  size: [595.28, 841.89] as [number, number],
  fontSize: 12,
  slots: [
    { titleTop: 50, imageTop: 76 },
    { titleTop: 440, imageTop: 466 },
  ],
  imageBox: { width: 480, height: 330 },
};

type PassportDoc = {
  documentType: string;
  fileKey: string;
  visaImmigrationId: string | null;
  uploadedAt: Date;
};

export type RestampPassportFiles = {
  employeeId: string;
  fullName: string;
  newPassportKey: string | null;
  oldPassportKey: string | null;
};

/**
 * New and old passport bio page files for one employee.
 * New = latest re-stamp upload on the employee's own visa record.
 * Old = the re-stamp upload before it, else the onboarding passport upload
 * (the employee's own one; a spouse's passport is also typed PASSPORT, so
 * the employee's own file is the one named "PASSPORT_<timestamp>").
 * `docs` must be ordered newest first.
 */
export function resolveRestampPassports(
  docs: PassportDoc[],
  selfVisaImmigrationId: string | null,
): { newPassportKey: string | null; oldPassportKey: string | null } {
  const restamps = docs.filter(
    (d) =>
      d.documentType === DOCUMENT_TYPES.RE_STAMPING &&
      (!selfVisaImmigrationId || d.visaImmigrationId === selfVisaImmigrationId),
  );
  const onboardingPassports = docs.filter(
    (d) => d.documentType === DOCUMENT_TYPES.PASSPORT && !d.visaImmigrationId,
  );
  const ownPassport =
    onboardingPassports.find((d) =>
      (d.fileKey.split("/").pop() ?? "").startsWith(`${DOCUMENT_TYPES.PASSPORT}_`),
    ) ?? onboardingPassports[onboardingPassports.length - 1];

  return {
    newPassportKey: restamps[0]?.fileKey ?? null,
    oldPassportKey: restamps[1]?.fileKey ?? ownPassport?.fileKey ?? null,
  };
}

/** A file to put in a re-stamp submission download, labelled as in the ticket. */
export type SubmissionFile = { label: string; key: string };

export const SUBMISSION_LABELS = {
  NEW_PP: "New PP",
  OLD_PP: "Old PP",
  EMPLOYMENT_CONTRACT: "Employment Contract",
  PREVIOUS_RV_STAMP: "Previous RV Stamp",
  DIE_REQUEST_LETTER: "DIE Request Letter",
  RV_APPLICATION: "RV Application",
} as const;

/**
 * Re-stamp submission files for one employee (whatever exists so far):
 * new and old passport bio pages, employment contract, the RV stamp from
 * before the passport change, and the DIE request letter / RV application
 * generated after it. `docs` must be ordered newest first.
 */
export function resolveSubmissionFiles(
  docs: PassportDoc[],
  selfVisaImmigrationId: string | null,
  passportChangedAt: Date | null,
): SubmissionFile[] {
  const own = docs.filter((d) => !d.visaImmigrationId);
  const latest = (type: string, when?: "before" | "after") =>
    own.find(
      (d) =>
        d.documentType === type &&
        (!when ||
          !passportChangedAt ||
          (when === "before"
            ? d.uploadedAt.getTime() < passportChangedAt.getTime()
            : d.uploadedAt.getTime() >= passportChangedAt.getTime())),
    );

  const { newPassportKey, oldPassportKey } = resolveRestampPassports(
    docs,
    selfVisaImmigrationId,
  );
  const picks: [string, string | null | undefined][] = [
    [SUBMISSION_LABELS.NEW_PP, newPassportKey],
    [SUBMISSION_LABELS.OLD_PP, oldPassportKey],
    [SUBMISSION_LABELS.EMPLOYMENT_CONTRACT, latest(DOCUMENT_TYPES.GENERAL_EMPLOYMENT_CONTRACT)?.fileKey],
    [
      SUBMISSION_LABELS.PREVIOUS_RV_STAMP,
      (latest(DOCUMENT_TYPES.RV_STAMP, "before") ?? latest(DOCUMENT_TYPES.RV_STAMP))?.fileKey,
    ],
    [SUBMISSION_LABELS.DIE_REQUEST_LETTER, passportChangedAt ? latest(DOCUMENT_TYPES.REQUEST_DIE_RV, "after")?.fileKey : null],
    [SUBMISSION_LABELS.RV_APPLICATION, passportChangedAt ? latest(DOCUMENT_TYPES.RESIDENT_VISA_APPLICATION, "after")?.fileKey : null],
  ];
  return picks
    .filter((p): p is [string, string] => Boolean(p[1]))
    .map(([label, key]) => ({ label, key }));
}

export function resolveSponsorFiles(
  docs: PassportDoc[],
  selfVisaImmigrationId: string | null,
): SubmissionFile[] {
  // A rejoin can drop the dependant link from a document, but its key keeps the dependant path.
  const own = docs.filter((d) => !d.visaImmigrationId && !d.fileKey.includes("visa-immigration/"));
  const latest = (from: PassportDoc[], type: string) => from.find((d) => d.documentType === type)?.fileKey;
  const { newPassportKey, oldPassportKey } = resolveRestampPassports(docs, selfVisaImmigrationId);

  const picks: [string, string | null | undefined][] = [
    ["PP", newPassportKey ?? oldPassportKey],
    ["PC", latest(own, DOCUMENT_TYPES.POLICE_CLEARANCE)],
    ["Contract", latest(own, DOCUMENT_TYPES.VISA_PROCESS_CONTRACT)],
    ["RV Stamp", latest(own, DOCUMENT_TYPES.RV_STAMP)],
    // Stored against the spouse or the employee, depending on where it was uploaded.
    ["Marriage Certificate", latest(docs, DOCUMENT_TYPES.MARRIAGE_CERTIFICATE)],
  ];
  return picks
    .filter((p): p is [string, string] => Boolean(p[1]))
    .map(([label, key]) => ({ label, key }));
}

export class RestampDocumentService {
  private repository = new RestampDocumentRepository();
  private s3Service = new S3Service();

  /**
   * Re-stamp submission files per employee. With `onlyPendingRestamp`, only
   * employees who hold an RV and changed passport after it was issued (used
   * by the DIE and RV batch downloads, which have no re-stamp purpose).
   */
  async getEmployeeSubmissionFiles(
    employeeIds: string[],
    options: { onlyPendingRestamp?: boolean } = {},
  ): Promise<Map<string, { fullName: string; files: SubmissionFile[] }>> {
    const employees = await this.repository.findEmployeesWithSubmissionDocuments([
      ...new Set(employeeIds),
    ]);
    const result = new Map<string, { fullName: string; files: SubmissionFile[] }>();
    for (const e of employees) {
      const self = e.visaImmigration[0] ?? null;
      if (options.onlyPendingRestamp && !getRestampCycleStart(self)) continue;
      const files = resolveSubmissionFiles(e.documents, self?.id ?? null, getPassportChangedAt(self));
      if (files.length) result.set(e.id, { fullName: e.fullName, files });
    }
    return result;
  }

  /** Employee's own files for a DEPENDANT LE / PCEC batch download. */
  async getSponsorFiles(employeeId: string): Promise<SubmissionFile[]> {
    const [employee] = await this.repository.findEmployeesWithSubmissionDocuments([employeeId]);
    return employee ? resolveSponsorFiles(employee.documents, employee.visaImmigration[0]?.id ?? null) : [];
  }

  /**
   * Zip entries (`<Name>/<Name> <label>`) with the re-stamp submission files
   * of the given employees who have a pending re-stamp.
   */
  async getPendingRestampZipEntries(
    employeeIds: string[],
  ): Promise<Array<{ path: string; key: string }>> {
    const byEmployee = await this.getEmployeeSubmissionFiles(employeeIds, {
      onlyPendingRestamp: true,
    });
    const safe = (name: string) => name.replace(/[/\\?%*:|"<>]/g, "_").trim();
    return [...byEmployee.values()].flatMap(({ fullName, files }) => {
      const folder = safe(fullName);
      return files.map((f) => ({ path: `${folder}/${folder} ${f.label}`, key: f.key }));
    });
  }

  /** New/old passport bio pages per candidate (LE re-stamp batches). */
  async getCandidatePassportFiles(candidateIds: string[]): Promise<Map<string, SubmissionFile[]>> {
    const candidates = await this.repository.findCandidatesWithPassportDocuments([
      ...new Set(candidateIds),
    ]);
    const result = new Map<string, SubmissionFile[]>();
    for (const c of candidates) {
      const { newPassportKey, oldPassportKey } = resolveRestampPassports(
        c.documents,
        c.visaImmigration[0]?.id ?? null,
      );
      const files: SubmissionFile[] = [];
      if (newPassportKey) files.push({ label: SUBMISSION_LABELS.NEW_PP, key: newPassportKey });
      if (oldPassportKey) files.push({ label: SUBMISSION_LABELS.OLD_PP, key: oldPassportKey });
      result.set(c.id, files);
    }
    return result;
  }

  /** New/old passport bio page files per employee, in the given order. */
  async getPassportFiles(employeeIds: string[]): Promise<RestampPassportFiles[]> {
    const employees = await this.repository.findEmployeesWithPassportDocuments([
      ...new Set(employeeIds),
    ]);
    const byId = new Map(employees.map((e) => [e.id, e]));
    return employeeIds
      .map((id) => byId.get(id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .map((e) => ({
        employeeId: e.id,
        fullName: e.fullName,
        ...resolveRestampPassports(e.documents, e.visaImmigration[0]?.id ?? null),
      }));
  }

  /**
   * Appends, per employee, a page with the new and old passport bio pages
   * (as in the PCEC passport-renewal request letter sample). Files that are
   * missing or not a PDF/PNG/JPEG are left out; the letter is never blocked.
   */
  async appendPassportPages(
    letterPdf: Buffer,
    employeeIds: string[],
  ): Promise<Buffer> {
    const files = await this.getPassportFiles(employeeIds);
    const doc = await PDFDocument.load(letterPdf);
    const font = await this.embedTitleFont(doc);
    let added = 0;

    for (const person of files) {
      const halves = [
        { label: `${person.fullName} New Passport`, key: person.newPassportKey },
        { label: `${person.fullName} Old Passport`, key: person.oldPassportKey },
      ];
      const embedded = await Promise.all(
        halves.map(async (h) => ({ label: h.label, image: await this.embedFile(doc, h.key) })),
      );
      if (!embedded.some((h) => h.image)) continue;

      const page = doc.addPage(PASSPORT_PAGE.size);
      const { width, height } = page.getSize();
      const { imageBox, fontSize } = PASSPORT_PAGE;
      embedded.forEach((h, i) => {
        if (!h.image) return;
        const slot = PASSPORT_PAGE.slots[i];
        // pdf-lib y is from the bottom; the text box top is at titleTop
        this.drawCentredText(page, h.label, height - slot.titleTop - fontSize * 0.75, font);
        this.drawFitted(
          page,
          h.image,
          (width - imageBox.width) / 2,
          height - slot.imageTop - imageBox.height,
          imageBox.width,
          imageBox.height,
        );
      });
      added++;
    }

    if (added === 0) return letterPdf;
    return Buffer.from(await doc.save());
  }

  private async embedFile(
    doc: PDFDocument,
    key: string | null,
  ): Promise<PDFEmbeddedPage | PDFImage | null> {
    if (!key) return null;
    try {
      const { buffer } = await this.s3Service.getFileByKey(key);
      const sig = buffer.subarray(0, 4).toString("hex");
      if (sig === "25504446") {
        const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
        const [first] = await doc.embedPdf(src, [0]);
        return first;
      }
      if (sig === "89504e47") return await doc.embedPng(buffer);
      if (sig.startsWith("ffd8")) return await doc.embedJpg(buffer);
      logger.warn(`Re-stamp passport file is not a PDF/PNG/JPEG, skipped: ${key}`);
    } catch (err) {
      logger.warn(`Re-stamp passport file could not be added: ${key}`, err);
    }
    return null;
  }

  private async embedTitleFont(doc: PDFDocument): Promise<PDFFont> {
    return doc.embedFont(StandardFonts.Helvetica);
  }

  private drawCentredText(page: PDFPage, text: string, y: number, font: PDFFont) {
    const size = PASSPORT_PAGE.fontSize;
    const w = font.widthOfTextAtSize(text, size);
    page.drawText(text, {
      x: (page.getWidth() - w) / 2,
      y,
      size,
      font,
      color: rgb(0, 0, 0),
    });
  }

  private drawFitted(
    page: PDFPage,
    item: PDFEmbeddedPage | PDFImage,
    x: number,
    y: number,
    boxW: number,
    boxH: number,
  ) {
    const scale = Math.min(boxW / item.width, boxH / item.height);
    const w = item.width * scale;
    const h = item.height * scale;
    // Centred horizontally, aligned to the top of the box (as in the sample).
    const opts = { x: x + (boxW - w) / 2, y: y + boxH - h, width: w, height: h };
    if (item instanceof PDFEmbeddedPage) page.drawPage(item, opts);
    else page.drawImage(item, opts);
  }
}
