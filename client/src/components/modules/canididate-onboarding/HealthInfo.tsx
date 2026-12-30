import { UseFormRegister, FieldErrors, Controller } from "react-hook-form";
import { EmployeeOnboardingForm } from "@/types/candidate-onboarding-form";
import { useRef, useState } from "react";
import { Upload, FileText, X, CheckCircle, AlertCircle } from "lucide-react";

interface HealthInfoStepProps {
  register: UseFormRegister<any>;
  errors: FieldErrors<EmployeeOnboardingForm>;
  control: any;
  watch: any;
  isExpat?: boolean;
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

export default function HealthInfoStep({
  register,
  errors,
  control,
  watch,
  isExpat = false,
  tbCertFile,
  hivCertFile,
  onTbCertChange,
  onHivCertChange,
  tbHivAcknowledged = false,
  onTbHivAcknowledgeChange,
}: HealthInfoStepProps) {
  const tbInputRef = useRef<HTMLInputElement | null>(null);
  const hivInputRef = useRef<HTMLInputElement | null>(null);
  const [tbError, setTbError] = useState("");
  const [hivError, setHivError] = useState("");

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
    const inputId = `cert-${type}`;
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
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Physical Disability
          </label>
          <Controller
            name="physicalDisability"
            control={control}
            render={({ field }) => (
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
            )}
          />
        </div>

        {watch("physicalDisability") === "Yes" && (
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Disability Details
            </label>
            <input
              {...register("physicalDisabilityDetails", {
                required: watch("physicalDisability") === "Yes" ? "Disability details are required when disability is 'Yes'" : false
              })}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              placeholder="Please specify the nature of disability"
            />
            {errors.physicalDisabilityDetails && (
              <p className="text-red-500 text-sm mt-1">
                {errors.physicalDisabilityDetails.message}
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">
            Major Illnesses
          </label>
          <Controller
            name="majorIllnesses"
            control={control}
            render={({ field }) => (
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
            )}
          />
        </div>

        {watch("majorIllnesses") === "Yes" && (
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Illness Details
            </label>
            <input
              {...register("majorIllnessesDetails", {
                required: watch("majorIllnesses") === "Yes" ? "Illness details are required when major illness is 'Yes'" : false
              })}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              placeholder="Please specify the illness"
            />
            {errors.majorIllnessesDetails && (
              <p className="text-red-500 text-sm mt-1">
                {errors.majorIllnessesDetails.message}
              </p>
            )}
          </div>
        )}
      </div>

      {/* TB & HIV Certificate Upload Section — Expat only */}
      {isExpat && (
        <div className="space-y-4">
          <div>
            <h4 className="font-semibold text-gray-800 mb-1">
              TB &amp; HIV Medical Certificates
            </h4>
            <p className="text-sm text-gray-500 mb-3">
              If you have completed TB and/or HIV medical tests in your home
              country, please upload the certificates below (PDF only, optional).
            </p>
          </div>

          {renderCertUpload("tb", "TB (Tuberculosis) Certificate", tbCertFile, tbError)}
          {renderCertUpload("hiv", "HIV Certificate", hivCertFile, hivError)}
        </div>
      )}

      {/* Health Declaration */}
      <div className="bg-gray-50 p-6 rounded-lg space-y-4">
        <h4 className="font-medium text-gray-800 mb-1">Health Declaration</h4>
        <p className="text-sm text-gray-600">
          This information helps us provide appropriate workplace accommodations
          and support. All health information is kept confidential and used only
          for legitimate business purposes.
        </p>

        {/* TB & HIV Acknowledgement — Expat only */}
        {isExpat && (
          <div
            className={`mt-4 p-4 rounded-lg border ${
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
                  I hereby confirm and declare that I have not been diagnosed with
                  Tuberculosis (TB) or HIV/AIDS, and I do not currently have either
                  condition. <span className="text-red-500">*</span>
                </span>
                <p className="text-xs text-gray-500 mt-1">
                  This acknowledgement is required to complete the onboarding
                  process. Providing false information may result in the
                  cancellation of employment.
                </p>
              </div>
            </label>
            {!tbHivAcknowledged && (
              <p className="text-xs text-orange-600 mt-2 flex items-center gap-1">
                <AlertCircle size={12} />
                You must confirm this declaration to complete onboarding.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
