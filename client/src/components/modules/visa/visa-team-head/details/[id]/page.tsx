// "use client";

// import { Suspense } from "react";
// import { useSearchParams, useParams } from "next/navigation";
// import DetailPage from "@/components/modules/visa/team/details/DetailsPage";

// function DetailsPageContent() {
//   const searchParams = useSearchParams();
//   const params = useParams();
  
//   const id = params?.id as string;
//   const backPath = searchParams.get("backPath") || "/visa/team/total";
  
//   if (!id) {
//     return (
//       <div className="min-h-screen bg-linear-to-b from-gray-50 to-white flex items-center justify-center">
//         <div className="text-red-600">Invalid candidate ID</div>
//       </div>
//     );
//   }
  
//   return <DetailPage id={id} backPath={backPath} />;
// }

// export default function Page() {
//   return (
//     <Suspense fallback={
//       <div className="min-h-screen bg-linear-to-b from-gray-50 to-white flex items-center justify-center">
//         <div className="animate-pulse text-gray-600">Loading...</div>
//       </div>
//     }>
//       <DetailsPageContent />
//     </Suspense>
//   );
// }