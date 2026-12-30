
export const pdfDocumentToBuffer = (doc: PDFKit.PDFDocument): Promise<Buffer> => {
    return new Promise((resolve, reject) => {
        try {
            const buffers: Buffer[] = [];

            doc.on("data", (chunk: Buffer) => buffers.push(chunk));
            doc.on("end", () => resolve(Buffer.concat(buffers)));
            doc.on("error", (err) => reject(err));

            doc.end();
        } catch (error) {
            reject(error);
        }
    });
};

// True when the bytes start with the PDF signature. A signed official letter is stored as a PDF
// under its original ".docx" key, so the file name alone cannot tell the real type.
export const hasPdfSignature = (buffer: Buffer): boolean =>
    buffer.length >= 5 && buffer.subarray(0, 5).toString("latin1") === "%PDF-";
