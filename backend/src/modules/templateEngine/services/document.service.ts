import * as path from "path";
import * as os from "os";
import { randomUUID } from "crypto";
import archiver from "archiver";
import PizZip from "pizzip";
import Docxtemplater from "docxtemplater";
import { readFileSync, writeFileSync, existsSync, unlinkSync, mkdirSync, rmSync, readdirSync, copyFileSync } from "fs";
import { spawn } from "child_process";
import { inflateSync } from "zlib";
import { PassThrough, Readable } from "stream";
// @ts-ignore
import * as ImageModuleImport from "docxtemplater-image-module-free";
import { PDFDocument, PDFName, rgb, StandardFonts } from "pdf-lib";
import * as fontkit from '@pdf-lib/fontkit';
import * as fs from 'fs';
import { FIELD_REGISTRY } from "../../../constants/rvFieldRegistry.data";
import pLimit from "p-limit";
import kill from "tree-kill";
import { applyTemplateCasing } from "../../../utils/templateCasing.util";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";

const ImageModule = ImageModuleImport.default || ImageModuleImport;

// Limits concurrent LibreOffice spawns globally across all requests
const libreOfficeLimiter = pLimit(
  Math.max(1, Number(process.env.LIBREOFFICE_CONCURRENCY || "1")),
);

type TextBoxEntry = {
  text: string;
  startX: number;
  y: number;
  fontSize?: number;
  boxWidth?: number;
  boxHeight?: number;
  boxCount?: number;
};

type PageData = {
  pageIndex: number;
  entries: TextBoxEntry[];
};

type MultiPageOptions = {
  inputPath: string;
  outputPath: string;
  pages: PageData[];
  fontPath?: string;
};

type RenderOptions = {
  inputPath: string;
  outputPath: string;
  fields: FieldInput[];
  fontPath?: string;
};

type BuildZipOptions = {
  convertDocxToPdf?: boolean;
  /** buildZipStream only: extra files at `<downloadName>/<path><ext>` (path without extension). */
  namedFiles?: Array<{ path: string; key: string }>;
};


type FieldInput = {
  id: string;
  text: string;
};




export class DocumentService {

  /* =========================================================
     ZIP DOWNLOAD — temp folder + system zip
  ========================================================= */

  private streamToBuffer(stream: Readable): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      stream.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      stream.on("end", () => resolve(Buffer.concat(chunks)));
      stream.on("error", reject);
    });
  }

  private isPdfBuffer(buffer: Buffer): boolean {
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x25 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x44 &&
      buffer[3] === 0x46
    );
  }

  private buildZipFromStreams(
    entries: Array<{ name: string; source: Readable }>,
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const output = new PassThrough();
      const chunks: Buffer[] = [];
      const archive = archiver("zip", { zlib: { level: 0 } });

      output.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      output.on("end", () => resolve(Buffer.concat(chunks)));
      output.on("error", reject);

      archive.on("error", reject);
      archive.pipe(output);

      for (const entry of entries) {
        archive.append(entry.source, { name: entry.name });
      }

      archive.finalize().catch(reject);
    });
  }

  async buildZipBuffer(
    keys: string[],
    fileFetcher: (key: string) => Promise<{ stream: Readable; contentType?: string }>,
    downloadName: string,
    options: BuildZipOptions = {},
  ): Promise<Buffer> {
    if (!keys.length) throw new ErrorHandler("No files to download", 400);

    const { convertDocxToPdf = true } = options;

    // Fast path for downloads: avoid disk writes + heavy in-memory DEFLATE work.
    if (!convertDocxToPdf) {
      const entries: Array<{ name: string; source: Readable }> = [];
      for (const key of keys) {
        const { stream, contentType } = await fileFetcher(key);
        const ext = path.extname(key);
        const baseName = path.basename(key, ext);
        const uniqueSuffix = randomUUID();
        const isDocx =
          (contentType || "").includes(
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          ) || key.toLowerCase().endsWith(".docx");
        const safeExt = isDocx ? ".docx" : (ext || ".pdf");
        entries.push({
          name: `${downloadName}/${baseName}_${uniqueSuffix}${safeExt}`,
          source: stream,
        });
      }
      return this.buildZipFromStreams(entries);
    }

    // 1. Create a temp working directory
    const tmpBase = path.join(__dirname, `zip_${randomUUID()}`);
    const folderPath = path.join(tmpBase, downloadName);
    mkdirSync(folderPath, { recursive: true });

    try {
      // 2. Fetch every file from S3 and write into the temp folder
      for (const key of keys) {
        console.log(`Fetching file for key: ${key}`);
        const { stream, contentType } = await fileFetcher(key);
        const buffer = await this.streamToBuffer(stream);
        const ext = path.extname(key);
        const baseName = path.basename(key, ext);
        const uniqueSuffix = randomUUID();
        let pdfBuffer = buffer;

        const looksLikeDocx =
          (contentType || "").includes(
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          ) || key.toLowerCase().endsWith(".docx");

        if (convertDocxToPdf && !this.isPdfBuffer(buffer) && looksLikeDocx) {
          const tempDocxPath = path.join(folderPath, `${baseName}_${uniqueSuffix}.docx`);
          writeFileSync(tempDocxPath, buffer);
          try {
            pdfBuffer = await DocumentService.convertDocxPathToPdf(tempDocxPath);
          } finally {
            if (existsSync(tempDocxPath)) {
              unlinkSync(tempDocxPath);
            }
          }
        }

        if (!convertDocxToPdf && !this.isPdfBuffer(buffer)) {
          const safeExt = ext || ".docx";
          const filename = `${baseName}_${uniqueSuffix}${safeExt}`;
          writeFileSync(path.join(folderPath, filename), buffer);
          continue;
        }

        const filename = `${baseName}_${uniqueSuffix}.pdf`;
        writeFileSync(path.join(folderPath, filename), pdfBuffer);
      }

      // 3. Build the zip in memory using PizZip
      const writtenFiles = readdirSync(folderPath);
      const zip = new PizZip();
      const folder = zip.folder(downloadName)!;

      for (const file of writtenFiles) {
        folder.file(file, readFileSync(path.join(folderPath, file)));
      }

      return zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
    } finally {
      // Always clean up temp folder
      if (existsSync(tmpBase)) {
        rmSync(tmpBase, { recursive: true, force: true });
      }
    }
  }

  buildZipStream(
    keys: string[],
    fileFetcher: (key: string) => Promise<{ stream: Readable; contentType?: string }>,
    downloadName: string,
    options: BuildZipOptions = {},
  ): Readable {
    if (!keys.length) {
      throw new ErrorHandler("No files to download", 400);
    }

    const { convertDocxToPdf = true, namedFiles = [] } = options;
    if (convertDocxToPdf) {
      throw new Error("Streaming zip supports convertDocxToPdf=false only");
    }

    const output = new PassThrough();
    const archive = archiver("zip", { zlib: { level: 0 } });

    archive.on("error", (err) => output.destroy(err));
    archive.pipe(output);

    (async () => {
      try {
        for (const key of keys) {
          const { stream, contentType } = await fileFetcher(key);
          const ext = path.extname(key);
          const baseName = path.basename(key, ext);
          const uniqueSuffix = randomUUID();
          const isDocx =
            (contentType || "").includes(
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ) || key.toLowerCase().endsWith(".docx");
          const safeExt = isDocx ? ".docx" : (ext || ".pdf");
          archive.append(stream, {
            name: `${downloadName}/${baseName}_${uniqueSuffix}${safeExt}`,
          });
        }
        for (const { path: filePath, key } of namedFiles) {
          const { stream, contentType } = await fileFetcher(key);
          const isDocx =
            (contentType || "").includes("wordprocessingml") ||
            key.toLowerCase().endsWith(".docx");
          const ext = isDocx ? ".docx" : path.extname(key) || ".pdf";
          archive.append(stream, { name: `${downloadName}/${filePath}${ext}` });
        }
        await archive.finalize();
      } catch (err) {
        output.destroy(err as Error);
      }
    })();

    return output;
  }

  /* =========================================================
     DOCX → PDF
  ========================================================= */

  /** Public: convert a DOCX file at the given path to PDF (e.g. for streaming to client). */
  /**
   * Preview only: blank any template tag still left in a draft that has not been filled yet
   * (<%%employee_sign%>, <%acknowledgment_date%>, <%sign_name%>). Rewrites the temporary file at
   * `docxPath`; the stored file is never changed. A file that is not a tagged template is left as it is.
   */
  static blankUnfilledTagsInFile(docxPath: string): void {
    try {
      writeFileSync(docxPath, DocumentService.generateDocxBuffer(docxPath, {}));
    } catch {
      /* not a tagged template: convert it as it is */
    }
  }

  static async convertDocxPathToPdf(docxPath: string): Promise<Buffer> {
    return this.convertDocxToPdf(docxPath);
  }

  private static convertDocxToPdf(docxPath: string): Promise<Buffer> {
    return libreOfficeLimiter(() =>
      new Promise((resolve, reject) => {
        const outputDir = path.dirname(docxPath);

        const libreOffice =
          process.platform === "win32"
            ? "C:\\Program Files\\LibreOffice\\program\\soffice.exe"
            : "soffice";

        const profileDir = path.join(os.tmpdir(), `lo_profile_${randomUUID()}`);
        const profileUrl =
          "file:///" + profileDir.replace(/\\/g, "/").replace(/^\/+/, "");

        // 🔹 Lower CPU priority (Linux/Mac only)
        const command =
          process.platform === "win32" ? libreOffice : "nice";

        const args =
          process.platform === "win32"
            ? [
              "--headless",
              "--norestore",
              `-env:UserInstallation=${profileUrl}`,
              "--convert-to",
              "pdf",
              docxPath,
              "--outdir",
              outputDir,
            ]
            : [
              "-n",
              "10", // lower priority
              libreOffice,
              "--headless",
              "--norestore",
              `-env:UserInstallation=${profileUrl}`,
              "--convert-to",
              "pdf",
              docxPath,
              "--outdir",
              outputDir,
            ];

        const proc = spawn(command, args);

        let stderr = "";
        let finished = false;

        proc.stderr?.on("data", (chunk: Buffer) => {
          stderr += chunk.toString();
        });

        proc.on("error", (err) => {
          cleanup();
          reject(err);
        });

        // 🔥 HARD TIMEOUT (kill if stuck)
        const timeout = setTimeout(() => {
          if (!finished) {
            kill(proc.pid!, "SIGKILL");
          }
        }, 40000); // 40s (tune this)

        proc.on("close", (code) => {
          finished = true;
          clearTimeout(timeout);

          try {
            if (code !== 0) {
              const hint =
                stderr.includes("bootstrap.ini") || stderr.includes("corrupt")
                  ? " LibreOffice configuration may be corrupt."
                  : "";

              throw new Error(
                `LibreOffice failed${hint} ${stderr ? `Details: ${stderr.slice(0, 200)}` : ""
                }`
              );
            }

            const pdfPath = docxPath.replace(".docx", ".pdf");

            if (!existsSync(pdfPath)) {
              throw new ErrorHandler("PDF not generated", 400);
            }

            const pdf = readFileSync(pdfPath);
            unlinkSync(pdfPath);

            resolve(pdf);
          } catch (err) {
            reject(err);
          } finally {
            cleanup();
          }
        });

        // 🔹 CLEANUP FUNCTION (important)
        function cleanup() {
          try {
            if (existsSync(profileDir)) {
              rmSync(profileDir, { recursive: true, force: true });
            }
          } catch (_e) {
            // ignore cleanup errors
          }
        }
      })
    );
  }

  /* =========================================================
     PDF COMPRESSION (Ghostscript)
     Settings: /screen (72dpi) | /ebook (150dpi) | /printer (300dpi) | /prepress (max)
  ========================================================= */

  static async compressPdfBuffer(
    input: Buffer,
    quality: "/screen" | "/ebook" | "/printer" | "/prepress" = "/ebook",
  ): Promise<Buffer> {
    const id = randomUUID();
    const inPath = path.join(os.tmpdir(), `gs_in_${id}.pdf`);
    const outPath = path.join(os.tmpdir(), `gs_out_${id}.pdf`);

    writeFileSync(inPath, input);

    try {
      await libreOfficeLimiter(() => new Promise<void>((resolve, reject) => {
        // On Windows, Ghostscript is often installed but not added to PATH.
        // Check common install locations, or allow override via env var.
        let gs: string;
        if (process.platform === "win32") {
          gs = process.env.GHOSTSCRIPT_PATH
            || "C:\\Program Files\\gs\\gs10.07.0\\bin\\gswin64c.exe"
            || "gswin64c";
        } else {
          gs = "gs";
        }

        const proc = spawn(gs, [
          "-sDEVICE=pdfwrite",
          "-dCompatibilityLevel=1.4",
          `-dPDFSETTINGS=${quality}`,
          "-dNOPAUSE",
          "-dQUIET",
          "-dBATCH",
          `-sOutputFile=${outPath}`,
          inPath,
        ]);

        let stderr = "";
        proc.stderr?.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
        proc.on("error", (err) => reject(new Error(`Ghostscript not found: ${err.message}`)));
        proc.on("close", (code) => {
          if (code !== 0)
            return reject(new Error(`Ghostscript failed (code ${code}): ${stderr.slice(0, 300)}`));
          resolve();
        });
      }));

      if (!existsSync(outPath)) throw new ErrorHandler("Ghostscript produced no output file", 400);

      const compressed = readFileSync(outPath);
      // Only use compressed version if it's actually smaller
      return compressed.length < input.length ? compressed : input;
    } finally {
      if (existsSync(inPath)) unlinkSync(inPath);
      if (existsSync(outPath)) unlinkSync(outPath);
    }
  }

  /* =========================================================
     PDF MERGE
  ========================================================= */

  // Content-stream operators that actually paint something visible (text,
  // images/forms, path fills/strokes, shadings, inline images). Graphics-state
  // bookkeeping like "q", "Q", "cm" (Ghostscript wraps every page — even
  // blank ones — in a "q <scale> cm ... Q" unit transform) never appears here.
  private static readonly PAINT_OPERATOR_RE =
    /(?<![A-Za-z0-9/])(Tj|TJ|Do|sh|BI|f\*?|F|S|s|B\*?|b\*?)(?![A-Za-z0-9])|['"]/;

  /**
   * Returns true if the page has no content stream, or its content stream
   * contains no operator that actually paints visible content.
   */
  private static isPageBlank(pdf: PDFDocument, pageIndex: number): boolean {
    const page = pdf.getPage(pageIndex);
    const contents = page.node.get(PDFName.of("Contents"));
    if (!contents) return true;

    try {
      const obj = pdf.context.lookup(contents) as any;
      let bytes: Uint8Array | undefined = obj?.contents ?? obj?.data;
      if (!bytes) return false;

      // Content streams are usually FlateDecode-compressed (always true once
      // the PDF has been through Ghostscript compression), so inflate before
      // inspecting the operators — otherwise every page looks "non-blank".
      const filter = obj?.dict?.get?.(PDFName.of("Filter"));
      const filterName = filter ? pdf.context.lookup(filter) : undefined;
      const filterNames = Array.isArray((filterName as any)?.array)
        ? (filterName as any).array
        : [filterName];
      const isFlate = filterNames.some((f: any) => f?.toString?.() === "/FlateDecode");

      if (isFlate) {
        try {
          bytes = inflateSync(Buffer.from(bytes));
        } catch {
          return false; // undecodable stream, assume non-blank to be safe
        }
      }

      const text = new TextDecoder().decode(bytes);
      return !this.PAINT_OPERATOR_RE.test(text);
    } catch {
      // If the stream is unreadable, assume non-blank.
    }
    return false;
  }

  static async mergePdfBuffers(buffers: Buffer[]): Promise<Buffer> {
    const mergedPdf = await PDFDocument.create();

    for (const buffer of buffers) {
      const pdf = await PDFDocument.load(buffer);

      // Strip trailing blank pages LibreOffice adds during DOCX→PDF conversion.
      // Always keep at least one page per buffer.
      let pageCount = pdf.getPageCount();
      while (pageCount > 1 && this.isPageBlank(pdf, pageCount - 1)) {
        pdf.removePage(pageCount - 1);
        pageCount--;
      }

      const pages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
      pages.forEach((page) => mergedPdf.addPage(page));
    }

    return Buffer.from(await mergedPdf.save());
  }

  /* =========================================================
     DOCX GENERATION
  ========================================================= */


  static generateDocxBuffer(
    templatePath: string,
    fields: Record<string, any>,
    option?: {
      imageModule?: any;
      optimize?: boolean;
    },
  ): Buffer {

    if (!existsSync(templatePath))
      throw new ErrorHandler("Template file not found at: " + templatePath, 404);

    const content = readFileSync(templatePath, "binary");
    const zip = new PizZip(content);

    const options: any = {
      paragraphLoop: true,
      linebreaks: true,
      delimiters: { start: "<%", end: "%>" },
      nullGetter: () => "",
    };

    if (option?.imageModule) options.modules = [option.imageModule];

    const doc = new Docxtemplater(zip, options);

    try {
      doc.render(applyTemplateCasing(fields) as Record<string, any>);
    } catch (error: any) {
      const errorProperties = error.properties?.errors || error.properties || error;
      console.error("[DOCX ERROR] Detailed template error:", JSON.stringify(errorProperties, null, 2));
      throw new ErrorHandler("Template rendering error: " + (error.message || "Multi error") + ". Details in server logs.", 400);
    }

    const buffer = doc.getZip().generate({
      type: "nodebuffer",
      compression: "DEFLATE",
    });

    return option?.optimize === true ? this.formatAndOptimizeDocx(buffer) : buffer;
  }

  /* =========================================================
     SIMPLE PDF
  ========================================================= */

  static async generatePdf(
    templatePath: string,
    fields: Record<string, any>,
    option?: {
      optimize?: boolean;
    },
  ): Promise<Buffer> {

    const docxBuffer = this.generateDocxBuffer(templatePath, fields, { optimize: option?.optimize });
    const tempDocx = path.resolve(`temp_${randomUUID()}.docx`);

    writeFileSync(tempDocx, docxBuffer);

    try {
      const pdfBuffer = await this.convertDocxToPdf(tempDocx);
      unlinkSync(tempDocx);
      return await this.compressPdfBuffer(pdfBuffer);
    } catch (err) {
      if (existsSync(tempDocx)) unlinkSync(tempDocx);
      throw err;
    }
  }

  /* =========================================================
     PDF + SIGNATURE
     Used by: HRIS confirmation (sr_manager_sign), onboarding SM (sr_manager_sign/sm_sign),
     visa LE/RV/team-head (sign/sm_sign/visa_team_head_sign), petty-cash, pcec (ceo_sign), die (sr_manager_sign).
     Callers pass template path, placeholder fields, and signatures: { placeholderName: tempFilePath }.
  ========================================================= */

  static async generatePdfWithSignature(
    templatePath: string,
    fields: Record<string, any>,
    signatures?: Record<string, string>,
    option?: {
      optimize: boolean;
    },
  ): Promise<Buffer> {

    const templateBytes = readFileSync(templatePath);
    if (new DocumentService().isPdfBuffer(templateBytes)) {
      throw new ErrorHandler("The template file is already in PDF format. Please provide a .docx file.", 409);
    }

    let imageModule = null;

    if (signatures && Object.keys(signatures).length) {
      const imageOpts = {
        centered: false,
        fileType: "docx",
        getImage: (tagValue: string) => readFileSync(tagValue),
        getSize: () => [120, 60],
      };

      imageModule = new ImageModule(imageOpts);

      for (const [field, file] of Object.entries(signatures))
        fields[field] = file;
    }

    let docxBuffer: Buffer;
    try {
      docxBuffer = this.generateDocxBuffer(templatePath, fields, { imageModule, optimize: option?.optimize });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        message.includes("zip") || message.includes("central directory")
          ? "Template file is not a valid .docx file. It may be corrupted or in the wrong format."
          : `Error rendering template: ${message}`
      );
    }

    const tempDocx = path.resolve(`temp_signed_${randomUUID()}.docx`);

    writeFileSync(tempDocx, docxBuffer);

    try {
      const pdfBuffer = await this.convertDocxToPdf(tempDocx);
      unlinkSync(tempDocx);
      const compressed = await DocumentService.compressPdfBuffer(pdfBuffer);
      return await DocumentService.stripTrailingBlankPages(compressed);
    } catch (err) {
      if (existsSync(tempDocx)) unlinkSync(tempDocx);
      const message =
        err instanceof Error ? err.message : String(err);
      throw new Error(
        message.includes("LibreOffice") || message.includes("bootstrap")
          ? message
          : `Error while signing document: ${message}`
      );
    }
  }

  /**
   * Strips trailing blank pages LibreOffice adds during DOCX→PDF conversion
   * (same heuristic used by mergePdfBuffers). Always keeps at least one page.
   */
  private static async stripTrailingBlankPages(buffer: Buffer): Promise<Buffer> {
    const pdf = await PDFDocument.load(buffer);

    const originalPageCount = pdf.getPageCount();
    let pageCount = originalPageCount;
    while (pageCount > 1 && this.isPageBlank(pdf, pageCount - 1)) {
      pdf.removePage(pageCount - 1);
      pageCount--;
    }

    if (pageCount === originalPageCount) return buffer;
    return Buffer.from(await pdf.save());
  }

  static generateDocxWithSignature(
    templatePath: string,
    fields: Record<string, any>,
    signatures?: Record<string, string>,
    preserveImageTags?: string[],
  ): Buffer {
    const templateBytes = readFileSync(templatePath);
    if (new DocumentService().isPdfBuffer(templateBytes)) {
      throw new ErrorHandler("The template file is already in PDF format. Please provide a .docx file.", 409);
    }

    let pass1TempPath: string | null = null;
    let inputPath = templatePath;

    try {
      if (preserveImageTags?.length) {
        const pass1Fields = { ...fields };
        for (const tag of preserveImageTags) {
          // "<%%tag%>" is read without ImageModule as the text-tag "%tag".
          // Route it through a plain text tag "<%tag_ph%>" so ImageModule never sees it.
          pass1Fields[`%${tag}`] = `<%${tag}_ph%>`;
        }
        const pass1Buffer = this.generateDocxBuffer(inputPath, pass1Fields);
        pass1TempPath = path.resolve(`temp_p1_${randomUUID()}.docx`);
        writeFileSync(pass1TempPath, pass1Buffer);
        inputPath = pass1TempPath;

        // Pass 2 will restore "<%tag_ph%>" → "<%%tag%>" as literal text.
        for (const tag of preserveImageTags) {
          fields[`${tag}_ph`] = `<%%${tag}%>`;
        }
      }

      let imageModule = null;
      if (signatures && Object.keys(signatures).length) {
        const imageOpts = {
          centered: false,
          fileType: "docx",
          getImage: (tagValue: string) => readFileSync(tagValue),
          getSize: () => [120, 60],
        };
        imageModule = new ImageModule(imageOpts);
        for (const [field, file] of Object.entries(signatures))
          fields[field] = file;
      }

      return this.generateDocxBuffer(inputPath, fields, { imageModule });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        message.includes("zip") || message.includes("central directory")
          ? "Template file is not a valid .docx file. It may be corrupted or in the wrong format."
          : `Error rendering template: ${message}`
      );
    } finally {
      if (pass1TempPath && existsSync(pass1TempPath)) unlinkSync(pass1TempPath);
    }
  }

  /* =========================================================
     PDF + JD MERGE
  ========================================================= */

  static async generatePdfWithJD(
    templateBuffer: Buffer,
    jdPath: string,
  ): Promise<Buffer> {

    if (!existsSync(jdPath))
      throw new ErrorHandler("JD file not found at: " + jdPath, 404);

    // convertDocxToPdf converts in place (writes <name>.pdf next to the input, then
    // deletes it) — converting jdPath directly would race when two candidates in the
    // same department are processed concurrently and share this same template file.
    const tempJdPath = path.join(os.tmpdir(), `jd_${randomUUID()}.docx`);
    copyFileSync(jdPath, tempJdPath);
    try {
      const jdPdf = await this.convertDocxToPdf(tempJdPath);
      return this.mergePdfBuffers([templateBuffer, jdPdf]);
    } finally {
      if (existsSync(tempJdPath)) unlinkSync(tempJdPath);
    }
  }

  /* =========================================================
    RV generation with text + checkboxes (pdf-lib)
 ========================================================= */


  public async addMultipleTextBoxes({
    inputPath,
    outputPath,
    pages: pageDataList,
    fontPath = './fonts/ocrb.ttf'
  }: MultiPageOptions): Promise<void> {

    const existingPdfBytes = fs.readFileSync(inputPath);
    const pdfDoc = await PDFDocument.load(existingPdfBytes);

    pdfDoc.registerFontkit(fontkit);

    const fontBytes = fs.readFileSync(fontPath);
    const formFont = await pdfDoc.embedFont(fontBytes);

    const dingbatFont = await pdfDoc.embedFont(StandardFonts.ZapfDingbats);

    const pdfPages = pdfDoc.getPages();

    for (const { pageIndex, entries } of pageDataList) {
      const page = pdfPages[pageIndex];
      const { height } = page.getSize();

      for (const { text, startX, y, fontSize = 11, boxWidth = 12, boxHeight = 13, boxCount } of entries) {

        const pdfY = height - y;
        const ascent = formFont.heightAtSize(fontSize) * 0.72;
        const centeredY = pdfY + (boxHeight / 2) - (ascent / 2);
        const leftPadding = 2.2;

        // ── Checkbox ──────────────────────────────────────────────────────
        if (text === '✔' || text === '✓') {
          page.drawText('✓', {
            x: startX + 1.8,
            y: centeredY - 1.2,
            size: fontSize + 3,
            font: dingbatFont,
            color: rgb(0, 0, 0),
          });
          continue;
        }

        // ── Free-text field (boxCount === 0): single draw call, no per-character boxes ──
        if (boxCount === 0) {
          page.drawText(text, {
            x: startX + leftPadding,
            y: centeredY,
            size: fontSize,
            font: formFont,
            color: rgb(0, 0, 0),
          });
          continue;
        }

        // ── Normal box text ───────────────────────────────────────────────
        const chars = text.split('');

        const slots: string[] = boxCount && chars.length > boxCount
          ? [...chars.slice(0, boxCount), ' ' + chars.slice(boxCount).join('')]
          : chars;

        slots.forEach((slot: string, index: number) => {
          if (slot === ' ') return; // leave box empty; index still advances = word gap
          page.drawText(slot, {
            x: startX + index * boxWidth + leftPadding,
            y: centeredY,
            size: fontSize,
            font: formFont,
            color: rgb(0, 0, 0),
          });
        });
      }
    }

    const pdfBytes = await pdfDoc.save();
    fs.writeFileSync(outputPath, pdfBytes);

    console.log(`✅ ${pageDataList.length} page(s) rendered correctly (text + checkboxes)`);
  }

  /* =========================================================
     DOCX FORMAT & OPTIMISE
     Ports the logic from the docx-spliter project (keepClausesTogether.js)
     directly into this service — no cross-project dependency.

     Pipeline (same order as generateContract.js):
       1. optimizeFontSizeForPageFill  — pick the [minPt..maxPt] font size that
                                         minimises blank space at the bottom of pages
       2. enforceMarginConstraint      — cap every page margin to ≤ maxPercent of
                                         its page dimension
       3. reduceVerticalSpacing        — cap paragraph spacing-before/after and
                                         line height
       4. keepListWithChildItems       — add <w:keepNext/> so a list parent never
                                         orphans its first sub-item on the next page
       5. protectClausesInDocxBuffer   — add <w:keepLines/> to every paragraph
                                         whose style matches paragraphStyles so the
                                         paragraph never splits mid-sentence

     Usage:
       const optimised = DocumentService.formatAndOptimizeDocx(rawDocxBuffer);
       // optional overrides:
       const optimised = DocumentService.formatAndOptimizeDocx(rawDocxBuffer, {
         paragraphStyles: ["normal1", "BodyText"],
         minFontPt: 9,
         maxFontPt: 12,
         maxMarginPercent: 0.15,
         maxSpacingPt: 6,
         maxLineMultiplier: 1.15,
       });
  ========================================================= */

  private static readonly DOC_XML = "word/document.xml";
  private static readonly STYLES_XML = "word/styles.xml";

  /** Clamps all explicit font-size declarations to [minPt, maxPt] (in the
   *  document XML and the styles XML). Word stores sizes in half-points.
   *  When no explicit <w:sz> tags exist (sizes inherited from docDefaults),
   *  injects the target size directly into <w:docDefaults> in styles.xml. */
  private static clampFontSizes(zip: PizZip, minPt: number, maxPt: number): PizZip {
    const minHp = minPt * 2;
    const maxHp = maxPt * 2;
    // When called from optimizeFontSizeForPageFill, minPt === maxPt === bestPt
    const targetHp = Math.round((minHp + maxHp) / 2);
    const clampVal = (val: string) => Math.min(maxHp, Math.max(minHp, parseInt(val)));

    let totalReplacements = 0;

    for (const xmlPath of [this.DOC_XML, this.STYLES_XML]) {
      const file = zip.file(xmlPath);
      if (!file) continue;

      let xml = file.asText();
      let count = 0;

      xml = xml.replace(/<w:sz w:val="(\d+)"(\s*\/?>)/g, (_m, val, end) => {
        count++;
        return `<w:sz w:val="${clampVal(val)}"${end}`;
      });
      xml = xml.replace(/<w:szCs w:val="(\d+)"(\s*\/?>)/g, (_m, val, end) => {
        count++;
        return `<w:szCs w:val="${clampVal(val)}"${end}`;
      });

      totalReplacements += count;
      zip.file(xmlPath, xml);
    }

    // If no explicit font-size tags were found, font sizes are inherited from
    // Word's docDefaults. Inject the target size there so the change takes effect.
    if (totalReplacements === 0) {
      console.log(
        `[DocService:clampFontSizes] No explicit <w:sz> tags found — injecting ${minPt}pt into docDefaults`
      );

      const stylesFile = zip.file(this.STYLES_XML);
      if (stylesFile) {
        let stylesXml = stylesFile.asText();
        const szTags = `<w:sz w:val="${targetHp}"/><w:szCs w:val="${targetHp}"/>`;

        // Try to inject into existing <w:rPr> inside <w:rPrDefault>
        if (/<w:rPrDefault>[\s\S]*?<w:rPr>/.test(stylesXml)) {
          stylesXml = stylesXml.replace(
            /(<w:rPrDefault>[\s\S]*?<w:rPr>)/,
            `$1${szTags}`
          );
        } else if (/<w:rPrDefault\s*\/>/.test(stylesXml)) {
          // Empty self-closing — expand it
          stylesXml = stylesXml.replace(
            /<w:rPrDefault\s*\/>/,
            `<w:rPrDefault><w:rPr>${szTags}</w:rPr></w:rPrDefault>`
          );
        } else if (/<w:rPrDefault>/.test(stylesXml)) {
          // Has opening tag but no <w:rPr> inside
          stylesXml = stylesXml.replace(
            /<w:rPrDefault>/,
            `<w:rPrDefault><w:rPr>${szTags}</w:rPr>`
          );
        } else if (/<w:docDefaults>/.test(stylesXml)) {
          // No rPrDefault at all — insert after <w:docDefaults>
          stylesXml = stylesXml.replace(
            /<w:docDefaults>/,
            `<w:docDefaults><w:rPrDefault><w:rPr>${szTags}</w:rPr></w:rPrDefault>`
          );
        }

        zip.file(this.STYLES_XML, stylesXml);
      }
    } else {
      console.log(
        `[DocService:clampFontSizes] Applied ${minPt}–${maxPt}pt clamp to ${totalReplacements} explicit font-size tag(s)`
      );
    }

    return zip;
  }

  /**
   * Finds the font size in [minPt, maxPt] (0.5-pt steps) that minimises
   * leftover blank space at the bottom of pages, then applies it via
   * clampFontSizes.  No renderer needed — estimation only.
   */
  private static optimizeFontSizeForPageFill(zip: PizZip, minPt = 9, maxPt = 12): PizZip {
    const file = zip.file(this.DOC_XML);
    if (!file) return zip;

    // Read from the already-modified XML (margins/spacing already reduced)
    const xml = file.asText();

    // Page geometry (Word units = 1/1440 inch)
    const pgSzRaw = xml.match(/<w:pgSz\b[^>]*/)?.[0] ?? "";
    const pgMarRaw = xml.match(/<w:pgMar\b[^/]*/)?.[0] ?? "";

    const pageWidth = parseInt(pgSzRaw.match(/\bw:w="(\d+)"/)?.[1] ?? "12240");
    const pageHeight = parseInt(pgSzRaw.match(/\bw:h="(\d+)"/)?.[1] ?? "15840");
    const topM = parseInt(pgMarRaw.match(/\bw:top="(\d+)"/)?.[1] ?? "1440");
    const bottomM = parseInt(pgMarRaw.match(/\bw:bottom="(\d+)"/)?.[1] ?? "1440");
    const leftM = parseInt(pgMarRaw.match(/\bw:left="(\d+)"/)?.[1] ?? "1800");
    const rightM = parseInt(pgMarRaw.match(/\bw:right="(\d+)"/)?.[1] ?? "1800");

    const availH = pageHeight - topM - bottomM;
    const availW = pageWidth - leftM - rightM;

    // Paragraph analysis — detect keepNext groups AND keepLines (atomic) blocks
    type ParaData = { chars: number; before: number; after: number; hasKeepNext: boolean; atomic: boolean };
    const paras: ParaData[] = [];
    for (const [, body] of xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)) {
      let text = "";
      for (const [, t] of body.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)) text += t;
      const before = parseInt(body.match(/\bw:before="(\d+)"/)?.[1] ?? "0");
      const after = parseInt(body.match(/\bw:after="(\d+)"/)?.[1] ?? "0");
      const hasKeepNext = body.includes("<w:keepNext");
      // keepLines = Word will not split this paragraph across pages
      const atomic = body.includes("<w:keepLines");
      paras.push({ chars: text.length, before, after, hasKeepNext, atomic });
    }

    // Merge consecutive keepNext paragraphs into unbreakable blocks.
    // A block is "atomic" if any of its paragraphs have keepLines — Word will
    // move the whole block to the next page rather than splitting it.
    type Block = { chars: number; spacingH: number; atomic: boolean };
    const blocks: Block[] = [];
    let i = 0;
    while (i < paras.length) {
      const p = paras[i];
      let chars = p.chars;
      let spacingH = p.before + p.after;
      let atomic = p.atomic;
      while (p.hasKeepNext && i + 1 < paras.length) {
        i++;
        chars += paras[i].chars;
        spacingH += paras[i].before + paras[i].after;
        atomic = atomic || paras[i].atomic;
        if (!paras[i].hasKeepNext) break;
      }
      blocks.push({ chars, spacingH, atomic });
      i++;
    }

    // Simulate layout for a given font size and line-height multiplier.
    // Returns { splits, pageCount, pageWastes }:
    //   splits     — non-atomic blocks Word would split across pages
    //   pageCount  — total pages (used to detect if expansion adds a page)
    //   pageWastes — blank twips left at bottom of each page (per-page detection)
    const simulate = (pt: number, lineMult = 1.15): { splits: number; pageCount: number; pageWastes: number[] } => {
      const lineH = Math.round(pt * 20 * lineMult);
      const charsPerL = Math.max(1, Math.floor(availW / (pt * 10)));
      let pageUsed = 0;
      let pageCount = 1;
      let splits = 0;
      const pageWastes: number[] = [];

      for (const { chars, spacingH, atomic } of blocks) {
        const lines = Math.max(1, Math.ceil(chars / charsPerL));
        const blockH = lines * lineH + spacingH;

        if (pageUsed + blockH > availH) {
          if (atomic || blockH > availH) {
            pageWastes.push(availH - pageUsed);
            pageUsed = 0;
            pageCount++;
          } else {
            splits++;
            pageUsed = (pageUsed + blockH) - availH;
            continue;
          }
        }
        pageUsed += blockH;
      }
      if (pageUsed > 0) pageWastes.push(availH - pageUsed);
      return { splits, pageCount, pageWastes };
    };

    // Full grid search over (pt, lineMult) — priority: fewer splits → fewer pages
    // → least max blank space per page. Target ≤ 5% blank on any page.
    // Outer loop max→min so equal-waste ties keep the larger (more readable) font.
    const TARGET_WASTE = availH * 0.02;
    let bestPt        = minPt;
    let bestLineMult  = 1.0;
    let bestSplits    = Infinity;
    let bestPageCount = Infinity;
    let bestWaste     = Infinity;

    for (let pt = maxPt; pt >= minPt - 0.01; pt -= 0.5) {
      const rPt = Math.round(pt * 2) / 2;
      for (let lm = 1.0; lm <= 1.5 + 0.001; lm += 0.025) {
        const rLm = Math.round(lm * 40) / 40;
        const { splits, pageCount, pageWastes } = simulate(rPt, rLm);
        const waste = Math.max(0, ...pageWastes);

        const isBetter =
          splits < bestSplits ||
          (splits === bestSplits && pageCount < bestPageCount) ||
          (splits === bestSplits && pageCount === bestPageCount && waste < bestWaste);

        if (isBetter) {
          bestSplits    = splits;
          bestPageCount = pageCount;
          bestWaste     = waste;
          bestPt        = rPt;
          bestLineMult  = rLm;
        }

        // Early exit per (pt, lm): if already at target waste and 0 splits,
        // no benefit from a larger lineMult at this pt — increasing lm only adds pages
        if (splits === 0 && waste <= TARGET_WASTE) break;
      }
    }

    console.log(
      `[DocService:optimizeFontSize] chose ${bestPt}pt × ${bestLineMult.toFixed(3)} line` +
      ` — splits: ${bestSplits}, pages: ${bestPageCount}, max-blank: ${(bestWaste / availH * 100).toFixed(1)}%`
    );

    this.clampFontSizes(zip, bestPt, bestPt);
    this.setLineSpacing(zip, bestLineMult);
    return zip;
  }

  /**
   * Caps every page margin (left, right, top, bottom, header, footer) to at
   * most maxPercent of the corresponding page dimension.
   */
  private static enforceMarginConstraint(zip: PizZip, maxPercent = 0.15): PizZip {
    const file = zip.file(this.DOC_XML);
    if (!file) throw new ErrorHandler(`${this.DOC_XML} not found`, 404);

    let xml = file.asText();

    const pgSzMatch = xml.match(/<w:pgSz\b[^>]*/);
    if (!pgSzMatch) {
      console.warn("[DocService:enforceMarginConstraint] Could not find page size — skipping");
      return zip;
    }

    const pageWidth = parseInt(pgSzMatch[0].match(/\bw:w="(\d+)"/)?.[1] ?? "12240");
    const pageHeight = parseInt(pgSzMatch[0].match(/\bw:h="(\d+)"/)?.[1] ?? "15840");

    const maxH = Math.floor(pageWidth * maxPercent);
    const maxV = Math.floor(pageHeight * maxPercent);
    const cap = (val: string, limit: number) => Math.min(limit, parseInt(val));

    xml = xml.replace(/<w:pgMar\b([^/]*?)\/>/g, (_match, attrs: string) => {
      attrs = attrs
        .replace(/\bw:top="(\d+)"/, (_: string, v: string) => `w:top="${cap(v, maxV)}"`)
        .replace(/\bw:bottom="(\d+)"/, (_: string, v: string) => `w:bottom="${cap(v, maxV)}"`)
        .replace(/\bw:left="(\d+)"/, (_: string, v: string) => `w:left="${cap(v, maxH)}"`)
        .replace(/\bw:right="(\d+)"/, (_: string, v: string) => `w:right="${cap(v, maxH)}"`)
        .replace(/\bw:header="(\d+)"/, (_: string, v: string) => `w:header="${cap(v, maxV)}"`)
        .replace(/\bw:footer="(\d+)"/, (_: string, v: string) => `w:footer="${cap(v, maxV)}"`);
      return `<w:pgMar${attrs}/>`;
    });

    zip.file(this.DOC_XML, xml);
    return zip;
  }

  /**
   * Reduces excessive vertical whitespace:
   *   - Caps paragraph spacing-before/after to maxSpacingPt points.
   *   - Caps line height to maxLineMultiplier × single-line (w:lineRule="auto").
   *
   * Word XML units:
   *   w:before / w:after  — twentieths of a point (1 pt = 20 units)
   *   w:line (auto rule)  — 240 = single, 276 ≈ 1.15×, 360 = 1.5×
   */
  private static reduceVerticalSpacing(
    zip: PizZip,
    maxSpacingPt = 6,
    maxLineMultiplier = 1.15,
  ): PizZip {
    const maxSpacingUnits = maxSpacingPt * 20;
    const maxLineUnits = Math.round(maxLineMultiplier * 240);

    for (const xmlPath of [this.DOC_XML, this.STYLES_XML]) {
      const file = zip.file(xmlPath);
      if (!file) continue;

      let xml = file.asText();

      xml = xml.replace(/<w:spacing\b([^/]*?)\/>/g, (_match, attrs: string) => {
        attrs = attrs
          .replace(/\bw:before="(\d+)"/, (_: string, v: string) =>
            `w:before="${Math.min(maxSpacingUnits, parseInt(v))}"`)
          .replace(/\bw:after="(\d+)"/, (_: string, v: string) =>
            `w:after="${Math.min(maxSpacingUnits, parseInt(v))}"`)
          .replace(/\bw:line="(\d+)"([^"]*w:lineRule="auto")/, (_: string, v: string, rest: string) =>
            `w:line="${Math.min(maxLineUnits, parseInt(v))}"${rest}`)
          .replace(/(w:lineRule="auto"[^"]*\bw:line=")(\d+)"/, (_: string, pre: string, v: string) =>
            `${pre}${Math.min(maxLineUnits, parseInt(v))}"`);
        return `<w:spacing${attrs}/>`;
      });

      zip.file(xmlPath, xml);
    }

    return zip;
  }

  /**
   * Removes trailing empty paragraphs at the end of the document body so that
   * a blank final page is not generated.
   */
  private static removeTrailingBlankPage(zip: PizZip): PizZip {
    const file = zip.file(this.DOC_XML);
    if (!file) return zip;

    let xml = file.asText();

    // Keep removing the last <w:p> before </w:body> if it has no <w:t> text content.
    // Must match only <w:p> or <w:p ...> — not <w:pPr>, <w:pStyle>, <w:pageBreak>, etc.
    let bodyEnd: number;
    while ((bodyEnd = xml.lastIndexOf("</w:body>")) !== -1) {
      const paraEnd = xml.lastIndexOf("</w:p>", bodyEnd);
      if (paraEnd === -1) break;
      // Find last actual paragraph open tag (not <w:pPr> or similar)
      const paraStart1 = xml.lastIndexOf("<w:p>", paraEnd);
      const paraStart2 = xml.lastIndexOf("<w:p ", paraEnd);
      const paraStart = Math.max(paraStart1, paraStart2);
      if (paraStart === -1) break;
      const para = xml.slice(paraStart, paraEnd + 6);
      if (/<w:t[\s>]/.test(para)) break; // has visible text — stop
      xml = xml.slice(0, paraStart) + xml.slice(paraEnd + 6);
    }

    zip.file(this.DOC_XML, xml);
    return zip;
  }

  /**
   * Adds <w:keepNext/> to any list paragraph whose immediately following
   * paragraph is a sub-item (deeper level or significantly more indented),
   * so a list parent is never the last item on a page without its first child.
   */
  private static keepListWithChildItems(zip: PizZip): PizZip {
    const file = zip.file(this.DOC_XML);
    if (!file) throw new ErrorHandler(`${this.DOC_XML} not found`, 404);

    let xml = file.asText();

    type ParaInfo = { start: number; end: number; full: string; numId: number | null };

    const paragraphs: ParaInfo[] = [];
    const pRe = /<w:p\b(?:[^>]*)>([\s\S]*?)<\/w:p>/g;
    let m: RegExpExecArray | null;

    while ((m = pRe.exec(xml)) !== null) {
      const numIdM = m[1].match(/<w:numId\s+w:val="(\d+)"/);
      paragraphs.push({
        start: m.index,
        end: m.index + m[0].length,
        full: m[0],
        numId: numIdM ? parseInt(numIdM[1]) : null,
      });
    }

    // Group consecutive paragraphs with the same numId — every paragraph in the
    // group gets keepNext except the last, so the entire list (all parents + all
    // children at every level) is kept on one page.
    const needsKeepNext = new Set<number>();

    let groupStart = -1;
    let groupNumId: number | null = null;

    for (let i = 0; i <= paragraphs.length; i++) {
      const p = paragraphs[i];
      const numId = p?.numId ?? null;

      if (numId !== null && numId === groupNumId) {
        // still in the same list — all prior members of the group need keepNext
        for (let k = groupStart; k < i; k++) needsKeepNext.add(k);
      } else {
        // list ended or changed
        groupStart = numId !== null ? i : -1;
        groupNumId = numId;
      }
    }

    if (needsKeepNext.size === 0) {
      console.log("[DocService:keepListWithChildItems] No parent-child list patterns found");
      return zip;
    }

    // Apply in reverse index order so slice offsets stay valid
    for (const idx of [...needsKeepNext].sort((a, b) => b - a)) {
      const p = paragraphs[idx];
      if (p.full.includes("<w:keepNext/>") || p.full.includes("<w:keepNext />")) continue;

      let updated: string;
      if (/<w:pPr[\s>]/.test(p.full)) {
        updated = p.full.replace(/(<w:pPr\b[^>]*>)/, "$1<w:keepNext/>");
      } else {
        updated = p.full.replace(/(<w:p\b[^>]*>)/, "$1<w:pPr><w:keepNext/></w:pPr>");
      }

      xml = xml.slice(0, p.start) + updated + xml.slice(p.end);
    }

    console.log(`[DocService:keepListWithChildItems] Applied <w:keepNext/> to ${needsKeepNext.size} list item(s) (parent + all-but-last children)`);
    zip.file(this.DOC_XML, xml);
    return zip;
  }

  /**
   * Adds <w:keepLines/> to every paragraph that uses one of the given style
   * names, so that paragraph never splits across a page boundary.
   */
  private static addKeepLinesToClauseParagraphs(
    zip: PizZip,
    paragraphStyles: string[],
  ): PizZip {
    const file = zip.file(this.DOC_XML);
    if (!file) throw new ErrorHandler(`${this.DOC_XML} not found — is this a valid .docx?`, 404);

    let xml = file.asText();

    for (const style of paragraphStyles) {
      const pStyleTag = `<w:pStyle w:val="${style}"/>`;
      const protectedTag = `${pStyleTag}<w:keepLines/>`;

      if (!xml.includes(pStyleTag)) {
        console.warn(`[DocService:addKeepLines] style "${style}" not found — skipping`);
        continue;
      }

      // Guard against double-insertion
      xml = xml.split(protectedTag).join(pStyleTag);
      xml = xml.split(pStyleTag).join(protectedTag);
    }

    // Also apply keepLines to:
    //  - numbered/list paragraphs (<w:numPr>)
    //  - unstyled body text (no <w:pStyle>)
    //  - "Normal"-style paragraphs — the "Such working hours… depending on…"
    //    paragraph uses pStyle="Normal" (capital N, not "normal1") and was
    //    being missed, causing it to split across pages.
    xml = xml.replace(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/g, (pPrBlock) => {
      if (pPrBlock.includes("<w:keepLines")) return pPrBlock;
      const isListPara = pPrBlock.includes("<w:numPr");
      const isUnstyled = !pPrBlock.includes("<w:pStyle");
      const isNormalStyle = /w:pStyle\s+w:val=["']Normal["']/.test(pPrBlock);
      if (!isListPara && !isUnstyled && !isNormalStyle) return pPrBlock;
      return pPrBlock.replace(/(<w:pPr\b[^>]*>)/, "$1<w:keepLines/>");
    });

    zip.file(this.DOC_XML, xml);
    return zip;
  }

  /**
   * Sets line spacing document-wide to the given multiplier.
   * 240 = 1.0×, 276 ≈ 1.15×, 300 = 1.25×, 360 = 1.5×.
   *
   * Covers three cases so inherited paragraphs are also affected:
   *  1. Existing <w:spacing w:lineRule="auto"> tags — overwrite w:line
   *  2. <w:pPr> blocks with no <w:spacing> — inject one
   *  3. styles.xml pPrDefault — so paragraphs that inherit defaults get it too
   */
  private static setLineSpacing(zip: PizZip, lineMultiplier: number): PizZip {
    const lineUnits = Math.round(lineMultiplier * 240);
    const spacingTag = `<w:spacing w:line="${lineUnits}" w:lineRule="auto"/>`;

    // --- document.xml ---
    const docFile = zip.file(this.DOC_XML);
    if (docFile) {
      let xml = docFile.asText();

      // 1. Update existing auto-rule spacing tags
      xml = xml.replace(/<w:spacing\b([^/]*?)\/>/g, (_m, attrs: string) => {
        if (!/w:lineRule="auto"/.test(attrs)) return _m;
        attrs = /\bw:line="/.test(attrs)
          ? attrs.replace(/\bw:line="\d+"/, `w:line="${lineUnits}"`)
          : `${attrs} w:line="${lineUnits}"`;
        return `<w:spacing${attrs}/>`;
      });

      // 2. Inject into <w:pPr> blocks that have no <w:spacing> at all
      xml = xml.replace(/(<w:pPr\b[^>]*>)([\s\S]*?)(<\/w:pPr>)/g, (_m, open, inner, close) => {
        if (inner.includes("<w:spacing")) return _m;
        return `${open}${inner}${spacingTag}${close}`;
      });

      zip.file(this.DOC_XML, xml);
    }

    // --- styles.xml ---
    const stylesFile = zip.file(this.STYLES_XML);
    if (stylesFile) {
      let xml = stylesFile.asText();

      // 1. Update existing auto-rule spacing tags in styles
      xml = xml.replace(/<w:spacing\b([^/]*?)\/>/g, (_m, attrs: string) => {
        if (!/w:lineRule="auto"/.test(attrs)) return _m;
        attrs = /\bw:line="/.test(attrs)
          ? attrs.replace(/\bw:line="\d+"/, `w:line="${lineUnits}"`)
          : `${attrs} w:line="${lineUnits}"`;
        return `<w:spacing${attrs}/>`;
      });

      // 2. Inject into pPrDefault so inherited paragraphs pick it up
      if (/<w:pPrDefault\s*\/>/.test(xml)) {
        xml = xml.replace(/<w:pPrDefault\s*\/>/, `<w:pPrDefault><w:pPr>${spacingTag}</w:pPr></w:pPrDefault>`);
      } else if (/<w:pPrDefault>/.test(xml)) {
        xml = xml.replace(/(<w:pPrDefault\b[^>]*>)([\s\S]*?)(<\/w:pPrDefault>)/, (_m, open, inner, close) => {
          if (/<w:pPr\b/.test(inner)) {
            inner = inner.replace(/(<w:pPr\b[^>]*>)([\s\S]*?)(<\/w:pPr>)/, (__m: string, pOpen: string, pInner: string, pClose: string) => {
              if (pInner.includes("<w:spacing")) return __m;
              return `${pOpen}${pInner}${spacingTag}${pClose}`;
            });
          } else {
            inner = `<w:pPr>${spacingTag}</w:pPr>${inner}`;
          }
          return `${open}${inner}${close}`;
        });
      } else if (/<w:docDefaults\b[^>]*>/.test(xml)) {
        xml = xml.replace(/(<w:docDefaults\b[^>]*>)/, `$1<w:pPrDefault><w:pPr>${spacingTag}</w:pPr></w:pPrDefault>`);
      }

      zip.file(this.STYLES_XML, xml);
    }

    return zip;
  }

  static formatAndOptimizeDocx(
    docxBuffer: Buffer,
    {
      minFontPt = 9,
      maxFontPt = 12,
    }: {
      minFontPt?: number;
      maxFontPt?: number;
    } = {},
  ): Buffer {
    const zip = new PizZip(docxBuffer);

    // Grid-search font size + line height to minimise blank space per page.
    // The DOCX template already handles keepNext/keepLines and page margins.
    this.optimizeFontSizeForPageFill(zip, minFontPt, maxFontPt);

    // Remove trailing empty paragraphs that would create a blank final page
    this.removeTrailingBlankPage(zip);

    return zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
  }

  public async renderForm({ inputPath, outputPath, fields, fontPath }: RenderOptions): Promise<void> {

    const pageMap = new Map<number, TextBoxEntry[]>();

    for (const { id, text } of fields) {
      const config = FIELD_REGISTRY[id];
      if (!config) {
        console.warn(`⚠️  Unknown field id: "${id}" — skipped`);
        continue;
      }

      if (!pageMap.has(config.pageIndex)) {
        pageMap.set(config.pageIndex, []);
      }

      const bucket = pageMap.get(config.pageIndex)!;

      if (config.rows) {
        // Multi-row: slice text chunk-by-chunk across each row
        let remaining = text;
        for (const row of config.rows) {
          const chunk = remaining.slice(0, row.boxCount);
          remaining = remaining.slice(row.boxCount);
          if (chunk) {
            const rowPageIndex = row.pageIndex ?? config.pageIndex;
            const rowBoxWidth = row.endX != null
              ? (row.endX - row.startX) / row.boxCount
              : config.boxWidth;
            if (!pageMap.has(rowPageIndex)) pageMap.set(rowPageIndex, []);
            pageMap.get(rowPageIndex)!.push({
              text: chunk,
              startX: row.startX,
              y: row.y,
              fontSize: config.fontSize,
              boxWidth: rowBoxWidth,
              boxHeight: config.boxHeight,
            });
          }
          if (!remaining) break;
        }
        // Render any overflow that didn't fit in the rows, after the last box
        if (remaining) {
          const lastRow = config.rows[config.rows.length - 1];
          const lastRowPageIndex = lastRow.pageIndex ?? config.pageIndex;
          const lastRowBoxWidth = lastRow.endX != null
            ? (lastRow.endX - lastRow.startX) / lastRow.boxCount
            : config.boxWidth ?? 12;
          if (!pageMap.has(lastRowPageIndex)) pageMap.set(lastRowPageIndex, []);
          pageMap.get(lastRowPageIndex)!.push({
            text: remaining,
            startX: lastRow.startX + lastRow.boxCount * lastRowBoxWidth,
            y: lastRow.y,
            fontSize: config.fontSize,
            boxWidth: lastRowBoxWidth,
            boxHeight: config.boxHeight,
            boxCount: 0,
          });
        }
      } else {
        // Single-row
        const singleBoxWidth = (config.endX != null && config.boxCount)
          ? (config.endX - config.startX!) / config.boxCount
          : config.boxWidth;
        
        bucket.push({
          text,
          startX: config.startX!,
          y: config.y!,
          fontSize: config.fontSize,
          boxWidth: singleBoxWidth,
          boxHeight: config.boxHeight,
          boxCount: config.boxCount,
        });
      }
    }

    const pages: PageData[] = Array.from(pageMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([pageIndex, entries]) => ({ pageIndex, entries }));

    await this.addMultipleTextBoxes({ inputPath, outputPath, pages, fontPath });
  }
}
