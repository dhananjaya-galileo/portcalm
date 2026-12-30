// import { DivisionForm } from "@/types/division-create-form";

// // Add this component above your DivisionFormComponent
// interface LocalExpatFeesProps {
//   type: "local" | "expat";
//   category: string;
//   fees: string[];
//   color: "blue" | "purple";
//   form: DivisionForm;
//   setForm: React.Dispatch<React.SetStateAction<DivisionForm>>;
// }

// export const LocalExpatFees = ({
//   type,
//   category,
//   fees,
//   color,
//   form,
//   setForm,
// }: LocalExpatFeesProps) => {
//   const colorClasses = {
//     blue: {
//       border: "border-blue-100",
//       bgGradient: "from-blue-50 to-white",
//       headerGradient: "from-blue-500 to-blue-600",
//       iconBg: "bg-blue-100",
//       iconText: "text-blue-600",
//       buttonSelected: "bg-blue-100 text-blue-700",
//       buttonUnselected: "bg-gray-100 text-gray-700",
//       ring: "focus:ring-blue-500 focus:border-blue-500",
//       badge: "text-blue-600 bg-blue-50",
//     },
//     purple: {
//       border: "border-purple-100",
//       bgGradient: "from-purple-50 to-white",
//       headerGradient: "from-purple-500 to-violet-600",
//       iconBg: "bg-purple-100",
//       iconText: "text-purple-600",
//       buttonSelected: "bg-purple-100 text-purple-700",
//       buttonUnselected: "bg-gray-100 text-gray-700",
//       ring: "focus:ring-purple-500 focus:border-purple-500",
//       badge: "text-purple-600 bg-purple-50",
//     },
//   };

//   const colors = colorClasses[color];

//   // Get or create fee data
//   const getFeeData = (feeName: string) => {
//     const existing = form.feeTypes.find(
//       (f) => f.type === feeName && f.category === type
//     );
//     if (existing) return existing;

//     // Create default fee if doesn't exist
//     const defaultFee = {
//       type: feeName,
//       amount: 0,
//       periodicity: "One Time",
//       category: type,
//       currencyType: "USD" as "USD" | "Percentage",
//       isFixed: false,
//     };

//     // Add to form if not exists
//     if (!existing) {
//       setForm((prev) => ({
//         ...prev,
//         feeTypes: [...prev.feeTypes, defaultFee],
//       }));
//     }

//     return defaultFee;
//   };

//   const handleCurrencyChange = (
//     feeName: string,
//     currencyType: "USD" | "Percentage"
//   ) => {
//     setForm((prev) => {
//       const existingIndex = prev.feeTypes.findIndex(
//         (f) => f.type === feeName && f.category === type
//       );

//       if (existingIndex >= 0) {
//         // Update existing
//         const updated = [...prev.feeTypes];
//         updated[existingIndex] = { ...updated[existingIndex], currencyType };
//         return { ...prev, feeTypes: updated };
//       } else {
//         // Add new
//         const newFee = {
//           type: feeName,
//           amount: 0,
//           periodicity: "One Time",
//           category: type,
//           currencyType,
//           isFixed: false,
//         };
//         return { ...prev, feeTypes: [...prev.feeTypes, newFee] };
//       }
//     });
//   };

//   const handleAmountChange = (feeName: string, amount: number) => {
//     setForm((prev) => {
//       const existingIndex = prev.feeTypes.findIndex(
//         (f) => f.type === feeName && f.category === type
//       );

//       if (existingIndex >= 0) {
//         const updated = [...prev.feeTypes];
//         updated[existingIndex] = { ...updated[existingIndex], amount };
//         return { ...prev, feeTypes: updated };
//       }
//       return prev;
//     });
//   };

//   const handlePeriodicityChange = (feeName: string, periodicity: string) => {
//     setForm((prev) => {
//       const existingIndex = prev.feeTypes.findIndex(
//         (f) => f.type === feeName && f.category === type
//       );

//       if (existingIndex >= 0) {
//         const updated = [...prev.feeTypes];
//         updated[existingIndex] = { ...updated[existingIndex], periodicity };
//         return { ...prev, feeTypes: updated };
//       }
//       return prev;
//     });
//   };

//   const Icon = type === "local" ? User : Globe;

//   return (
//     <div
//       className={`border ${colors.border} rounded-2xl overflow-hidden bg-gradient-to-b ${colors.bgGradient}`}
//     >
//       <div className={`bg-gradient-to-r ${colors.headerGradient} px-5 py-4`}>
//         <div className="flex items-center gap-3">
//           <div className="p-1.5 bg-white/20 rounded-lg backdrop-blur-sm">
//             <Icon className="h-5 w-5 text-white" />
//           </div>
//           <div>
//             <h4 className="font-semibold text-white">{category}</h4>
//             <p className="text-blue-100 text-sm">
//               Fees applicable to {type} employees
//             </p>
//           </div>
//         </div>
//       </div>

//       <div className="p-5 space-y-5">
//         {fees.map((fee, index) => {
//           const feeData = getFeeData(fee);
//           const isVisa = fee === "Visa Processing";

//           return (
//             <div
//               key={fee}
//               className="bg-white p-4 border border-blue-100 rounded-xl"
//             >
//               <div className="flex items-center justify-between mb-4">
//                 <div className="flex items-center gap-3">
//                   <div
//                     className={`h-7 w-7 flex items-center justify-center ${colors.iconBg} ${colors.iconText} rounded-lg`}
//                   >
//                     {index + 1}
//                   </div>
//                   <h5 className="font-medium text-gray-900">{fee}</h5>
//                   {isVisa && (
//                     <span className="px-2 py-0.5 bg-amber-100 text-amber-700 text-xs font-medium rounded-full">
//                       Expat Only
//                     </span>
//                   )}
//                 </div>
//                 <div className="flex items-center gap-2">
//                   <span
//                     className={`text-xs font-medium ${colors.badge} px-2 py-1 rounded-full`}
//                   >
//                     USD/%
//                   </span>
//                 </div>
//               </div>

//               <div className="space-y-4">
//                 <div>
//                   <label className="text-sm font-medium text-gray-700 mb-2">
//                     Currency Type
//                   </label>
//                   <div className="flex gap-2">
//                     {(["USD", "Percentage"] as const).map((currency) => (
//                       <button
//                         key={currency}
//                         type="button"
//                         onClick={() => handleCurrencyChange(fee, currency)}
//                         className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
//                           feeData.currencyType === currency
//                             ? colors.buttonSelected
//                             : "bg-gray-100 text-gray-700 hover:bg-gray-200"
//                         }`}
//                       >
//                         {currency}
//                       </button>
//                     ))}
//                   </div>
//                 </div>

//                 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
//                   <div>
//                     <label className="text-sm font-medium text-gray-700 mb-2">
//                       Amount{" "}
//                       {feeData.currencyType === "Percentage" ? "(%)" : "(USD)"}
//                     </label>
//                     <div className="relative">
//                       <span className="absolute left-3 top-3 text-gray-400">
//                         {feeData.currencyType === "Percentage" ? "%" : "$"}
//                       </span>
//                       <input
//                         type="number"
//                         min="0"
//                         step="0.01"
//                         value={feeData.amount || 0}
//                         onChange={(e) =>
//                           handleAmountChange(fee, Number(e.target.value))
//                         }
//                         placeholder="0.00"
//                         className={`w-full pl-10 pr-4 py-3 border border-gray-200 rounded-lg focus:ring-2 ${colors.ring} bg-gray-50`}
//                       />
//                     </div>
//                   </div>
//                   <div>
//                     <label className="text-sm font-medium text-gray-700 mb-2">
//                       Periodicity
//                     </label>
//                     <div className="relative">
//                       <select
//                         value={feeData.periodicity}
//                         onChange={(e) =>
//                           handlePeriodicityChange(fee, e.target.value)
//                         }
//                         className={`w-full px-4 py-3 border border-gray-200 rounded-lg focus:ring-2 ${colors.ring} bg-gray-50 appearance-none`}
//                       >
//                         {PERIODICITY_OPTIONS.map((period) => (
//                           <option key={period} value={period}>
//                             {period}
//                           </option>
//                         ))}
//                       </select>
//                       <ChevronDown className="absolute right-3 top-3.5 h-5 w-5 text-gray-400 pointer-events-none" />
//                     </div>
//                   </div>
//                 </div>
//               </div>
//             </div>
//           );
//         })}
//       </div>
//     </div>
//   );
// };
