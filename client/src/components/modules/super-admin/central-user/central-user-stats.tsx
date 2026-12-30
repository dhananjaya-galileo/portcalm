"use client";

import React from "react";
import { Building, CheckCircle, Shield, Users } from "lucide-react";

type Props = {
  stats: {
    total: number;
    active: number;
    onProbation: number;
    departments: number;
  };
};

export default function EmployeeStats({ stats }: Props) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">Total Employees</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">
              {stats.total}
            </p>
          </div>
          <div className="p-3 bg-blue-100 rounded-lg">
            <Users className="text-blue-600" size={24} />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">Active Employees</p>
            <p className="text-2xl font-bold text-green-600 mt-1">
              {stats.active}
            </p>
          </div>
          <div className="p-3 bg-green-100 rounded-lg">
            <CheckCircle className="text-green-600" size={24} />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">On Probation</p>
            <p className="text-2xl font-bold text-yellow-600 mt-1">
              {stats.onProbation}
            </p>
          </div>
          <div className="p-3 bg-yellow-100 rounded-lg">
            <Shield className="text-yellow-600" size={24} />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">Departments</p>
            <p className="text-2xl font-bold text-purple-600 mt-1">
              {stats.departments}
            </p>
          </div>
          <div className="p-3 bg-purple-100 rounded-lg">
            <Building className="text-purple-600" size={24} />
          </div>
        </div>
      </div>
    </div>
  );
}
