"use client";

import React, { useState, useRef, useEffect } from "react";
import { Document } from "@/types/candidate-onboarding-form";
import {
  Upload,
  FileText,
  X,
  Eye,
  Download,
  Trash2,
  CheckCircle,
  AlertCircle,
  User,
  Heart,
  Briefcase,
  Camera,
} from "lucide-react";
import toast from "react-hot-toast";
import { ModalPortal } from "@/components/ui/modal-portal";
import { OTHER_DOCUMENT_OPTIONS } from "@/constants/documentTypes";

// Define Relationship enum
enum RelationWithCandidate {
  SELF = "SELF",
  SPOUSE = "SPOUSE",
  CHILDREN = "CHILDREN",
  DEPENDENT = "DEPENDENT",
}

interface RequiredDocument {
  type: string;
  label: string;
  description: string;
  required: boolean;
}

interface DocumentUploadProps {
  documents: any[];
  onDocumentsChange: (documents: any[]) => void;
  requiredDocuments: RequiredDocument[];
  relationWithCandidate?: RelationWithCandidate;
  employeeType?: string;
  familyMemberName?: string;
  profilePhotoFile?: File | null;
  profilePhotoPreview?: string | null;
  profilePhotoOnDraft?: boolean;
  onProfilePhotoChange?: (file: File | null) => void;
  onPoliceClearanceWaiverChange?: (waived: boolean) => void;
  policeClearanceWaived?: boolean;
}

const DocumentUpload: React.FC<DocumentUploadProps> = ({
  documents,
  onDocumentsChange,
  requiredDocuments,
  relationWithCandidate = RelationWithCandidate.SELF,
  employeeType = "Expat",
  familyMemberName,
  profilePhotoFile,
  profilePhotoPreview,
  profilePhotoOnDraft = false,
  onProfilePhotoChange,
  onPoliceClearanceWaiverChange,
  policeClearanceWaived = false,
}) => {
  // True when a profile photo is available — either a local File or a saved draft image
  const isProfilePhotoUploaded = !!(profilePhotoFile || (profilePhotoOnDraft && profilePhotoPreview));
  const [isUploading, setIsUploading] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(
    null,
  );
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const profilePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [otherDocName, setOtherDocName] = useState("");
  const otherDocFileInputRef = useRef<HTMLInputElement | null>(null);

  // Get relation display name
  const getRelationDisplayName = (rel: RelationWithCandidate) => {
    switch (rel) {
      case RelationWithCandidate.SELF:
        return "Candidate";
      case RelationWithCandidate.SPOUSE:
        return "Spouse";
      case RelationWithCandidate.CHILDREN:
        return "Children";
      case RelationWithCandidate.DEPENDENT:
        return "Dependent";
      default:
        return rel;
    }
  };

  // Get relation icon
  const getRelationIcon = (rel: RelationWithCandidate) => {
    switch (rel) {
      case RelationWithCandidate.SELF:
        return <User size={16} />;
      case RelationWithCandidate.SPOUSE:
        return <Heart size={16} />;
      case RelationWithCandidate.CHILDREN:
        return <User size={16} />;
      case RelationWithCandidate.DEPENDENT:
        return <Briefcase size={16} />;
      default:
        return <User size={16} />;
    }
  };

  // Check if police clearance is uploaded
  const isPoliceClearanceUploaded = () => {
    return documents.some((doc) => doc.documentType === "POLICE_CLEARANCE");
  };

  // Check if police clearance should be disabled (waived)
  const isPoliceClearanceDisabled = () => {
    return policeClearanceWaived && !isPoliceClearanceUploaded();
  };

  // Validate profile photo
  const validateProfilePhotoFile = (
    file: File,
  ): { isValid: boolean; message: string } => {
    const allowedTypes = ["image/jpeg", "image/jpg", "image/png"];
    if (!allowedTypes.includes(file.type)) {
      return {
        isValid: false,
        message: "Profile photo must be JPG or PNG format",
      };
    }

    if (file.size > 500 * 1024) {
      return {
        isValid: false,
        message: "Profile photo must be less than 500KB",
      };
    }

    return { isValid: true, message: "" };
  };

  // Get max file size for document type
  const getMaxFileSize = (docType: string): number => {
    if (
      docType === "PASSPORT_PAGES" ||
      docType === "PASSPORT_SPOUSE_PAGES" ||
      docType === "PASSPORT_CHILD_PAGES"
    ) {
      return 20 * 1024 * 1024; // 20MB
    }
    return 5 * 1024 * 1024; // 5MB
  };

  // Get max file size display text
  const getMaxFileSizeText = (docType: string): string => {
    return getMaxFileSize(docType) === 20 * 1024 * 1024 ? "20MB" : "5MB";
  };

  // Format file size to readable format
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };
  const isPDFFile = (file: File): boolean => {
    const allowedTypes = ["application/pdf", "application/x-pdf"];
    return (
      allowedTypes.includes(file.type) ||
      file.name.toLowerCase().endsWith(".pdf")
    );
  };

  // Check if required document is uploaded
  const isDocumentUploaded = (docType: string) => {
    return documents.some((doc) => doc.documentType === docType);
  };

  // Check if ID document is uploaded (for PASSPORT_OR_NIC case)
  const isIdDocumentUploaded = () => {
    return documents.some(
      (doc) => doc.documentType === "PASSPORT" || doc.documentType === "NIC",
    );
  };

  // Get uploaded document by type
  const getUploadedDocument = (docType: string) => {
    return documents.find((doc) => doc.documentType === docType);
  };

  // Get uploaded ID document (for PASSPORT_OR_NIC case)
  const getUploadedIdDocument = () => {
    return documents.find(
      (doc) => doc.documentType === "PASSPORT" || doc.documentType === "NIC",
    );
  };

  // Handle file selection - PDF only
  const handleFileSelect = async (
    event: React.ChangeEvent<HTMLInputElement>,
    documentType: string,
  ) => {
    // If police clearance is waived, prevent upload
    if (documentType === "POLICE_CLEARANCE" && isPoliceClearanceDisabled()) {
      toast.error(
        "Police clearance upload is disabled. Please uncheck the waiver to upload.",
      );
      return;
    }

    const files = event.target.files;

    if (!files || files.length === 0) {
      return;
    }

    setIsUploading(true);

    try {
      for (const file of Array.from(files)) {
        // Validate PDF
        if (!isPDFFile(file)) {
          toast.error(
            `Only PDF files are allowed. "${file.name}" is not a PDF.`,
          );
          continue;
        }

        // Validate file size (max 5MB for most documents, 20MB for passport pages)
        const maxSizeLimit = getMaxFileSize(documentType);
        if (file.size > maxSizeLimit) {
          const maxMB = maxSizeLimit / (1024 * 1024);
          toast.error(`File "${file.name}" exceeds the ${maxMB}MB size limit`);
          continue;
        }

        // Create a blob URL for preview
        const blobUrl = URL.createObjectURL(file);

        const newDocument: Document = {
          documentType: documentType as Document["documentType"],
          fileName: file.name,
          fileUrl: blobUrl,
          fileObject: file,
          fileSize: file.size,
          mimeType: "application/pdf",
          notes: "",
        };

        // Special handling for ID documents (PASSPORT_OR_NIC) for Local employees
        if (
          relationWithCandidate === RelationWithCandidate.SELF &&
          employeeType === "Local"
        ) {
          if (documentType === "PASSPORT" || documentType === "NIC") {
            // Remove the other ID document if it exists
            const otherType = documentType === "PASSPORT" ? "NIC" : "PASSPORT";
            const updatedDocuments = documents.filter(
              (doc) => doc.documentType !== otherType,
            );

            // Remove existing document of same type if exists
            const filteredDocuments = updatedDocuments.filter(
              (doc) => doc.documentType !== documentType,
            );

            filteredDocuments.push(newDocument);
            onDocumentsChange(filteredDocuments);
            toast.success(
              `${documentType === "PASSPORT" ? "Passport" : "NIC"} uploaded successfully`,
            );
            continue;
          }
        }

        // Regular handling for other document types
        // Remove existing document of same type if exists
        const updatedDocuments = documents.filter(
          (doc) => doc.documentType !== documentType,
        );
        updatedDocuments.push(newDocument);
        onDocumentsChange(updatedDocuments);

        toast.success(`${file.name} uploaded successfully`);

        // If police clearance is uploaded, disable the waiver checkbox
        if (
          documentType === "POLICE_CLEARANCE" &&
          onPoliceClearanceWaiverChange &&
          policeClearanceWaived
        ) {
          onPoliceClearanceWaiverChange(false);
        }
      }
    } catch (error) {
      console.error("Upload failed:", error);
      toast.error("Failed to upload document");
    } finally {
      setIsUploading(false);
      // Reset file input
      const inputRef = fileInputRefs.current[documentType];
      if (inputRef) {
        inputRef.value = "";
      }
    }
  };

  // Handle document removal
  const handleRemoveDocument = (documentType: string) => {
    const documentToRemove = getUploadedDocument(documentType);
    if (documentToRemove?.fileUrl) {
      URL.revokeObjectURL(documentToRemove.fileUrl);
    }

    const updatedDocuments = documents.filter(
      (doc) => doc.documentType !== documentType,
    );
    onDocumentsChange(updatedDocuments);

    toast.success("Document removed");
  };

  // Handle ID document removal (for PASSPORT_OR_NIC)
  const handleRemoveIdDocument = () => {
    const idDoc = getUploadedIdDocument();
    if (idDoc) {
      handleRemoveDocument(idDoc.documentType);
    }
  };

  // Handle profile photo removal
  const handleRemoveProfilePhoto = () => {
    if (onProfilePhotoChange) {
      onProfilePhotoChange(null);
      if (profilePhotoInputRef.current) {
        profilePhotoInputRef.current.value = "";
      }
    }
  };

  // Handle profile photo upload
  const handleProfilePhotoSelect = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = event.target.files;

    if (!files || files.length === 0) {
      return;
    }

    const file = files[0];
    const validation = validateProfilePhotoFile(file);

    if (!validation.isValid) {
      toast.error(validation.message);
      if (profilePhotoInputRef.current) {
        profilePhotoInputRef.current.value = "";
      }
      return;
    }

    if (onProfilePhotoChange) {
      onProfilePhotoChange(file);
    }
  };

  // Handle waiver checkbox change
  const handleWaiverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (onPoliceClearanceWaiverChange) {
      onPoliceClearanceWaiverChange(e.target.checked);

      if (e.target.checked) {
        toast("Police clearance requirement waived for this step");
      }
    }
  };

  // Handle preview
  const handlePreview = (document: Document) => {
    if (document.fileUrl) {
      setSelectedDocument(document);
      setIsPreviewOpen(true);
    }
  };

  // Handle profile photo preview
  const handleProfilePhotoPreview = () => {
    if (profilePhotoFile) {
      const blobUrl = URL.createObjectURL(profilePhotoFile);
      const tempDocument: Document = {
        documentType: "PROFILE_PHOTO",
        fileName: profilePhotoFile.name,
        fileUrl: blobUrl,
        fileObject: profilePhotoFile,
        fileSize: profilePhotoFile.size,
        mimeType: profilePhotoFile.type,
        notes: "",
      };
      setSelectedDocument(tempDocument);
      setIsPreviewOpen(true);
    } else if (profilePhotoOnDraft && profilePhotoPreview) {
      // Draft photo — use the signed URL directly (no local File object)
      const tempDocument: Document = {
        documentType: "PROFILE_PHOTO",
        fileName: "Profile Photo",
        fileUrl: profilePhotoPreview,
        fileObject: undefined as any,
        fileSize: 0,
        mimeType: "image/jpeg",
        notes: "",
      };
      setSelectedDocument(tempDocument);
      setIsPreviewOpen(true);
    }
  };

  // Handle ID document preview
  const handleIdDocumentPreview = () => {
    const idDoc = getUploadedIdDocument();
    if (idDoc) {
      handlePreview(idDoc);
    }
  };

  // Handle download
  const handleDownload = async (doc: Document) => {
    try {
      if (doc.fileUrl) {
        const response = await fetch(doc.fileUrl);
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = window.document.createElement("a");
        a.href = url;
        a.download = doc.fileName;
        window.document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        window.document.body.removeChild(a);
      }
      toast.success("Download started");
    } catch (error) {
      console.error("Download failed:", error);
      toast.error("Failed to download file");
    }
  };

  // Handle profile photo download
  const handleProfilePhotoDownload = async () => {
    if (profilePhotoFile) {
      const url = window.URL.createObjectURL(profilePhotoFile);
      const a = window.document.createElement("a");
      a.href = url;
      a.download = profilePhotoFile.name;
      window.document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      window.document.body.removeChild(a);
      toast.success("Profile photo download started");
    }
  };

  // Clean up blob URLs when component unmounts
  useEffect(() => {
    return () => {
      documents.forEach((doc) => {
        if (doc.fileUrl && doc.fileUrl.startsWith("blob:")) {
          URL.revokeObjectURL(doc.fileUrl);
        }
      });
    };
  }, [documents]);

  // Get all uploaded OTHER_DOCUMENT entries
  const getOtherDocuments = () =>
    documents.filter((d) => d.documentType === "OTHER_DOCUMENT");

  // Handle adding a new Other Document (with optional custom name)
  const handleOtherDocAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isPDFFile(file)) {
      toast.error("Only PDF files are allowed.");
      if (otherDocFileInputRef.current) otherDocFileInputRef.current.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must be less than 5MB");
      if (otherDocFileInputRef.current) otherDocFileInputRef.current.value = "";
      return;
    }
    if (getOtherDocuments().length >= 5) {
      toast.error("Maximum 5 other documents allowed");
      if (otherDocFileInputRef.current) otherDocFileInputRef.current.value = "";
      return;
    }

    const label = otherDocName.trim();
    const blobUrl = URL.createObjectURL(file);
    const newDoc: Document = {
      documentType: "OTHER_DOCUMENT",
      fileName: file.name,
      fileUrl: blobUrl,
      fileObject: file,
      fileSize: file.size,
      mimeType: "application/pdf",
      notes: label || file.name,
    };

    onDocumentsChange([...documents, newDoc]);
    setOtherDocName("");
    if (otherDocFileInputRef.current) otherDocFileInputRef.current.value = "";
    toast.success("Other document added");
  };

  // Remove an Other Document by its blob URL (unique per entry)
  const handleRemoveOtherDoc = (fileUrl: string) => {
    URL.revokeObjectURL(fileUrl);
    onDocumentsChange(
      documents.filter(
        (d) => !(d.documentType === "OTHER_DOCUMENT" && d.fileUrl === fileUrl),
      ),
    );
    toast.success("Document removed");
  };

  // Get ID document display info
  const getIDDocumentDisplayInfo = () => {
    const idDoc = getUploadedIdDocument();
    if (idDoc) {
      return {
        label: idDoc.documentType === "PASSPORT" ? "Passport" : "NIC",
        document: idDoc,
      };
    }
    return null;
  };

  // Get uploaded date for display
  const getUploadedDate = (doc: any) => {
    if (doc.uploadedAt) {
      return new Date(doc.uploadedAt).toLocaleDateString();
    }
    return new Date().toLocaleDateString();
  };

  return (
    <div className="space-y-6">
      {/* Relationship Info Banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-white border border-blue-200 rounded-lg">
            {getRelationIcon(relationWithCandidate)}
          </div>
          <div>
            <h3 className="font-semibold text-blue-800">
              {familyMemberName
                ? `${familyMemberName}'s Documents`
                : `${getRelationDisplayName(relationWithCandidate)}'s Documents`}
            </h3>
            <p className="text-sm text-blue-700">
              {relationWithCandidate === RelationWithCandidate.SELF &&
                employeeType === "Local" &&
                "Required: Profile Photo, CV, Passport OR NIC"}
              {relationWithCandidate === RelationWithCandidate.SELF &&
                employeeType === "Expat" &&
                "Required: Profile Photo, Passport, Passport Pages. Optional: Police Clearance"}
              {relationWithCandidate === RelationWithCandidate.SPOUSE &&
                employeeType === "Expat" &&
                "Required: Marriage Certificate, Spouse Passport, Spouse Passport Pages. Optional: Police Clearance"}
              {relationWithCandidate === RelationWithCandidate.SPOUSE &&
                employeeType === "Local" &&
                "Required: Marriage Certificate, Spouse Passport"}
              {relationWithCandidate === RelationWithCandidate.CHILDREN &&
                employeeType === "Expat" &&
                "Required: Birth Certificate, Child Passport, Child Passport Pages. Optional: Police Clearance"}
              {relationWithCandidate === RelationWithCandidate.CHILDREN &&
                employeeType === "Local" &&
                "Required: Birth Certificate, Child Passport"}
              {relationWithCandidate === RelationWithCandidate.DEPENDENT &&
                employeeType === "Expat" &&
                "Required: Affidavit, Dependent Passport, Dependent Passport Pages. Optional: Police Clearance"}
              {relationWithCandidate === RelationWithCandidate.DEPENDENT &&
                employeeType === "Local" &&
                "Required: Affidavit, Dependent Passport"}
            </p>
          </div>
        </div>
      </div>

      {/* Instructions */}
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-white border border-yellow-200 rounded-lg">
            <FileText className="h-5 w-5 text-yellow-600" />
          </div>
          <div>
            <h4 className="font-medium text-yellow-800 mb-1">
              Important Instructions
            </h4>
            <ul className="text-sm text-yellow-700 space-y-1">
              <li>• All documents must be in PDF format only</li>
              <li>
                • Profile Photo must be JPG or PNG format (max 500KB) & white
                background
              </li>
              <li>
                • Maximum file size for documents: 5MB per document (passport
                pages: 20MB)
              </li>
              <li>• Ensure documents are clear and legible</li>
              {employeeType === "Expat" && (
                <li>• Police Clearance is optional for all document types</li>
              )}
            </ul>
          </div>
        </div>
      </div>

      {/* Profile Photo Section - Only for SELF */}
      {relationWithCandidate === RelationWithCandidate.SELF && (
        <div
          className={`border rounded-lg p-4 transition-colors ${
            isProfilePhotoUploaded
              ? "border-green-200 bg-green-50"
              : "border-gray-200 hover:bg-gray-50"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {isProfilePhotoUploaded ? (
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-5 w-5 text-green-500" />
                  <Camera className="h-5 w-5 text-blue-500" />
                </div>
              ) : (
                <Camera className="h-5 w-5 text-gray-400" />
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-medium text-gray-900">Profile Photo</h4>
                  {!isProfilePhotoUploaded ? (
                    <span className="text-xs bg-red-100 text-red-800 px-2 py-1 rounded-full">
                      Required
                    </span>
                  ) : (
                    <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full">
                      Uploaded
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-500">
                  Recent passport-sized photograph (JPG/PNG, max 500KB)
                </p>
                {isProfilePhotoUploaded && (
                  <div className="mt-2">
                    <p className="text-xs text-gray-600 font-medium">
                      {profilePhotoFile ? profilePhotoFile.name : "Profile Photo (from draft)"}
                    </p>
                    {profilePhotoFile && (
                      <p className="text-xs text-gray-400 mt-1">
                        {formatFileSize(profilePhotoFile.size)}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              {isProfilePhotoUploaded ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleProfilePhotoPreview}
                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                    title="Preview Profile Photo"
                  >
                    <Eye size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveProfilePhoto}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                    title="Remove Profile Photo"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <input
                    type="file"
                    ref={profilePhotoInputRef}
                    onChange={handleProfilePhotoSelect}
                    accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                    className="hidden"
                    id="profile-photo-input"
                  />
                  <label
                    htmlFor="profile-photo-input"
                    className="px-4 py-2 text-sm font-medium rounded-lg transition cursor-pointer flex items-center gap-2 bg-blue-600 text-white hover:bg-blue-700"
                  >
                    <Upload size={16} />
                    Upload
                  </label>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Required Documents List */}
      <div className="space-y-4">
        {requiredDocuments
          .filter((reqDoc) => reqDoc.type !== "PROFILE_PHOTO") // Filter out PROFILE_PHOTO as it's handled separately
          .map((reqDoc) => {
            // Special handling for PASSPORT_OR_NIC for Local employees
            if (
              reqDoc.type === "PASSPORT_OR_NIC" &&
              employeeType === "Local" &&
              relationWithCandidate === RelationWithCandidate.SELF
            ) {
              const isUploaded = isIdDocumentUploaded();
              const idDocInfo = getIDDocumentDisplayInfo();

              return (
                <div
                  key={reqDoc.type}
                  className={`border rounded-lg p-4 transition-colors ${
                    isUploaded
                      ? "border-green-200 bg-green-50"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {isUploaded ? (
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-5 w-5 text-green-500" />
                          <FileText className="h-5 w-5 text-red-500" />
                        </div>
                      ) : (
                        <FileText className="h-5 w-5 text-gray-400" />
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium text-gray-900">
                            ID Document (Passport or NIC)
                          </h4>
                          <span className="text-xs bg-red-100 text-red-800 px-2 py-1 rounded-full">
                            Required
                          </span>
                        </div>
                        <p className="text-sm text-gray-500">
                          Valid passport copy OR NIC copy (PDF only, max 5MB)
                        </p>
                        {idDocInfo && (
                          <div className="mt-2">
                            <p className="text-xs text-gray-600">
                              Selected:{" "}
                              <span className="font-medium">
                                {idDocInfo.label}
                              </span>
                            </p>
                            <p className="text-xs text-gray-400 mt-1">
                              {formatFileSize(idDocInfo.document.fileSize)} •
                              Uploaded {getUploadedDate(idDocInfo.document)}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {isUploaded ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleIdDocumentPreview}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                            title="Preview PDF"
                          >
                            <Eye size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveIdDocument}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                            title="Remove PDF"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      ) : (
                        <div className="relative">
                          <input
                            type="file"
                            ref={(el) => {
                              fileInputRefs.current["PASSPORT_OR_NIC"] = el;
                            }}
                            onChange={(e) =>
                              handleFileSelect(e, "PASSPORT_OR_NIC")
                            }
                            accept=".pdf,application/pdf"
                            className="hidden"
                            id="file-passport-or-nic"
                            disabled={isUploading}
                          />
                          <label
                            htmlFor="file-passport-or-nic"
                            className={`px-4 py-2 text-sm font-medium rounded-lg transition cursor-pointer flex items-center gap-2 ${
                              isUploading
                                ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                                : "bg-blue-600 text-white hover:bg-blue-700"
                            }`}
                          >
                            {isUploading ? (
                              <>
                                <svg
                                  className="animate-spin h-4 w-4"
                                  viewBox="0 0 24 24"
                                >
                                  <circle
                                    className="opacity-25"
                                    cx="12"
                                    cy="12"
                                    r="10"
                                    stroke="currentColor"
                                    strokeWidth="4"
                                    fill="none"
                                  />
                                  <path
                                    className="opacity-75"
                                    fill="currentColor"
                                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                  />
                                </svg>
                                Uploading...
                              </>
                            ) : (
                              <>
                                <Upload size={16} />
                                Upload ID Document
                              </>
                            )}
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            // Regular document handling for ALL document types
            const uploadedDoc = getUploadedDocument(reqDoc.type);
            const isUploaded = isDocumentUploaded(reqDoc.type);
            const isOptional = !reqDoc.required;

            // Special handling for Police Clearance with waiver option
            if (reqDoc.type === "POLICE_CLEARANCE") {
              const isDisabled = isPoliceClearanceDisabled();

              return (
                <div
                  key={reqDoc.type}
                  className={`border rounded-lg p-4 transition-colors ${
                    isUploaded
                      ? "border-green-200 bg-green-50"
                      : isDisabled
                        ? "border-gray-200 bg-gray-50 opacity-60"
                        : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {isUploaded ? (
                        <div className="flex items-center gap-2">
                          <CheckCircle className="h-5 w-5 text-green-500" />
                          <FileText className="h-5 w-5 text-red-500" />
                        </div>
                      ) : (
                        <FileText className="h-5 w-5 text-gray-400" />
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium text-gray-900">
                            {reqDoc.label}
                          </h4>
                          {isDisabled && (
                            <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full">
                              Waived
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-500">
                          {reqDoc.description} · max{" "}
                          {getMaxFileSizeText(reqDoc.type)}
                        </p>
                        {uploadedDoc && (
                          <p className="text-xs text-gray-400 mt-1">
                            {formatFileSize(uploadedDoc.fileSize)} • Uploaded{" "}
                            {getUploadedDate(uploadedDoc)}
                          </p>
                        )}
                        {isDisabled && (
                          <p className="text-xs text-yellow-600 mt-1 flex items-center gap-1">
                            <AlertCircle size={12} />
                            Upload disabled - waiver applied
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {uploadedDoc ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handlePreview(uploadedDoc)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                            title="Preview PDF"
                          >
                            <Eye size={18} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveDocument(reqDoc.type)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                            title="Remove PDF"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      ) : (
                        <div className="relative">
                          <input
                            type="file"
                            ref={(el) => {
                              fileInputRefs.current[reqDoc.type] = el;
                            }}
                            onChange={(e) => handleFileSelect(e, reqDoc.type)}
                            accept=".pdf,application/pdf"
                            className="hidden"
                            id={`file-${reqDoc.type}`}
                            disabled={isUploading || isDisabled}
                          />
                          <label
                            htmlFor={`file-${reqDoc.type}`}
                            className={`px-4 py-2 text-sm font-medium rounded-lg transition flex items-center gap-2 ${
                              isUploading || isDisabled
                                ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                                : "bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                            }`}
                          >
                            {isUploading ? (
                              <>
                                <svg
                                  className="animate-spin h-4 w-4"
                                  viewBox="0 0 24 24"
                                >
                                  <circle
                                    className="opacity-25"
                                    cx="12"
                                    cy="12"
                                    r="10"
                                    stroke="currentColor"
                                    strokeWidth="4"
                                    fill="none"
                                  />
                                  <path
                                    className="opacity-75"
                                    fill="currentColor"
                                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                  />
                                </svg>
                                Uploading...
                              </>
                            ) : (
                              <>
                                <Upload size={16} />
                                {isDisabled ? "Upload Disabled" : "Upload"}
                              </>
                            )}
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Waiver Checkbox for Police Clearance */}

                  {employeeType === "Expat" && !isUploaded && (
                    <div className="mt-4 pt-4 border-t border-gray-200">
                      <label className="flex items-start gap-3 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={policeClearanceWaived}
                          onChange={handleWaiverChange}
                          className="mt-0.5 w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-2"
                        />
                        <div className="flex-1">
                          <span className="text-sm font-medium text-gray-700 group-hover:text-gray-900">
                            Request for Offer Letter if candidate does not have
                            a police clearance
                          </span>
                          <p className="text-xs text-gray-500 mt-1">
                            By checking this box, you confirm that the candidate
                            does not have a police clearance and request to
                            proceed with the offer letter. The police clearance
                            upload will be disabled.
                          </p>
                        </div>
                      </label>
                    </div>
                  )}
                </div>
              );
            }

            // Skip rendering if this is a PASSPORT_OR_NIC case handled above
            if (reqDoc.type === "PASSPORT_OR_NIC") {
              return null;
            }

            // Special multi-upload rendering for OTHER_DOCUMENT
            if (reqDoc.type === "OTHER_DOCUMENT") {
              const otherDocs = getOtherDocuments();
              const canAddMore = otherDocs.length < 5;

              return (
                <div
                  key={reqDoc.type}
                  className="border border-gray-200 rounded-lg p-4 space-y-3"
                >
                  {/* Header */}
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-gray-400 flex-shrink-0" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-medium text-gray-900">
                          Other Document
                        </h4>
                        <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
                          Optional
                        </span>
                        <span className="text-xs text-gray-400">
                          {otherDocs.length}/5 files
                        </span>
                      </div>
                      <p className="text-sm text-gray-500">
                        Any additional supporting document (PDF only) · max 5MB
                        each
                      </p>
                    </div>
                  </div>

                  {/* Uploaded other documents list */}
                  {otherDocs.length > 0 && (
                    <div className="space-y-2">
                      {otherDocs.map((doc) => (
                        <div
                          key={doc.fileUrl}
                          className="flex items-center justify-between bg-green-50 border border-green-200 rounded-lg px-3 py-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <CheckCircle className="h-4 w-4 text-green-500 flex-shrink-0" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">
                                {doc.notes || doc.fileName}
                              </p>
                              <p className="text-xs text-gray-400">
                                {formatFileSize(doc.fileSize)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handlePreview(doc)}
                              className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                              title="Preview"
                            >
                              <Eye size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveOtherDoc(doc.fileUrl)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                              title="Remove"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add new other document */}
                  {canAddMore && (
                    <div className="space-y-2 pt-2 border-t border-gray-100">
                      <select
                        value={otherDocName}
                        onChange={(e) => setOtherDocName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="">Select document type</option>
                        {OTHER_DOCUMENT_OPTIONS.common.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                        {employeeType === "Local" &&
                          OTHER_DOCUMENT_OPTIONS.local.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        {employeeType === "Expat" &&
                          OTHER_DOCUMENT_OPTIONS.expat.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                      </select>
                      <input
                        type="file"
                        ref={otherDocFileInputRef}
                        onChange={handleOtherDocAdd}
                        accept=".pdf,application/pdf"
                        className="hidden"
                        id="file-OTHER_DOCUMENT"
                        disabled={isUploading}
                      />
                      <label
                        htmlFor="file-OTHER_DOCUMENT"
                        className={`px-4 py-2 text-sm font-medium rounded-lg transition cursor-pointer inline-flex items-center gap-2 ${
                          isUploading
                            ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                            : "bg-blue-600 text-white hover:bg-blue-700"
                        }`}
                      >
                        <Upload size={16} />
                        {otherDocs.length === 0 ? "Upload" : "Add Another"}
                      </label>
                    </div>
                  )}

                  {!canAddMore && (
                    <p className="text-xs text-gray-500 pt-1">
                      Maximum 5 documents reached
                    </p>
                  )}
                </div>
              );
            }

            return (
              <div
                key={reqDoc.type}
                className={`border rounded-lg p-4 transition-colors ${
                  isUploaded
                    ? "border-green-200 bg-green-50"
                    : "border-gray-200 hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {isUploaded ? (
                      <div className="flex items-center gap-2">
                        <CheckCircle className="h-5 w-5 text-green-500" />
                        <FileText className="h-5 w-5 text-red-500" />
                      </div>
                    ) : (
                      <FileText className="h-5 w-5 text-gray-400" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-medium text-gray-900">
                          {reqDoc.label}
                        </h4>
                        {isOptional &&
                        !reqDoc.type.includes("POLICE_CLEARANCE") ? (
                          <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
                            Optional
                          </span>
                        ) : !isOptional && !isUploaded ? (
                          <span className="text-xs bg-red-100 text-red-800 px-2 py-1 rounded-full">
                            Required
                          </span>
                        ) : (
                          <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full">
                            Uploaded
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-500">
                        {reqDoc.description} · max{" "}
                        {getMaxFileSizeText(reqDoc.type)}
                      </p>
                      {uploadedDoc && (
                        <p className="text-xs text-gray-400 mt-1">
                          {formatFileSize(uploadedDoc.fileSize)} • Uploaded{" "}
                          {getUploadedDate(uploadedDoc)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {uploadedDoc ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handlePreview(uploadedDoc)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                          title="Preview PDF"
                        >
                          <Eye size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveDocument(reqDoc.type)}
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                          title="Remove PDF"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    ) : (
                      <div className="relative">
                        <input
                          type="file"
                          ref={(el) => {
                            fileInputRefs.current[reqDoc.type] = el;
                          }}
                          onChange={(e) => handleFileSelect(e, reqDoc.type)}
                          accept=".pdf,application/pdf"
                          className="hidden"
                          id={`file-${reqDoc.type}`}
                          disabled={isUploading}
                        />
                        <label
                          htmlFor={`file-${reqDoc.type}`}
                          className={`px-4 py-2 text-sm font-medium rounded-lg transition cursor-pointer flex items-center gap-2 ${
                            isUploading
                              ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                              : "bg-blue-600 text-white hover:bg-blue-700"
                          }`}
                        >
                          {isUploading ? (
                            <>
                              <svg
                                className="animate-spin h-4 w-4"
                                viewBox="0 0 24 24"
                              >
                                <circle
                                  className="opacity-25"
                                  cx="12"
                                  cy="12"
                                  r="10"
                                  stroke="currentColor"
                                  strokeWidth="4"
                                  fill="none"
                                />
                                <path
                                  className="opacity-75"
                                  fill="currentColor"
                                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                />
                              </svg>
                              Uploading...
                            </>
                          ) : (
                            <>
                              <Upload size={16} />
                              {isOptional ? "Upload" : "Upload"}
                            </>
                          )}
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
      </div>

      {/* Document Preview Modal */}
      {isPreviewOpen && selectedDocument && (
        <ModalPortal>
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden">
              <div className="flex items-center justify-between p-6 border-b border-gray-200">
                <div className="flex items-center gap-3">
                  {selectedDocument.documentType === "PROFILE_PHOTO" ? (
                    <Camera className="text-blue-500" size={24} />
                  ) : (
                    <FileText className="text-red-500" size={24} />
                  )}
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {selectedDocument.fileName}
                    </h3>
                    <p className="text-sm text-gray-500">
                      {selectedDocument.documentType === "PROFILE_PHOTO"
                        ? "Profile Photo"
                        : selectedDocument.documentType}{" "}
                      • {formatFileSize(selectedDocument.fileSize)} •{" "}
                      {selectedDocument.documentType === "PROFILE_PHOTO"
                        ? "Image"
                        : "PDF Document"}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      {familyMemberName ||
                        getRelationDisplayName(relationWithCandidate)}{" "}
                      • {employeeType} Employee
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedDocument.documentType === "PROFILE_PHOTO") {
                        handleProfilePhotoDownload();
                      } else {
                        handleDownload(selectedDocument);
                      }
                    }}
                    className="p-2 hover:bg-gray-100 rounded-lg transition"
                    title="Download"
                  >
                    <Download size={20} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPreviewOpen(false)}
                    className="p-2 hover:bg-gray-100 rounded-lg transition"
                    title="Close Preview"
                  >
                    <X size={24} />
                  </button>
                </div>
              </div>

              <div className="p-6 h-[70vh] overflow-auto flex items-center justify-center">
                {selectedDocument.documentType === "PROFILE_PHOTO" ? (
                  <img
                    src={selectedDocument.fileUrl}
                    alt="Profile Photo Preview"
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <iframe
                    src={selectedDocument.fileUrl}
                    className="w-full h-full border-0 rounded-lg"
                    title="PDF Document Preview"
                  />
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
};

export default DocumentUpload;
