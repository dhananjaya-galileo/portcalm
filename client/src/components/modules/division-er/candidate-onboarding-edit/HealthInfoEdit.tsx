"use client";

import { UseFormRegister, FieldErrors, Controller } from "react-hook-form";
import type { Candidate } from "@/types/candidate";
import { AlertCircle, Upload, FileText, CheckCircle, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface HealthInfoEditProps {
  register: UseFormRegister<any>;
  errors: FieldErrors<Candidate>;
  control: any;
  watch: any;
  setValue?: any;
  candidate?: Candidate | null;
  tbCertFile?: File | null;
  hivCertFile?: File | null;
  onTbCertChange?: (file: File | null) => void;
  onHivCertChange?: (file: File | null) => void;
  tbHivAcknowledged?: boolean;
  onTbHivAcknowledgeChange?: (checked: boolean) => void;
}

const formatFileSize = (bytes: number) => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

const isPDF = (file: File) =>
  file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

export default function HealthInfoEdit({
  register,
  errors,
  control,
  watch,
  setValue,
  candidate,
  tbCertFile,
  hivCertFile,
  onTbCertChange,
  onHivCertChange,
  tbHivAcknowledged = false,
  onTbHivAcknowledgeChange,
}: HealthInfoEditProps) {
  const physicalDisability = watch("physicalDisability");
  const majorIllnesses = watch("majorIllnesses");

  const tbInputRef = useRef<HTMLInputElement | null>(null);
  const hivInputRef = useRef<HTMLInputElement | null>(null);
  const [tbError, setTbError] = useState("");
  const [hivError, setHivError] = useState("");

  useEffect(() => {
    if (physicalDisability === "No") {
      setValue?.("physicalDisabilityDetails", "");
    }
  }, [physicalDisability, setValue]);

  useEffect(() => {
    if (majorIllnesses === "No") {
      setValue?.("majorIllnessDetails", "");
    }
  }, [majorIllnesses, setValue]);

  const handleCertUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "tb" | "hiv",
  ) => {
    const file = e.target.files?.[0];
    const setError = type === "tb" ? setTbError : setHivError;
    const onChange = type === "tb" ? onTbCertChange : onHivCertChange;
    const inputRef = type === "tb" ? tbInputRef : hivInputRef;

    if (!file) return;
    if (!isPDF(file)) {
      setError("Only PDF files are allowed.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("File must be less than 5MB.");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setError("");
    onChange?.(file);
  };

  const handleRemoveCert = (type: "tb" | "hiv") => {
    const onChange = type === "tb" ? onTbCertChange : onHivCertChange;
    const inputRef = type === "tb" ? tbInputRef : hivInputRef;
    onChange?.(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const renderCertUpload = (
    type: "tb" | "hiv",
    label: string,
    certFile: File | null | undefined,
    error: string,
  ) => {
    const isUploaded = !!certFile;
    const inputId = `edit-cert-${type}`;
    const inputRef = type === "tb" ? tbInputRef : hivInputRef;

    return (
      <div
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
                <h4 className="font-medium text-gray-900">{label}</h4>
                <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
                  Optional
                </span>
              </div>
              <p className="text-sm text-gray-500">
                Medical certificate from home country (PDF only, max 5MB)
              </p>
              {isUploaded && certFile && (
                <p className="text-xs text-gray-400 mt-1">
                  {certFile.name} &bull; {formatFileSize(certFile.size)}
                </p>
              )}
              {error && (
                <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle size={12} />
                  {error}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isUploaded ? (
              <button
                type="button"
                onClick={() => handleRemoveCert(type)}
                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                title={`Remove ${label}`}
              >
                <X size={18} />
              </button>
            ) : (
              <>
                <input
                  type="file"
                  ref={inputRef}
                  id={inputId}
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => handleCertUpload(e, type)}
                />
                <label
                  htmlFor={inputId}
                  className="px-4 py-2 text-sm font-medium rounded-lg transition cursor-pointer flex items-center gap-2 bg-blue-600 text-white hover:bg-blue-700"
                >
                  <Upload size={16} />
                  Upload
                </label>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-6">
        {/* ================= PHYSICAL DISABILITY ================= */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Physical Disability <span className="text-gray-700">*</span>
          </label>

          <Controller
            name="physicalDisability"
            control={control}
            render={({ field, fieldState }) => (
              <>
                <div className="flex gap-4">
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="radio"
                      value="No"
                      checked={field.value === "No"}
                      onChange={() => field.onChange("No")}
                      className="h-4 w-4 text-blue-600"
                    />
                    <span>No</span>
                  </label>

                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="radio"
                      value="Yes"
                      checked={field.value === "Yes"}
                      onChange={() => field.onChange("Yes")}
                      className="h-4 w-4 text-blue-600"
                    />
                    <span>Yes</span>
                  </label>
                </div>

                {fieldState.error && (
                  <p className="text-red-500 text-sm mt-1 flex items-center gap-1">
                    <AlertCircle className="h-4 w-4" />
                    {fieldState.error.message}
                  </p>
                )}
              </>
            )}
          />
        </div>

        {/* Disability Details */}
        {physicalDisability === "Yes" && (
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Disability Details <span className="text-gray-700">*</span>
            </label>

            <input
              {...register("physicalDisabilityDetails", {
                required:
                  physicalDisability === "Yes"
                    ? "Disability details are required"
                    : false,
              })}
              className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 transition ${
                errors.physicalDisabilityDetails
                  ? "border-red-500"
                  : "border-gray-300"
              }`}
              placeholder="Please specify the nature of disability"
            />

            {errors.physicalDisabilityDetails && (
              <p className="text-red-500 text-sm mt-1 flex items-center gap-1">
                <AlertCircle className="h-4 w-4" />
                {errors.physicalDisabilityDetails.message as string}
              </p>
            )}
          </div>
        )}

        {/* ================= MAJOR ILLNESSES ================= */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Major Illnesses <span className="text-gray-700">*</span>
          </label>

          <Controller
            name="majorIllnesses"
            control={control}
            render={({ field, fieldState }) => (
              <>
                <div className="flex gap-4">
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="radio"
                      value="No"
                      checked={field.value === "No"}
                      onChange={() => field.onChange("No")}
                      className="h-4 w-4 text-blue-600"
                    />
                    <span>No</span>
                  </label>

                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="radio"
                      value="Yes"
                      checked={field.value === "Yes"}
                      onChange={() => field.onChange("Yes")}
                      className="h-4 w-4 text-blue-600"
                    />
                    <span>Yes</span>
                  </label>
                </div>

                {fieldState.error && (
                  <p className="text-red-500 text-sm mt-1 flex items-center gap-1">
                    <AlertCircle className="h-4 w-4" />
                    {fieldState.error.message}
                  </p>
                )}
              </>
            )}
          />
        </div>

        {/* Illness Details */}
        {majorIllnesses === "Yes" && (
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Illness Details <span className="text-gray-700">*</span>
            </label>

            <input
              {...register("majorIllnessDetails", {
                required:
                  majorIllnesses === "Yes"
                    ? "Illness details are required"
                    : false,
              })}
              className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 transition ${
                errors.majorIllnessDetails
                  ? "border-red-500"
                  : "border-gray-300"
              }`}
              placeholder="Please specify the illness"
            />

            {errors.majorIllnessDetails && (
              <p className="text-red-500 text-sm mt-1 flex items-center gap-1">
                <AlertCircle className="h-4 w-4" />
                {errors.majorIllnessDetails.message as string}
              </p>
            )}
          </div>
        )}
      </div>

      {/* TB & HIV Certificate Upload Section — Expats only */}
      {candidate?.isExpat && (
        <div className="space-y-4 pt-2">
          <div>
            <h4 className="font-semibold text-gray-800 mb-1">
              TB &amp; HIV Medical Certificates
            </h4>
            <p className="text-sm text-gray-500 mb-3">
              Upload TB and/or HIV medical certificates completed in the
              candidate&apos;s home country (PDF only, optional).
            </p>
          </div>

          {renderCertUpload("tb", "TB (Tuberculosis) Certificate", tbCertFile, tbError)}
          {renderCertUpload("hiv", "HIV Certificate", hivCertFile, hivError)}
        </div>
      )}

      {/* TB & HIV Acknowledgement — Expats only */}
      {candidate?.isExpat && (
        <div
          className={`p-4 rounded-lg border ${
            tbHivAcknowledged
              ? "bg-green-50 border-green-200"
              : "bg-white border-orange-200"
          }`}
        >
          <label className="flex items-start gap-3 cursor-pointer group">
            <input
              type="checkbox"
              checked={tbHivAcknowledged}
              onChange={(e) => onTbHivAcknowledgeChange?.(e.target.checked)}
              className="mt-0.5 w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-2 shrink-0"
            />
            <div className="flex-1">
              <span className="text-sm font-medium text-gray-800 group-hover:text-gray-900">
                The candidate confirms they have not been diagnosed with
                Tuberculosis (TB) or HIV/AIDS and do not currently have either
                condition.
              </span>
              <p className="text-xs text-gray-500 mt-1">
                This acknowledgement should be confirmed with the candidate before
                saving.
              </p>
            </div>
          </label>
        </div>
      )}
    </div>
  );
}
