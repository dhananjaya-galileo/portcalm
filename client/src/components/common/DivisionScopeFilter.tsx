"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/** "No division / sub-division selected" value. */
export const ALL_SCOPE = "all";

export type DivisionScopeOption = {
  code: string;
  name: string;
  subDivisions: Array<{ code: string; name: string }>;
};

/**
 * Division + sub-division dropdowns for dashboard stats. Options are the
 * user's own scope (sent by the server); renders nothing when there is nothing
 * to choose: one division with at most one sub-division.
 */
export function DivisionScopeFilter({
  divisions,
  divisionCode,
  subdivisionCode,
  onChange,
}: {
  divisions: DivisionScopeOption[];
  divisionCode: string;
  subdivisionCode: string;
  onChange: (next: { divisionCode: string; subdivisionCode: string }) => void;
}) {
  const allSubDivisions = divisions.flatMap((d) => d.subDivisions);
  if (divisions.length <= 1 && allSubDivisions.length <= 1) return null;
  const subDivisionOptions =
    divisionCode === ALL_SCOPE
      ? allSubDivisions
      : (divisions.find((d) => d.code === divisionCode)?.subDivisions ?? []);

  return (
    <>
      <Select
        value={divisionCode}
        onValueChange={(value) =>
          onChange({ divisionCode: value, subdivisionCode: ALL_SCOPE })
        }
      >
        <SelectTrigger className="h-9 w-48 text-sm border-gray-200 bg-white">
          <SelectValue placeholder="All divisions" />
        </SelectTrigger>
        <SelectContent className="bg-white">
          <SelectItem value={ALL_SCOPE}>All divisions</SelectItem>
          {divisions.map((d) => (
            <SelectItem key={d.code} value={d.code}>
              {d.name} ({d.code})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {allSubDivisions.length > 0 && (
        <Select
          value={subdivisionCode}
          onValueChange={(value) =>
            onChange({ divisionCode, subdivisionCode: value })
          }
        >
          <SelectTrigger className="h-9 w-48 text-sm border-gray-200 bg-white">
            <SelectValue placeholder="All sub-divisions" />
          </SelectTrigger>
          <SelectContent className="bg-white">
            <SelectItem value={ALL_SCOPE}>All sub-divisions</SelectItem>
            {subDivisionOptions.map((sd) => (
              <SelectItem key={sd.code} value={sd.code}>
                {sd.name} ({sd.code})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </>
  );
}

/** Query params for the selected scope (omitted when "all"). */
export const scopeParams = (divisionCode: string, subdivisionCode: string) => ({
  divisionCode: divisionCode === ALL_SCOPE ? undefined : divisionCode,
  subdivisionCode: subdivisionCode === ALL_SCOPE ? undefined : subdivisionCode,
});
