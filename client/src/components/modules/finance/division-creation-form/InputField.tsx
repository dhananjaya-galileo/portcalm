"use client";

interface InputFieldProps {
  icon: any;
  label: string;
  type?: string;
  name: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
}

export default function InputField({
  icon: Icon,
  label,
  type = "text",
  error,
  ...props
}: InputFieldProps) {
  return (
    <div>
      <label className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
        <Icon className="h-4 w-4" />
        {label}
        {props.required && <span className="text-red-500 ml-1">*</span>}
      </label>
      <div className="relative">
        <input
          type={type}
          className={`w-full px-4 py-3 pl-10 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition placeholder:text-gray-400 ${
            error
              ? "border-red-300 bg-red-50"
              : "border-gray-300 bg-gray-50"
          }`}
          {...props}
        />
        <Icon className={`absolute left-3 top-3.5 h-5 w-5 pointer-events-none ${
          error ? "text-red-400" : "text-gray-400"
        }`} />
      </div>
      {error && (
        <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
          {error}
        </p>
      )}
    </div>
  );
}