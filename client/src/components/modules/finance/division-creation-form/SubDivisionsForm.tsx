"use client";

import { Tag, Plus, X, ChevronDown } from "lucide-react";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useState } from "react";

import { DivisionForm, FormSubDivision } from "@/types/division-create-form";
import SubDivisionLocationsField from "./SubDivisionLocationsField";

interface SubDivisionsFormProps {
  form: DivisionForm;
  setForm: React.Dispatch<React.SetStateAction<DivisionForm>>;
  skipSubDivisions: boolean;
  setSkipSubDivisions: (skip: boolean) => void;
}

export default function SubDivisionsForm({
  form,
  setForm,
  skipSubDivisions,
  setSkipSubDivisions,
}: SubDivisionsFormProps) {
  const [deleteConfirm, setDeleteConfirm] = useState<{
    show: boolean;
    id: string;
    name: string;
  }>({
    show: false,
    id: "",
    name: "",
  });

  const handleSubDivisionChange = (
    id: string,
    field: keyof FormSubDivision,
    value: string | string[]
  ) => {
    setForm((prev) => ({
      ...prev,
      subDivisions: prev.subDivisions.map((subDiv) =>
        subDiv.id === id ? { ...subDiv, [field]: value } : subDiv
      ),
    }));
  };

  const addSubDivision = () => {
    const newId = (form.subDivisions.length + 1).toString();
    setForm((prev) => ({
      ...prev,
      subDivisions: [
        ...prev.subDivisions,
        {
          id: newId,
          name: "",
          code: "",
          location: [""],
          hrbp: "",
          hrbpLead: "",
          divisionHead: "",
          divisionEr: "",
        },
      ],
    }));
  };

  const confirmRemove = (id: string, name: string) => {
    setDeleteConfirm({
      show: true,
      id,
      name: name || "Untitled",
    });
  };

  const handleRemove = () => {
    if (form.subDivisions.length > 1) {
      setForm((prev) => ({
        ...prev,
        subDivisions: prev.subDivisions.filter(
          (subDiv) => subDiv.id !== deleteConfirm.id
        ),
      }));
    }
    setDeleteConfirm({ show: false, id: "", name: "" });
  };

  const cancelRemove = () => {
    setDeleteConfirm({ show: false, id: "", name: "" });
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      {/* Delete Confirmation Modal */}
      {deleteConfirm.show && (
        <ModalPortal>
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Confirm Deletion
              </h3>
              <p className="text-gray-600 mb-6">
                Are you sure you want to remove sub-division "{deleteConfirm.name}"?
                This action cannot be undone.
              </p>
              <div className="flex gap-3 justify-end">
                <button
                  type="button"
                  onClick={cancelRemove}
                  className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRemove}
                  className="px-4 py-2 bg-red-600 text-white hover:bg-red-700 rounded-lg transition-colors"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-gradient-to-br from-green-500 to-emerald-600 rounded-lg">
            <Tag className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Sub Divisions
            </h2>
            <p className="text-gray-500 text-sm">
              Configure business units (name, LOB code, locations). HR
              assignments are done later by Senior Manager HR.
            </p>
          </div>
        </div>

        {!skipSubDivisions && (
          <button
            type="button"
            onClick={addSubDivision}
            className="px-3 py-2 text-sm bg-green-50 text-green-600 hover:bg-green-100 rounded-lg flex items-center gap-2 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add Sub Division
          </button>
        )}
      </div>

      {!skipSubDivisions ? (
        <div className="space-y-6">
          {form.subDivisions.map((subDiv, index) => (
            <div
              key={subDiv.id}
              className="border border-gray-200 rounded-lg p-6 hover:border-green-200 transition-colors"
            >
              {form.subDivisions.length > 1 && (
                <button
                  type="button"
                  onClick={() => confirmRemove(subDiv.id, subDiv.name)}
                  className="float-right p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                  title="Remove division"
                >
                  <X className="h-4 w-4" />
                </button>
              )}

              <div className="flex items-center gap-3 mb-6">
                <div className="h-8 w-8 flex items-center justify-center bg-gradient-to-br from-blue-500 to-blue-600 text-white rounded-lg font-semibold">
                  {index + 1}
                </div>
                <h3 className="text-base font-medium text-gray-900">
                  Sub Division {index + 1}
                </h3>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h4 className="text-sm font-medium text-gray-700 border-b border-gray-200 pb-2">
                    Division Details
                  </h4>

                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-2 block">
                      Sub Division Name
                    </label>
                    <input
                      type="text"
                      value={subDiv.name}
                      onChange={(e) =>
                        handleSubDivisionChange(
                          subDiv.id,
                          "name",
                          e.target.value
                        )
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                      placeholder="e.g., North Region Operations"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-2 block">
                      LOB Code
                    </label>
                    <input
                      type="text"
                      value={subDiv.code}
                      onChange={(e) =>
                        handleSubDivisionChange(
                          subDiv.id,
                          "code",
                          e.target.value
                        )
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                      placeholder="e.g., LOB-NR-001"
                    />
                  </div>

                  <SubDivisionLocationsField
                    locations={subDiv.location}
                    onChange={(locations) =>
                      handleSubDivisionChange(subDiv.id, "location", locations)
                    }
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-8 border border-dashed border-gray-300 rounded-lg bg-gray-50">
          <Tag className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-700 mb-2">
            Sub-Divisions Skipped
          </h3>
          <p className="text-gray-500 mb-4">
            This section has been skipped. No sub-divisions will be created.
          </p>
          <button
            type="button"
            onClick={() => setSkipSubDivisions(false)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Enable Sub-Divisions
          </button>
        </div>
      )}
    </div>
  );
}