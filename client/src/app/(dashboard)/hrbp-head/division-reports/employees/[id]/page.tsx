"use client";

import EmployeeDetailView from "@/components/modules/hrbp-head/EmployeeDetailView";
import { useClientServiceStore } from "@/store/client-service/clientServiceStore";

export default function Page() {
  return <EmployeeDetailView basePath="/hrbp-head/division-reports" useStore={useClientServiceStore} />;
}
