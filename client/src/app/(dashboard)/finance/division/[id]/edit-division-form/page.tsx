"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import DivisionEditForm from "../../../../../../components/modules/finance/division-form-edit/DivisionEditForm";
import {
  getFinanceDivisionById,
  updateFinanceDivision,
} from "../../../../../../api/finance/index"; 
import { Loader, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

interface ApiDivision {
  id: string;
  companyName: string;
  productCode: string;
  subDivisionId: string | null;
  isActive: boolean;
  phone: string;
  email: string;
  ownerName: string;
  registrationNumber: string;
  address: string;
  createdAt: string;
  updatedAt: string;
  subDivisions: any[];
  userDivisionScopes: any[];
  feeStructure: any[];
}

export default function EditDivisionPage() {
  const params = useParams();
  const router = useRouter();

  const divisionId = params.id as string;

  const [division, setDivision] = useState<ApiDivision | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchDivision();
  }, [divisionId]);

  const fetchDivision = async () => {
    try {
      setIsLoading(true);
      const response = await getFinanceDivisionById(divisionId);
      setDivision(response.data);
    } catch (error) {
      console.error("Error fetching division:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async (formData: any) => {
    try {
      const res =await updateFinanceDivision(divisionId, formData);
 if (res?.success === true) {
            toast.success("Division updated successfully ");
 } else {
            toast.error("Failed to update division ");
          }
      // refresh data after save
      await fetchDivision();

      // optional: navigate back
      router.push(`/finance/division`);
    } catch (error: any) {
      console.error("Error updating division:", error);
      toast.error(error?.message || "Failed to update division");
      throw error;
    }
  };

  if (isLoading) {
    return <div className=" flex items-center justify-center"><Loader2 className="animate-spin text-blue-800"/></div>;
  }

  return (
    <DivisionEditForm
      divisionId={divisionId}
      initialData={division || undefined}
      onSave={handleSave}
      onCancel={() => router.push(`/finance/division/${divisionId}`)}
    />
  );
}
