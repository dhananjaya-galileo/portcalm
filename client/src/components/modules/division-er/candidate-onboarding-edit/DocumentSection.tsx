"use client";

import {
  useState,
  useRef,
  useEffect,
  forwardRef,
  useImperativeHandle,
} from "react";
import {
  FileText,
  Download,
  Eye,
  Upload,
  X,
  Check,
  AlertCircle,
  Loader2,
  Trash2,
  Image as ImageIcon,
  FileIcon as FilePdf,
  MoreVertical,
  Search,
  FolderOpen,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Progress } from "@/components/ui/progress";
import { formatDocumentTypeDisplay } from "@/utils/document-display";
import toast from "react-hot-toast";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL;

async function fetchDocumentBlob(
  endpoint: string,
): Promise<{ blob: Blob; fileName?: string }> {
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    credentials: "include",
  });
  if (!response.ok) throw new Error(`Request failed: ${response.statusText}`);
  const disposition = response.headers.get("Content-Disposition");
  const match = disposition?.match(/filename="?([^"]+)"?/);
  const fileName = match?.[1];
  const blob = await response.blob();
  return { blob, fileName };
}

// API functions
import {
  getCandidateDocuments,
  uploadCandidateDocument,
  updateCandidateDocument,
} from "@/api/onboarding-division";

interface Document {
  id: string;
  documentType: string;
  fileName: string;
  fileKey: string;
  fileSize: number;
  mimeType: string | null;
  uploadedAt: string;
  isApproved: boolean;
  notes: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  fileUrl: string;
  isPending?: boolean;
}

type PendingDocumentChange =
  | {
      type: "upload";
      file: File;
      documentType: string;
    }
  | {
      type: "replace";
      file: File;
      documentType: string;
      documentId: string;
    }
  | {
      type: "conflict_replace";
      file: File;
      documentType: string;
      conflictingDocumentId: string;
    };

export type DocumentSectionHandle = {
  commitPendingUploads: () => Promise<void>;
  hasPendingUploads: () => boolean;
};

interface DocumentSectionProps {
  candidateId: string;
  candidateName: string;
  initialDocuments?: Document[];
  onDocumentChange?: () => void;
  deferUpload?: boolean;
  onPendingChange?: (hasPending: boolean) => void;
  onDocumentCountChange?: (count: number) => void;
  allowUpload?: boolean;
  /** False for local candidates — they upload Police Clearance themselves after offer letter acceptance */
  allowPoliceClearanceUpload?: boolean;
}

// Document types created during createCandidate — only these are replaceable
const REPLACEABLE_DOCUMENT_TYPES = new Set([
  "POL-CLEAR",
  "PASSPORT",
  "PASSPORT-PAGES",
  "NIC",
  "CV",
  "MARRIAGE-CERT",
  "BIRTH-CERT",
  "AFFIDAVIT",
  "PROFILE-PHOTO",
  "CENTRAL-EMP-SIGN",
  "EC",
  "GRAMA-REPORT",
  "OD",
]);

// Document types - only 4 types
const DOCUMENT_TYPES = [
  {
    value: "PROFILE-PHOTO",
    label: "Profile Photo",
    required: true,
    accept: "image/jpeg,image/jpg",
  },
  {
    value: "NIC",
    label: "NIC",
    required: true,
    accept: ".pdf",
    mutuallyExclusive: "PASSPORT",
  },
  {
    value: "PASSPORT",
    label: "Passport",
    required: false,
    accept: ".pdf",
    mutuallyExclusive: "NIC",
  },
  { value: "CV", label: "CV/Resume", required: true, accept: ".pdf" },
  {
    value: "POL-CLEAR",
    label: "Police Clearance",
    required: false,
    accept: ".pdf",
  },
  {
    value: "OD",
    label: "Other Document",
    required: false,
    accept: ".pdf",
  },
];

// Get icon based on file type and document type
const getFileIcon = (fileName: string, documentType: string) => {
  const extension = fileName.split(".").pop()?.toLowerCase();

  if (documentType === "PROFILE-PHOTO") {
    return <ImageIcon className="h-5 w-5 text-purple-600" />;
  }

  if (extension === "pdf") {
    return <FilePdf className="h-5 w-5 text-red-600" />;
  }

  return <FileText className="h-5 w-5 text-blue-600" />;
};

// Format file size
const formatFileSize = (bytes?: number) => {
  if (!bytes) return "N/A";
  const sizes = ["Bytes", "KB", "MB", "GB"];
  if (bytes === 0) return "0 Byte";
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return Math.round(bytes / Math.pow(1024, i)) + " " + sizes[i];
};

// Format date
const formatDate = (dateString?: string) => {
  if (!dateString) return "N/A";
  try {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return dateString;
  }
};

const DocumentSection = forwardRef<DocumentSectionHandle, DocumentSectionProps>(
  function DocumentSection(
    {
      candidateId,
      candidateName,
      initialDocuments = [],
      onDocumentChange,
      deferUpload = false,
      onPendingChange,
      onDocumentCountChange,
      allowUpload = true,
      allowPoliceClearanceUpload = true,
    },
    ref,
  ) {
  const [documents, setDocuments] = useState<Document[]>(initialDocuments);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [replaceDialogOpen, setReplaceDialogOpen] = useState(false);
  const [nicPassportConflictDialog, setNicPassportConflictDialog] =
    useState(false);
  const [documentToReplace, setDocumentToReplace] = useState<Document | null>(
    null,
  );
  const [conflictingDocument, setConflictingDocument] =
    useState<Document | null>(null);
  const [newDocumentType, setNewDocumentType] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedDocumentType, setSelectedDocumentType] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [replaceMode, setReplaceMode] = useState(false);
  const [odCustomName, setOdCustomName] = useState("");
  const [pendingChanges, setPendingChanges] = useState<PendingDocumentChange[]>(
    [],
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  const stageDocumentChange = (change: PendingDocumentChange) => {
    const pendingDoc: Document = {
      id: `pending-${Date.now()}`,
      documentType: change.documentType,
      fileName: change.file.name,
      fileKey: "",
      fileSize: change.file.size,
      mimeType: change.file.type || null,
      uploadedAt: new Date().toISOString(),
      isApproved: false,
      notes: null,
      approvedBy: null,
      approvedAt: null,
      fileUrl: "",
      isPending: true,
    };

    setDocuments((prev) => {
      if (change.type === "upload") {
        return [...prev, pendingDoc];
      } else if (change.type === "replace") {
        return prev.map((d) =>
          d.id === change.documentId
            ? { ...d, fileName: change.file.name, fileSize: change.file.size, isPending: true }
            : d,
        );
      } else {
        // conflict_replace: swap out the conflicting document
        return [
          ...prev.filter((d) => d.id !== change.conflictingDocumentId),
          pendingDoc,
        ];
      }
    });

    setPendingChanges((prev) => [...prev, change]);

    toast("Document added — click Save Changes to upload to the server.", {
      duration: 6000,
      icon: "💾",
      style: {
        background: "#fef3c7",
        color: "#92400e",
        border: "1px solid #f59e0b",
      },
    });
  };

  const commitPendingUploads = async () => {
    if (pendingChanges.length === 0) return;

    for (const change of pendingChanges) {
      const formData = new FormData();
      formData.append("file", change.file);

      if (change.type === "upload") {
        await uploadCandidateDocument(
          candidateId,
          formData,
          change.documentType,
        );
      } else if (change.type === "replace") {
        await updateCandidateDocument(
          candidateId,
          change.documentId,
          formData,
          change.documentType,
        );
      } else {
        await updateCandidateDocument(
          candidateId,
          change.conflictingDocumentId,
          formData,
          change.documentType,
        );
      }
    }

    setPendingChanges([]);
    onPendingChange?.(false);
    await fetchDocuments();
  };

  useImperativeHandle(
    ref,
    () => ({
      commitPendingUploads,
      hasPendingUploads: () => pendingChanges.length > 0,
    }),
    [pendingChanges, candidateId],
  );

  useEffect(() => {
    onDocumentCountChange?.(documents.length);
  }, [documents.length, onDocumentCountChange]);

  useEffect(() => {
    onPendingChange?.(pendingChanges.length > 0);
  }, [pendingChanges.length]);

  // Fetch documents on mount
  useEffect(() => {
    fetchDocuments();
  }, [candidateId]);

  // Update documents when initialDocuments change
  useEffect(() => {
    if (initialDocuments.length > 0) {
      setDocuments(initialDocuments);
    }
  }, [initialDocuments]);

  const fetchDocuments = async () => {
    setLoading(true);
    try {
      const response = await getCandidateDocuments(candidateId);
      // console.log("Documents fetched:", response);

      const docs = response?.data?.documents ?? response?.documents ?? [];

      setDocuments(Array.isArray(docs) ? docs : []);
    } catch (error) {
      // console.error("Failed to fetch documents:", error);
      toast.error("Failed to load documents");
    } finally {
      setLoading(false);
    }
  };

  // Check document availability
  const hasNic = documents.some((d) => d.documentType === "NIC");
  const hasPassport = documents.some((d) => d.documentType === "PASSPORT");
  const hasProfilePhoto = documents.some(
    (d) => d.documentType === "PROFILE-PHOTO",
  );
  const hasCv = documents.some((d) => d.documentType === "CV");
  const hasPoliceClearance = documents.some(
    (d) => d.documentType === "POL-CLEAR",
  );
  const otherDocumentCount = documents.filter((d) => d.documentType === "OD").length;

  // Get document by type
  const getDocumentByType = (type: string) => {
    return documents.find((d) => d.documentType === type);
  };

  // Get available document types for upload
  const getAvailableDocumentTypes = () => {
    const available = [];

    // Profile Photo
    if (!hasProfilePhoto) {
      available.push(DOCUMENT_TYPES[0]);
    }

    // NIC/Passport - mutually exclusive
    if (!hasNic && !hasPassport) {
      available.push(DOCUMENT_TYPES[1]); // NIC
      available.push(DOCUMENT_TYPES[2]); // Passport
    }

    // CV
    if (!hasCv) {
      available.push(DOCUMENT_TYPES[3]);
    }

    // Police Clearance - optional
    if (!hasPoliceClearance && allowPoliceClearanceUpload) {
      available.push(DOCUMENT_TYPES[4]);
    }

    // Other Document - optional, up to 5
    if (otherDocumentCount < 5) {
      available.push(DOCUMENT_TYPES[5]);
    }

    return available;
  };

  // Get accept attribute based on document type
  const getAcceptAttribute = (docType: string) => {
    const type = DOCUMENT_TYPES.find((t) => t.value === docType);
    return type?.accept || ".pdf,.jpg,.jpeg";
  };

  // Filter documents based on search
  const filteredDocuments = documents.filter((doc) => {
    return (
      doc.fileName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.documentType.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  // Handle file selection
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file size
    if (selectedDocumentType === "PROFILE-PHOTO") {
      if (file.size > 500 * 1024) {
        setUploadError("Profile photo must be less than 500KB");
        return;
      }
    } else if (selectedDocumentType === "PASSPORT-PAGES") {
      // Allow 20MB for passport pages
      if (file.size > 20 * 1024 * 1024) {
        setUploadError("Passport pages file size must be less than 20MB");
        return;
      }
    } else if (file.size > 5 * 1024 * 1024) {
      setUploadError("File size must be less than 5MB");
      return;
    }

    // Validate file type based on selected document type
    if (selectedDocumentType === "PROFILE-PHOTO") {
      if (!file.type.startsWith("image/")) {
        setUploadError("Profile photo must be an image file (JPG, JPEG)");
        return;
      }
      if (!file.type.match(/jpeg|jpg/i)) {
        setUploadError("Profile photo must be JPG or JPEG format");
        return;
      }
    } else {
      if (file.type !== "application/pdf") {
        setUploadError(
          `${selectedDocumentType === "NIC"
            ? "NIC"
            : selectedDocumentType === "PASSPORT"
              ? "Passport"
              : selectedDocumentType === "CV"
                ? "CV"
                : "Document"
          } must be a PDF file`,
        );
        return;
      }
    }

    setSelectedFile(file);
    setUploadError(null);
  };

  // Handle upload with NIC/Passport conflict check
  const handleUploadClick = async () => {
    if (!selectedFile || !selectedDocumentType) {
      setUploadError("Please select a file and document type");
      return;
    }

    // Check for NIC/Passport conflict
    if (
      (selectedDocumentType === "NIC" && hasPassport) ||
      (selectedDocumentType === "PASSPORT" && hasNic)
    ) {
      const conflictingDoc =
        selectedDocumentType === "NIC"
          ? getDocumentByType("PASSPORT")
          : getDocumentByType("NIC");

      if (conflictingDoc) {
        setConflictingDocument(conflictingDoc);
        setNewDocumentType(selectedDocumentType);
        setNicPassportConflictDialog(true);
        return;
      }
    }

    // No conflict, proceed with upload
    await performUpload();
  };

  // Handle conflict resolution - delete existing and upload new
  const handleConflictResolution = async () => {
    if (!conflictingDocument || !selectedFile) return;

    if (deferUpload) {
      setNicPassportConflictDialog(false);
      stageDocumentChange({
        type: "conflict_replace",
        file: selectedFile,
        documentType: newDocumentType,
        conflictingDocumentId: conflictingDocument.id,
      });
      setUploadDialogOpen(false);
      resetUploadForm();
      setConflictingDocument(null);
      setNewDocumentType("");
      onDocumentChange?.();
      return;
    }

    setNicPassportConflictDialog(false);
    setUploading(true);
    setUploadProgress(0);

    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 90) {
          clearInterval(interval);
          return 90;
        }
        return prev + 10;
      });
    }, 200);

    try {
      // Note: Since there's no delete API, we'll handle this by replacing
      // The backend should handle replacing the document
      const formData = new FormData();
      formData.append("file", selectedFile!);

      // Use update API to replace the conflicting document
      const response = await updateCandidateDocument(
        candidateId,
        conflictingDocument.id,
        formData,
        newDocumentType,
      );
      // console.log("Update response:", response);

      // Refresh documents
      await fetchDocuments();

      clearInterval(interval);
      setUploadProgress(100);
      toast.success(
        `${newDocumentType === "NIC" ? "NIC" : "Passport"} uploaded successfully`,
      );
      setUploadDialogOpen(false);
      resetUploadForm();

      if (onDocumentChange) {
        onDocumentChange();
      }
    } catch (error) {
      // console.error("Upload error:", error);
      clearInterval(interval);
      setUploadError("Failed to process document. Please try again.");
      toast.error("Upload failed");
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setConflictingDocument(null);
      setNewDocumentType("");
    }
  };

  // Perform actual upload
  const performUpload = async () => {
    if (!selectedFile || !selectedDocumentType) return;

    // For OD with a custom name, rename the file so the backend stores the label
    // Use globalThis.File to avoid collision with the lucide-react "File" icon import
    const fileForUpload =
      selectedDocumentType === "OD" && odCustomName.trim()
        ? new File(
            [selectedFile],
            odCustomName.trim().replace(/[\\/]+/g, "-") +
              (selectedFile.name.includes(".")
                ? "." + selectedFile.name.split(".").pop()
                : ".pdf"),
            { type: selectedFile.type },
          )
        : selectedFile;

    if (deferUpload) {
      if (replaceMode && documentToReplace) {
        stageDocumentChange({
          type: "replace",
          file: fileForUpload,
          documentType: selectedDocumentType,
          documentId: documentToReplace.id,
        });
      } else {
        stageDocumentChange({
          type: "upload",
          file: fileForUpload,
          documentType: selectedDocumentType,
        });
      }

      setUploadDialogOpen(false);
      setReplaceDialogOpen(false);
      resetUploadForm();
      setReplaceMode(false);
      setDocumentToReplace(null);
      onDocumentChange?.();
      return;
    }

    setUploading(true);
    setUploadProgress(0);

    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 90) {
          clearInterval(interval);
          return 90;
        }
        return prev + 10;
      });
    }, 200);

    try {
      const formData = new FormData();
      formData.append("file", fileForUpload);

      if (replaceMode && documentToReplace) {
        // Update existing document
        const response = await updateCandidateDocument(
          candidateId,
          documentToReplace.id,
          formData,
          selectedDocumentType,
        );
        // console.log("Update response:", response);
        toast.success("Document replaced successfully");
      } else {
        // Upload new document
        const response = await uploadCandidateDocument(
          candidateId,
          formData,
          selectedDocumentType,
        );
        // console.log("Upload response:", response);
        toast.success("Document uploaded successfully");
      }

      // Refresh documents
      await fetchDocuments();

      clearInterval(interval);
      setUploadProgress(100);
      setUploadDialogOpen(false);
      setReplaceDialogOpen(false);
      resetUploadForm();
      setReplaceMode(false);
      setDocumentToReplace(null);

      if (onDocumentChange) {
        onDocumentChange();
      }
    } catch (error) {
      console.error("Upload error:", error);
      clearInterval(interval);
      setUploadError(
        `Failed to ${replaceMode ? "replace" : "upload"} document. Please try again.`,
      );
      toast.error(`${replaceMode ? "Replace" : "Upload"} failed`);
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  // Reset upload form
  const resetUploadForm = () => {
    setSelectedFile(null);
    setSelectedDocumentType("");
    setUploadError(null);
    setOdCustomName("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleUploadDialogOpenChange = (open: boolean) => {
    setUploadDialogOpen(open);
    if (!open) {
      resetUploadForm();
    }
  };

  const handleReplaceDialogOpenChange = (open: boolean) => {
    setReplaceDialogOpen(open);
    if (!open) {
      setDocumentToReplace(null);
      resetUploadForm();
      setReplaceMode(false);
    }
  };

  // Handle view
  const handleView = async (doc: Document) => {
    try {
      const { blob } = await fetchDocumentBlob(
        `/file/view?key=${encodeURIComponent(doc.fileKey)}`,
      );
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      // Revoke after a short delay to allow the tab to load
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      toast.error("Failed to view document");
    }
  };

  // Handle download
  const handleDownload = async (doc: Document) => {
    try {
      const { blob, fileName } = await fetchDocumentBlob(
        `/file/download?key=${encodeURIComponent(doc.fileKey)}`,
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName || doc.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Download started");
    } catch {
      toast.error("Failed to download document");
    }
  };

  // Handle replace
  const handleReplace = (doc: Document) => {
    setDocumentToReplace(doc);
    setSelectedDocumentType(doc.documentType);
    setReplaceMode(true);
    setReplaceDialogOpen(true);
  };

  // Handle new upload
  const handleNewUpload = () => {
    setReplaceMode(false);
    setDocumentToReplace(null);
    setSelectedDocumentType("");
    setUploadDialogOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header with search and upload */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            Documents & Files
          </h3>
          <p className="text-gray-600 text-sm">
            Manage candidate documents and attachments
          </p>
        </div>

        {allowUpload && (
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <Button
              type="button"
              onClick={handleNewUpload}
              className="gap-2 "
              variant="outline"
            >
              <Upload className="h-4 w-4" />
              Upload New Document
            </Button>
          </div>
        )}
      </div>

      {/* Documents Grid */}
      {loading ? (
        <div className="flex justify-center items-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div className="text-center py-12 border-2 border-dashed border-gray-300 rounded-lg">
          <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <FolderOpen className="h-8 w-8 text-gray-400" />
          </div>
          <h4 className="font-medium text-gray-900 mb-2">
            {searchTerm ? "No matching documents" : "No documents uploaded"}
          </h4>
          <p className="text-gray-600 text-sm mb-4">
            {searchTerm
              ? "Try adjusting your search terms"
              : "Upload documents to keep candidate records organized"}
          </p>
          {searchTerm && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setSearchTerm("")}
            >
              Clear search
            </Button>
          )}
          {!searchTerm && allowUpload && (
            <Button type="button" onClick={handleNewUpload} className="gap-2">
              <Upload className="h-4 w-4" />
              Upload First Document
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDocuments.map((doc) => (
            <div
              key={doc.id}
              className={`border rounded-lg p-4 transition-shadow bg-white ${
                doc.isPending
                  ? "border-amber-400 bg-amber-50"
                  : "hover:shadow-md"
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className={`p-2 rounded-lg flex-shrink-0 ${doc.isPending ? "bg-amber-100" : "bg-gray-50"}`}>
                    {getFileIcon(doc.fileName, doc.documentType)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 truncate">
                      {formatDocumentTypeDisplay(doc.documentType, {
                        candidateName,
                        fileName: doc.fileName,
                      })}
                    </p>
                    <p className="text-xs text-gray-500 truncate" title={doc.fileName}>
                      {doc.fileName.includes(".")
                        ? doc.fileName
                        : formatDocumentTypeDisplay(doc.documentType)}
                    </p>
                    {doc.isPending && (
                      <Badge className="mt-1 bg-amber-100 text-amber-700 border border-amber-300 text-xs px-1.5 py-0">
                        Pending save
                      </Badge>
                    )}
                  </div>
                </div>

                {doc.isPending ? (
                  <div className="h-8 w-8 flex-shrink-0 flex items-center justify-center">
                    <Loader2 className="h-4 w-4 text-amber-500 animate-spin" />
                  </div>
                ) : (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 flex-shrink-0"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {doc.fileKey && (
                        <DropdownMenuItem onClick={() => handleView(doc)}>
                          <Eye className="h-4 w-4 mr-2" />
                          View
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onClick={() => handleDownload(doc)}>
                        <Download className="h-4 w-4 mr-2" />
                        Download
                      </DropdownMenuItem>

                      {allowUpload &&
                        REPLACEABLE_DOCUMENT_TYPES.has(doc.documentType) &&
                        (allowPoliceClearanceUpload ||
                          doc.documentType !== "POL-CLEAR") && (
                          <DropdownMenuItem onClick={() => handleReplace(doc)}>
                            <RefreshCw className="h-4 w-4 mr-2" />
                            Replace
                          </DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-500">Size</span>
                  <span className="font-medium">
                    {formatFileSize(doc.fileSize)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-500">Uploaded</span>
                  <span className="font-medium">
                    {doc.isPending ? "Pending" : formatDate(doc.uploadedAt)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload Dialog */}
      <Dialog open={uploadDialogOpen} onOpenChange={handleUploadDialogOpenChange}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Upload New Document</DialogTitle>
            <DialogDescription>
              Upload a new document for this candidate.
              {selectedDocumentType === "PROFILE-PHOTO"
                ? " Profile photo must be JPG or JPEG format. (Max 500KB)"
                : selectedDocumentType === "PASSPORT-PAGES"
                  ? " Passport pages must be PDF format. (Max 20MB)"
                  : " All other documents must be PDF format. (Max 5MB)"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Document Type Selection */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                Document Type *
              </label>
              <select
                value={selectedDocumentType}
                onChange={(e) => {
                  setSelectedDocumentType(e.target.value);
                  setSelectedFile(null);
                  setUploadError(null);
                }}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white"
              >
                <option value="">Select document type</option>
                {getAvailableDocumentTypes().map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label} {type.required ? "(Required)" : "(Optional)"}
                  </option>
                ))}
              </select>

              {/* Show hint for NIC/Passport */}
              {(selectedDocumentType === "NIC" ||
                selectedDocumentType === "PASSPORT") && (
                  <p className="text-xs text-amber-600 mt-1">
                    {selectedDocumentType === "NIC" && hasPassport
                      ? "Uploading NIC will replace the existing Passport"
                      : selectedDocumentType === "PASSPORT" && hasNic
                        ? "Uploading Passport will replace the existing NIC"
                        : ""}
                  </p>
                )}
            </div>

            {/* Document name input for Other Document */}
            {selectedDocumentType === "OD" && (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">
                  Document Name
                  <span className="text-gray-400 font-normal ml-1">(optional)</span>
                </label>
                <Input
                  type="text"
                  value={odCustomName}
                  onChange={(e) => setOdCustomName(e.target.value)}
                  placeholder="e.g. Employment Contract, Bank Statement..."
                  className="w-full"
                />
                <p className="text-xs text-gray-500">
                  {otherDocumentCount}/5 Other Documents uploaded
                </p>
              </div>
            )}

            {/* File Upload */}
            {selectedDocumentType && (
              <div className="space-y-2 ">
                <label className="block text-sm font-medium text-gray-700">
                  File *
                </label>
                <div
                  className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-blue-500 transition ${selectedFile
                      ? "border-green-500 bg-green-50"
                      : "border-gray-300"
                    }`}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                    className="hidden"
                    accept={getAcceptAttribute(selectedDocumentType)}
                  />

                  {selectedFile ? (
                    <div className="space-y-2">
                      <Check className="h-8 w-8 text-green-600 mx-auto" />
                      <p className="font-medium text-gray-900 truncate max-w-full">
                        {selectedFile.name}
                      </p>
                      <p className="text-sm text-gray-500">
                        {formatFileSize(selectedFile.size)}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Upload className="h-8 w-8 text-gray-400 mx-auto" />
                      <p className="font-medium text-gray-900">
                        Click to upload or drag and drop
                      </p>
                      <p className="text-sm text-gray-500">
                        {selectedDocumentType === "PROFILE-PHOTO"
                          ? "JPG, JPEG only (max 500KB)"
                          : selectedDocumentType === "PASSPORT-PAGES"
                            ? "PDF only (max 20MB)"
                            : "PDF only (max 5MB)"}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Upload Progress */}
            {uploading && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Uploading...</span>
                  <span className="font-medium">{uploadProgress}%</span>
                </div>
                <Progress value={uploadProgress} className="h-2" />
              </div>
            )}

            {/* Error Message */}
            {uploadError && (
              <div className="flex items-center gap-2 p-3 bg-red-50 text-red-600 rounded-lg">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <p className="text-sm">{uploadError}</p>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setUploadDialogOpen(false);
                resetUploadForm();
              }}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleUploadClick}
              disabled={!selectedFile || !selectedDocumentType || uploading}
              className="gap-2"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Upload
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Replace Document Dialog */}
      <Dialog
        open={replaceDialogOpen}
        onOpenChange={handleReplaceDialogOpenChange}
      >
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Replace Document</DialogTitle>
            <DialogDescription>
              Replace the existing document with a new version. The old version
              will be removed.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4 ">
            {/* Current Document Info */}
            {documentToReplace && (
              <div className="p-3 bg-blue-50 rounded-lg">
                <p className="text-sm font-medium text-blue-700">Replacing:</p>
                <p className="text-sm text-blue-600 truncate">
                  {documentToReplace.fileName}
                </p>
              </div>
            )}

            {/* Document name input — only for OD replace */}
            {documentToReplace?.documentType === "OD" && (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">
                  Document Name
                  <span className="text-gray-400 font-normal ml-1">(optional)</span>
                </label>
                <Input
                  type="text"
                  value={odCustomName}
                  onChange={(e) => setOdCustomName(e.target.value)}
                  placeholder="e.g. Employment Contract, Bank Statement..."
                  className="w-full"
                />
              </div>
            )}

            {/* File Upload */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                New File *
              </label>
              <div
                className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-blue-500 transition ${selectedFile
                    ? "border-green-500 bg-green-50"
                    : "border-gray-300"
                  }`}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  className="hidden"
                  accept={
                    documentToReplace?.documentType === "PROFILE-PHOTO"
                      ? "image/jpeg,image/jpg"
                      : ".pdf"
                  }
                />

                {selectedFile ? (
                  <div className="space-y-2">
                    <Check className="h-8 w-8 text-green-600 mx-auto" />
                    <p className="font-medium text-gray-900 truncate max-w-full">
                      {selectedFile.name}
                    </p>
                    <p className="text-sm text-gray-500">
                      {formatFileSize(selectedFile.size)}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Upload className="h-8 w-8 text-gray-400 mx-auto" />
                    <p className="font-medium text-gray-900">
                      Click to select new file
                    </p>
                    <p className="text-sm text-gray-500">
                      {documentToReplace?.documentType === "PROFILE-PHOTO"
                        ? "JPG, JPEG only (max 500KB)"
                        : documentToReplace?.documentType === "PASSPORT-PAGES"
                          ? "PDF only (max 20MB)"
                          : "PDF only (max 5MB)"}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Upload Progress */}
            {uploading && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Replacing...</span>
                  <span className="font-medium">{uploadProgress}%</span>
                </div>
                <Progress value={uploadProgress} className="h-2" />
              </div>
            )}

            {/* Error Message */}
            {uploadError && (
              <div className="flex items-center gap-2 p-3 bg-red-50 text-red-600 rounded-lg">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <p className="text-sm">{uploadError}</p>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setReplaceDialogOpen(false);
                setDocumentToReplace(null);
                resetUploadForm();
                setReplaceMode(false);
              }}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={performUpload}
              disabled={!selectedFile || uploading}
              className="gap-2"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Replacing...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4" />
                  Replace
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* NIC/Passport Conflict Dialog */}
      <AlertDialog
        open={nicPassportConflictDialog}
        onOpenChange={setNicPassportConflictDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace Existing Document?</AlertDialogTitle>
            <AlertDialogDescription>
              You already have a{" "}
              {conflictingDocument?.documentType === "NIC" ? "NIC" : "Passport"}{" "}
              uploaded. Uploading a{" "}
              {newDocumentType === "NIC" ? "NIC" : "Passport"} will replace the
              existing{" "}
              {conflictingDocument?.documentType === "NIC" ? "NIC" : "Passport"}
              . Do you want to proceed?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setNicPassportConflictDialog(false);
                setConflictingDocument(null);
                setNewDocumentType("");
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              type="button"
              onClick={(event) => {
                event.preventDefault();
                void handleConflictResolution();
              }}
              className="bg-blue-600 hover:bg-blue-700"
            >
              Replace
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
  },
);

export default DocumentSection;
