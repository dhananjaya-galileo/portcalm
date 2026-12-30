"use client";

type WorkLocationSelectProps = {
  options: string[];
  register: (name: string, options?: object) => object;
  validate?: (value: string) => string | true;
  error?: string;
  disabled?: boolean;
};

export default function WorkLocationSelect({
  options,
  register,
  validate,
  error,
  disabled = false,
}: WorkLocationSelectProps) {
  if (options.length === 0) {
    return (
      <div className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-gray-400">
        No work locations configured for this subdivision
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <select
        {...register("workLocation", {
          required: "Work location is required",
          validate,
        })}
        disabled={disabled}
        className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition bg-white ${
          error ? "border-red-300" : "border-gray-300"
        } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
      >
        <option value="" disabled>
          Select work location
        </option>
        {options.map((loc) => (
          <option key={loc} value={loc}>
            {loc}
          </option>
        ))}
      </select>
      {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
    </div>
  );
}
