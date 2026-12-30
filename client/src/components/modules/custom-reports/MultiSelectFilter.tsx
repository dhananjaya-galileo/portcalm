"use client";

import { useMemo, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ui } from "./styles";

interface Props {
  label: string;
  options: { value: string; count: number }[];
  selected: string[];
  onChange: (values: string[]) => void;
}

/** A compact "pick any of these values" filter with a search box and counts. */
export function MultiSelectFilter({ label, options, selected, onChange }: Props) {
  const [query, setQuery] = useState("");
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.value.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const toggle = (value: string) =>
    onChange(selectedSet.has(value) ? selected.filter((v) => v !== value) : [...selected, value]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={`h-9 w-full justify-between font-normal ${
            selected.length
              ? "border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100 hover:text-blue-900"
              : ui.outlineBtn
          }`}
        >
          <span className="truncate">
            {label}
            {selected.length > 0 && ` (${selected.length})`}
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className={`w-72 p-0 ${ui.popover}`} align="start">
        <div className="border-b border-gray-200 p-2">
          <Input
            placeholder={`Search ${label.toLowerCase()}…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={`h-8 ${ui.field}`}
          />
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {visible.length === 0 ? (
            <p className="p-3 text-center text-sm text-gray-500">No values</p>
          ) : (
            visible.map((o) => (
              <label
                key={o.value}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Checkbox className={ui.checkbox} checked={selectedSet.has(o.value)} onCheckedChange={() => toggle(o.value)} />
                <span className="flex-1 truncate">{o.value}</span>
                <span className="text-xs text-gray-400">{o.count}</span>
              </label>
            ))
          )}
        </div>
        {selected.length > 0 && (
          <div className="border-t border-gray-200 p-1">
            <Button variant="ghost" size="sm" className={`w-full ${ui.ghostBtn}`} onClick={() => onChange([])}>
              <X className="mr-1 h-3.5 w-3.5" /> Clear {label}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
