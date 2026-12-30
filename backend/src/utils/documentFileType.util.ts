import ErrorHandler from "../middlewares/errorHandler.middleware";
import { DOCUMENT_TYPES } from "../config/documentTypes.config";

const PROFILE_PHOTO_MIME_TYPES = ["image/jpeg", "image/jpg", "image/png"];

// A profile photo must be a JPG or PNG image. Other document types are not restricted
// here (the upload middleware already limits the allowed types).
export function assertFileTypeForDocument(documentType: string | null | undefined, mimeType: string | null | undefined) {
  const normalised = (documentType ?? "").replace(/_/g, "-").toUpperCase();
  if (normalised !== DOCUMENT_TYPES.PROFILE_PHOTO) return;
  if (!PROFILE_PHOTO_MIME_TYPES.includes((mimeType ?? "").toLowerCase())) {
    throw new ErrorHandler("Profile photo must be a JPG or PNG image", 400);
  }
}

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "application/pdf": "pdf",
};

const sameExtension = (a: string, b: string) =>
  a === b || (["jpg", "jpeg"].includes(a) && ["jpg", "jpeg"].includes(b));

/**
 * Storage key for a replaced file. The key keeps its name but takes the extension of the
 * new file, so a PNG that replaces a PDF is not stored under a ".pdf" key (which made
 * previews, downloads and the avatar treat it as the old file). If the extension is
 * unchanged, or the type is not one we know, the existing key is returned (overwrite).
 *
 * The caller must NOT delete the object at the old key: a candidate document and the
 * employee document made from it can point at the same object.
 */
export function replacementFileKey(existingKey: string, mimeType: string | null | undefined): string {
  const wanted = EXTENSION_BY_MIME[(mimeType ?? "").toLowerCase()];
  if (!wanted) return existingKey;
  const match = existingKey.match(/^(.*)\.([A-Za-z0-9]+)$/);
  if (!match) return `${existingKey}.${wanted}`;
  return sameExtension(match[2].toLowerCase(), wanted) ? existingKey : `${match[1]}.${wanted}`;
}
