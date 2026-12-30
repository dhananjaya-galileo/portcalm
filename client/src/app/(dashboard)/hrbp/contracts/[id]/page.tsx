"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useBackNavigation } from "@/hooks/useBackNavigation";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  AlertTriangle,
  CheckCircle,
  User,
  FileText,
  Calendar,
  Briefcase,
  Clock,
  Hash,
  Download,
  ArrowLeft,
  UserPlus,
  Target
} from "lucide-react";
import { useHrbpStore } from "@/store/hrbp/hrbpStore";
import { Badge } from "@/components/ui/badge";
import { HrPageShell } from "@/components/modules/hrbp/HrPageShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Contract interface based on actual API response
interface Contract {
  employeeId: string;
  employeeName: string;
  contractType: string;
  endDate: string;
  status: string;
}

export default function ContractDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const handleBack = useBackNavigation("/hrbp/contracts");

  const { 
    selectedContract,
    loadingContracts, 
    contractsError, 
    fetchHrbpContractById,
    clearContractsError 
  } = useHrbpStore();

  const [showSuccessAlert, setShowSuccessAlert] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  // Fetch contract details
  useEffect(() => {
    if (id) {
      fetchHrbpContractById(id);
    }
  }, [id, fetchHrbpContractById]);


  const handleRefresh = () => {
    fetchHrbpContractById(id);
  };

  // Format date
  const formatDate = (dateString: string) => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return "Invalid Date";
    }
  };

  // Calculate contract status with days remaining
  const getContractStatus = (endDate: string): { status: string; color: string; daysLeft: number | null } => {
    if (!endDate) {
      return { status: "Active", color: "bg-green-100 text-green-800 border-green-200", daysLeft: null };
    }

    const today = new Date();
    const end = new Date(endDate);
    const diffTime = end.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return { status: "Expired", color: "bg-red-100 text-red-800 border-red-200", daysLeft: diffDays };
    } else if (diffDays <= 30) {
      return { status: "Expiring Soon", color: "bg-amber-100 text-amber-800 border-amber-200", daysLeft: diffDays };
    } else if (diffDays <= 60) {
      return { status: "Expiring", color: "bg-blue-100 text-blue-800 border-blue-200", daysLeft: diffDays };
    } else {
      return { status: "Active", color: "bg-green-100 text-green-800 border-green-200", daysLeft: diffDays };
    }
  };

  const contractData = selectedContract as unknown as Contract;
  const contractStatus = contractData ? getContractStatus(contractData.endDate) : { status: "", color: "", daysLeft: null };

  if (loadingContracts && !contractData) {
    return (
      <HrPageShell title="Contract Details" description="Loading contract information..." roleBadge>
        <div className="space-y-6">
          <Skeleton className="h-64 w-full rounded-xl bg-gray-200" />
        </div>
      </HrPageShell>
    );
  }

  return (
    <HrPageShell
      title="Contract Details"
      description={`Viewing contract for ${contractData?.employeeName || 'Employee'}`}
      roleBadge
    >
      {/* Success Alert */}
      <AlertDialog open={showSuccessAlert} onOpenChange={setShowSuccessAlert}>
        <AlertDialogContent className="sm:max-w-md bg-white">
          <AlertDialogHeader>
            <div className="mx-auto w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mb-4">
              <CheckCircle className="h-8 w-8 text-green-600" />
            </div>
            <AlertDialogTitle className="text-center text-xl font-semibold text-gray-900">
              Success!
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center text-gray-600">
              {successMessage}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center">
            <AlertDialogAction
              onClick={handleBack}
              className="bg-linear-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white"
            >
              Go Back to Contracts List
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="space-y-6 pb-32">
        {/* Error State */}
        {contractsError && (
          <Alert variant="destructive" className="bg-red-50 border-red-200">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle className="text-red-800">Error Loading Data</AlertTitle>
            <AlertDescription className="text-red-700">
              {contractsError}
            </AlertDescription>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              className="mt-2 text-red-700 border-red-200 hover:bg-red-50"
            >
              Retry
            </Button>
          </Alert>
        )}

        {/* Content */}
        {!loadingContracts && !contractsError && contractData && (
          <>
            {/* Header Section */}
            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleBack}
                    className="h-10 w-10 rounded-full hover:bg-gray-100"
                  >
                    <ArrowLeft className="h-5 w-5 text-gray-600" />
                  </Button>
                  <div className="h-16 w-16 rounded-full bg-linear-to-br from-blue-100 to-blue-50 flex items-center justify-center">
                    <UserPlus className="h-8 w-8 text-blue-600" />
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold text-gray-900">
                      {contractData.employeeName}
                    </h1>
                    <p className="text-gray-600 text-sm mt-1">
                      Employee ID: {contractData.employeeId}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 mt-2">
                      <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-sm">
                        <Hash className="h-3 w-3" />
                        {contractData.employeeId}
                      </Badge>
                      <Badge
                        className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm font-medium border ${contractStatus.color}`}
                      >
                        <Clock className="h-3 w-3" />
                        {contractStatus.status}
                      </Badge>
                      <Badge className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 text-purple-700 border-purple-200 text-sm">
                        <FileText className="h-3 w-3" />
                        {contractData.contractType}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {/* <Button
                    variant="outline"
                    onClick={handleRefresh}
                    className="border-blue-200 text-blue-700 hover:bg-blue-50"
                  >
                    Refresh
                  </Button> */}
                  {/* <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                    <Download className="h-4 w-4 mr-2" />
                    Export Contract
                  </Button> */}
                </div>
              </div>
            </div>

            {/* Main Content Tabs */}
            <Tabs defaultValue="details" className="space-y-4">
              <TabsList className="bg-white border border-gray-200">
                <TabsTrigger value="details" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <FileText className="h-4 w-4 mr-2" />
                  Contract Details
                </TabsTrigger>
                <TabsTrigger value="employee" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700">
                  <User className="h-4 w-4 mr-2" />
                  Employee Info
                </TabsTrigger>
              </TabsList>

              {/* Contract Details Tab */}
              <TabsContent value="details" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                      <FileText className="h-5 w-5 text-blue-600" />
                      Contract Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Contract Type</p>
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">{contractData.contractType}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">End Date</p>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">{formatDate(contractData.endDate)}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Days Remaining</p>
                        <p className="font-medium text-gray-900">
                          {contractStatus.daysLeft !== null && (
                            <>
                              {contractStatus.daysLeft > 0 
                                ? `${contractStatus.daysLeft} days` 
                                : contractStatus.daysLeft < 0 
                                  ? `Expired ${Math.abs(contractStatus.daysLeft)} days ago`
                                  : "Expires today"
                              }
                            </>
                          )}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Contract Status</p>
                        <Badge className={`${contractStatus.color}`}>
                          {contractStatus.status}
                        </Badge>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">System Status</p>
                        <Badge className="bg-green-100 text-green-800 border-green-200">
                          {contractData.status}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Employee Info Tab */}
              <TabsContent value="employee" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                      <User className="h-5 w-5 text-blue-600" />
                      Employee Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Employee ID</p>
                        <div className="flex items-center gap-2">
                          <Hash className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">{contractData.employeeId}</p>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm text-gray-500">Employee Name</p>
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-gray-400" />
                          <p className="font-medium text-gray-900">{contractData.employeeName}</p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>

            {/* Contract Summary Card */}
            <Card className="bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200">
              <CardContent className="p-6">
                <div className="flex items-start gap-4">
                  <div className="p-3 rounded-full bg-blue-100 text-blue-700">
                    <FileText className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-1">Contract Summary</h3>
                    <p className="text-sm text-gray-700">
                      {contractData.employeeName} is currently on a <span className="font-medium">{contractData.contractType}</span> contract.
                      {contractData.endDate ? (
                        contractStatus.daysLeft !== null && (
                          contractStatus.daysLeft > 0 
                            ? ` The contract will expire in ${contractStatus.daysLeft} days on ${formatDate(contractData.endDate)}.`
                            : contractStatus.daysLeft < 0
                              ? ` The contract expired ${Math.abs(contractStatus.daysLeft)} days ago on ${formatDate(contractData.endDate)}.`
                              : ` The contract expires today.`
                        )
                      ) : (
                        " This contract has no end date."
                      )}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </HrPageShell>
  );
}