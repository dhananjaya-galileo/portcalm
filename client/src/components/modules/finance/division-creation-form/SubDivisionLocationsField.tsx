"use client";

import { Plus, X } from "lucide-react";
import { normalizeSubdivisionLocations } from "@/utils/subdivision-location";

interface SubDivisionLocationsFieldProps {
  locations: string | string[];
  onChange: (locations: string[]) => void;
  placeholder?: string;
}

export default function SubDivisionLocationsField({
  locations,
  onChange,
  placeholder = "e.g., Colombo, Sri Lanka",
}: SubDivisionLocationsFieldProps) {
  const items = normalizeSubdivisionLocations(locations);

  const updateAt = (index: number, value: string) => {
    const next = [...items];
    next[index] = value;
    onChange(next);
  };

  const addLocation = () => {
    onChange([...items, ""]);
  };

  const removeLocation = (index: number) => {
    if (items.length <= 1) {
      onChange([""]);
      return;
    }
    onChange(items.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-gray-700 block">
        Locations
      </label>
      <p className="text-xs text-gray-500 mb-2">
        Add one or more office or site locations for this sub-division.
      </p>
      <div className="space-y-2">
        {items.map((loc, index) => (
          <div key={index} className="flex gap-2 items-center">
            <input
              type="text"
              value={loc}
              onChange={(e) => updateAt(index, e.target.value)}
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
              placeholder={placeholder}
            />
            {items.length > 1 && (
              <button
                type="button"
                onClick={() => removeLocation(index)}
                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                title="Remove location"
                aria-label="Remove location"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={addLocation}
        className="px-3 py-1.5 text-sm text-green-600 hover:bg-green-50 rounded-lg flex items-center gap-1.5 transition-colors"
      >
        <Plus className="h-4 w-4" />
        Add location
      </button>
    </div>
  );
}
