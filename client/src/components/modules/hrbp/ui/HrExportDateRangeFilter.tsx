type Props = {
  fromDate: string;
  toDate: string;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  className?: string;
  labelClassName?: string;
  inputClassName?: string;
};

export function HrExportDateRangeFilter({
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  className = "grid grid-cols-1 sm:grid-cols-2 gap-3",
  labelClassName = "block text-sm font-medium text-gray-700 mb-1",
  inputClassName = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none",
}: Props) {
  return (
    <div className={className}>
      <div>
        <label className={labelClassName}>From Date</label>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => onFromDateChange(e.target.value)}
          className={inputClassName}
        />
      </div>
      <div>
        <label className={labelClassName}>To Date</label>
        <input
          type="date"
          value={toDate}
          onChange={(e) => onToDateChange(e.target.value)}
          className={inputClassName}
        />
      </div>
    </div>
  );
}

export function buildExportDateRangeParams(fromDate: string, toDate: string) {
  return {
    fromDate: fromDate.trim() || undefined,
    toDate: toDate.trim() || undefined,
  };
}
