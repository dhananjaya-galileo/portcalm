"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Eye,
  Edit,
  Trash2,
  Phone,
  Mail,
  User,
  MapPin,
  ChevronRight,
  Users,
  Briefcase,
  Calendar,
  Building2,
} from "lucide-react";
import { ApiDivision } from "../../../../types/division-data";
import { useDivisionStore } from "../../../../store/finance/division-store";
import { buildSlugId } from "@/utils/slug-id";

interface DivisionTableProps {
  divisions: ApiDivision[];
  selectedDivisions: string[];
  onSelectionChange: (ids: string[]) => void;
  onDelete: (id: string) => void;
  /** Base route for viewing/editing a division (defaults to Finance's own route — unchanged for Finance). */
  basePath?: string;
}

export default function DivisionTable({
  divisions,
  selectedDivisions,
  onSelectionChange,
  onDelete,
  basePath = "/finance/division",
}: DivisionTableProps) {
  const router = useRouter();
  const { setSelectedDivision, getDivisionById } = useDivisionStore();

  const handleRowClick = (id: string) => {
    const division = getDivisionById(id);
    if (division) {
      setSelectedDivision(division);
      router.push(`${basePath}/${id}`);
    }
  };

  const handleActionClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="overflow-hidden rounded-lg border border-gray-300 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-300">
            <tr>
              <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700 uppercase tracking-wider">
                Division Details
              </th>
              <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700 uppercase tracking-wider">
                Contact Information
              </th>
              <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700 uppercase tracking-wider">
                Operations
              </th>
              <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700 uppercase tracking-wider">
                Status
              </th>
              <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-300">
            {divisions.map((division) => (
              <tr
                key={division.id}
                className="hover:bg-blue-50 transition-colors duration-150 cursor-pointer"
                onClick={() => handleRowClick(division.id)}
              >
                {/* Division Details */}
                <td className="px-6 py-4">
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0">
                      <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center border border-blue-200">
                        <Building2 className="h-5 w-5 text-blue-700" />
                      </div>
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900 text-base mb-1">
                        {division.companyName}
                      </h3>

                      <div className="flex items-center gap-3 mb-2">
                        <div className="flex items-center gap-1 text-sm text-gray-600">
                          <Briefcase className="h-3.5 w-3.5" />
                          <span className="font-medium">
                            {division.productCode}
                          </span>
                        </div>
                        <div className="h-4 w-px bg-gray-300"></div>
                      </div>
                    </div>
                  </div>
                </td>

                {/* Contact Information */}
                <td className="px-6 py-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-gray-500" />
                      <span className="text-sm text-gray-900 font-medium">
                        {division.phone}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-gray-500" />
                      <span className="text-sm text-gray-900 truncate max-w-[200px]">
                        {division.email}
                      </span>
                    </div>
                  </div>
                </td>

                {/* Operations */}
                <td className="px-6 py-4">
                  <div className="flex flex-col gap-3">
                    <div className="text-center flex gap-2">
                      <div className="text-xs font-medium text-gray-700 mb-0.5">
                        Users:
                      </div>
                      <div className="text-sm font-semibold text-gray-900">
                        {division.userDivisionScopes.length}
                      </div>
                    </div>
                  </div>
                </td>

                {/* Status */}
                <td className="px-6 py-4">
                  <div className="space-y-3">
                    <div>
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${
                          division.isActive
                            ? "bg-green-100 text-green-800 border border-green-200"
                            : "bg-red-100 text-red-800 border border-red-200"
                        }`}
                      >
                        <div
                          className={`h-2 w-2 rounded-full mr-2 ${
                            division.isActive ? "bg-green-500" : "bg-red-500"
                          }`}
                        ></div>
                        {division.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </div>
                </td>

                {/* Actions */}
                <td className="px-6 py-4" onClick={handleActionClick}>
                  <div className="flex items-center gap-1">
                    <Link
                      href={`${basePath}/${buildSlugId(division.companyName,division.id)}`}
                      className="p-2 text-gray-600 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors duration-150 border border-gray-300 hover:border-blue-300"
                      title="View Details"
                      onClick={handleActionClick}
                    >
                      <Eye className="h-4 w-4" />
                    </Link>

                    <Link
                      href={`${basePath}/${buildSlugId(division.companyName,division.id)}/edit-division-form`}
                      className="p-2 text-gray-600 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors duration-150 border border-gray-300 hover:border-emerald-300"
                      title="Edit"
                      onClick={handleActionClick}
                    >
                      <Edit className="h-4 w-4" />
                    </Link>

                    {/* <button
                      onClick={(e) => {
                        handleActionClick(e);
                        onDelete(division.id);
                      }}
                      className="p-2 text-gray-600 hover:text-red-700 hover:bg-red-50 rounded transition-colors duration-150 border border-gray-300 hover:border-red-300"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button> */}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
