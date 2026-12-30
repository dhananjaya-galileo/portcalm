"use client";

import { Controller, useFieldArray } from "react-hook-form";
import { GraduationCap, BookOpen, Languages, Cpu, Plus, Trash2, AlertCircle } from "lucide-react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import type { Candidate } from "@/types/candidate";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface SkillsEducationEditProps {
  control: any;
  errors: any;
  watch: any;
  setValue: any;
  candidate?: Candidate | null;
}

// Using enums from the provided list
enum ProficiencyLevel {
  VERY_GOOD = "VERY_GOOD",
  GOOD = "GOOD",
  FAIR = "FAIR",
}

enum SkillLevel {
  VERY_GOOD = "VERY_GOOD",
  GOOD = "GOOD",
  FAIR = "FAIR",
}

enum EducationLevel {
  PRIMARY = "PRIMARY",
  SECONDARY = "SECONDARY",
  ADVANCED_LEVEL = "ADVANCED_LEVEL",
  HIGHER_EDUCATION = "HIGHER_EDUCATION",
  PROFESSIONAL = "PROFESSIONAL",
}

const SkillsEducationEdit = ({
  control,
  errors,
  watch,
  setValue,
  candidate,
}: SkillsEducationEditProps) => {
  const {
    fields: languageFields,
    append: appendLanguage,
    remove: removeLanguage,
  } = useFieldArray({
    control,
    name: "languageSkills",
  });

  const {
    fields: computerFields,
    append: appendComputer,
    remove: removeComputer,
  } = useFieldArray({
    control,
    name: "computerSkills",
  });

  const {
    fields: educationFields,
    append: appendEducation,
    remove: removeEducation,
  } = useFieldArray({
    control,
    name: "educations",
  });

  const availableLanguages = [
    "Sinhala",
    "English",
    "Tamil",
    "Hindi",
    "Arabic",
    "Chinese",
    "Japanese",
    "Korean",
    "French",
    "German",
    "Spanish",
    "Portuguese",
    "Russian",
    "Italian",
    "Dutch",
  ];

  const proficiencyLevels = [
    { value: ProficiencyLevel.VERY_GOOD, label: "Very Good" },
    { value: ProficiencyLevel.GOOD, label: "Good" },
    { value: ProficiencyLevel.FAIR, label: "Fair" },
  ];

  const skillLevels = [
    { value: SkillLevel.VERY_GOOD, label: "Very Good" },
    { value: SkillLevel.GOOD, label: "Good" },
    { value: SkillLevel.FAIR, label: "Fair" },
  ];

  const educationLevels = [
    { value: EducationLevel.PRIMARY, label: "Primary" },
    { value: EducationLevel.SECONDARY, label: "Secondary" },
    { value: EducationLevel.ADVANCED_LEVEL, label: "A/L" },
    { value: EducationLevel.HIGHER_EDUCATION, label: "Higher Education" },
    { value: EducationLevel.PROFESSIONAL, label: "Professional" },
  ];

  const addLanguageSkill = () => {
    appendLanguage({
      language: "",
      speak: "",
      read: "",
      write: "",
    });
  };

  const addComputerSkill = () => {
    appendComputer({
      skillName: "",
      proficiency: "",
    });
  };

  const addEducation = () => {
    appendEducation({
      educationType: "",
      institution: "",
      yearFrom: "",
      yearTo: "",
    });
  };

  // Validate date sequence
  const validateDates = (yearFrom: string, yearTo: string): boolean => {
    if (!yearFrom || !yearTo) return true;
    const fromDate = new Date(yearFrom);
    const toDate = new Date(yearTo);
    return fromDate <= toDate;
  };

  // Check if sections have any entries
  const hasEducation = educationFields.length > 0;
  const hasLanguage = languageFields.length > 0;
  const hasComputer = computerFields.length > 0;

  return (
    <div className="space-y-8">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-blue-800 text-sm">
          <strong>Note:</strong> Once you add an entry to any section, all fields in that section become required. 
          To make a section optional again, delete all entries from that section.
        </p>
      </div>

      {/* Education Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-medium text-gray-900 flex items-center gap-2">
            <GraduationCap size={20} />
            Education Qualifications {hasEducation && <span className="text-red-500 text-sm">(Required)</span>}
          </h3>
          <Button
            type="button"
            onClick={addEducation}
            size="sm"
            className="gap-2"
          >
            <BookOpen size={16} />
            Add Education
          </Button>
        </div>

        {educationFields.length === 0 ? (
          <div className="text-center py-8 border-2 border-dashed border-gray-300 rounded-lg">
            <GraduationCap className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">No education entries added yet</p>
            <p className="text-sm text-gray-400 mt-2">
              Optional - Add your education qualifications
            </p>
            <Button
              type="button"
              onClick={addEducation}
              variant="outline"
              className="mt-4"
            >
              Add First Education
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {educationFields.map((field, index) => {
              const yearFrom = watch(`educations.${index}.yearFrom`);
              const yearTo = watch(`educations.${index}.yearTo`);
              const dateError = !validateDates(yearFrom, yearTo);

              return (
                <div
                  key={field.id}
                  className="border border-gray-200 rounded-lg p-4 bg-white"
                >
                  <div className="flex justify-between items-center mb-4">
                    <h4 className="font-medium text-gray-700">
                      Education #{index + 1}
                    </h4>
                    <Button
                      type="button"
                      onClick={() => removeEducation(index)}
                      variant="ghost"
                      size="sm"
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 size={16} className="mr-1" />
                      Remove
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Education Level <span className="text-gray-700">*</span>
                      </label>
                      <Controller
                        name={`educations.${index}.educationType`}
                        control={control}
                        rules={{
                          required: hasEducation ? "Education level is required" : false,
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <select
                              {...field}
                              value={field.value || ""}
                              className={`w-full px-3 py-2 border ${
                                fieldState.error ? "border-red-500" : "border-gray-300"
                              } rounded-md focus:ring-blue-500 focus:border-blue-500`}
                            >
                              <option value="">Select level</option>
                              {educationLevels.map((level) => (
                                <option key={level.value} value={level.value}>
                                  {level.label}
                                </option>
                              ))}
                            </select>
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <AlertCircle className="h-3 w-3" />
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Institution Name <span className="text-gray-700">*</span>
                      </label>
                      <Controller
                        name={`educations.${index}.institution`}
                        control={control}
                        rules={{
                          required: hasEducation ? "Institution name is required" : false,
                          minLength: hasEducation ? {
                            value: 2,
                            message: "Institution name must be at least 2 characters",
                          } : undefined,
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <input
                              {...field}
                              value={field.value || ""}
                              className={`w-full px-3 py-2 border ${
                                fieldState.error ? "border-red-500" : "border-gray-300"
                              } rounded-md focus:ring-blue-500 focus:border-blue-500`}
                              placeholder="University name"
                            />
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <AlertCircle className="h-3 w-3" />
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Start Date <span className="text-gray-700">*</span>
                      </label>
                      <Controller
                        name={`educations.${index}.yearFrom`}
                        control={control}
                        rules={{
                          required: hasEducation ? "Start date is required" : false,
                          validate: (value) => {
                            if (!hasEducation) return true;
                            if (!value) return "Start date is required";
                            
                            const date = new Date(value);
                            if (isNaN(date.getTime())) return "Invalid date format";

                            const currentYear = new Date().getFullYear();
                            const year = date.getFullYear();
                            if (year < 1950 || year > currentYear + 5) {
                              return `Year must be between 1950 and ${currentYear + 5}`;
                            }
                            return true;
                          },
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <DatePicker
                              selected={
                                field.value &&
                                !isNaN(new Date(field.value).getTime())
                                  ? new Date(field.value)
                                  : null
                              }
                              onChange={(date: Date | null) => {
                                if (!date || isNaN(date.getTime())) return;

                                const yyyy = date.getFullYear();
                                const mm = String(date.getMonth() + 1).padStart(
                                  2,
                                  "0",
                                );
                                const dd = String(date.getDate()).padStart(
                                  2,
                                  "0",
                                );

                                field.onChange(`${yyyy}-${mm}-${dd}`);
                              }}
                              dateFormat="dd/MM/yyyy"
                              showYearDropdown
                              showMonthDropdown
                              dropdownMode="select"
                              placeholderText="Select start date"
                              className={`w-full px-3 py-2 border ${
                                fieldState.error
                                  ? "border-red-500"
                                  : "border-gray-300"
                              } rounded-md focus:ring-blue-500 focus:border-blue-500`}
                            />
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <AlertCircle className="h-3 w-3" />
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        End Date <span className="text-gray-700">*</span>
                      </label>
                      <Controller
                        name={`educations.${index}.yearTo`}
                        control={control}
                        rules={{
                          required: hasEducation ? "End date is required" : false,
                          validate: (value) => {
                            if (!hasEducation) return true;
                            if (!value) return "End date is required";
                            
                            const date = new Date(value);
                            if (isNaN(date.getTime())) return "Invalid date format";

                            const yearFrom = watch(`educations.${index}.yearFrom`);
                            if (yearFrom) {
                              const fromDate = new Date(yearFrom);
                              if (date < fromDate) {
                                return "End date must be after start date";
                              }
                            }

                            const currentYear = new Date().getFullYear();
                            const year = date.getFullYear();
                            if (year < 1950 || year > currentYear + 10) {
                              return `Year must be between 1950 and ${currentYear + 10}`;
                            }
                            return true;
                          },
                        }}
                        render={({ field, fieldState }) => {
                          const startDate = watch(
                            `educations.${index}.yearFrom`,
                          );

                          return (
                            <>
                              <DatePicker
                                selected={
                                  field.value &&
                                  !isNaN(new Date(field.value).getTime())
                                    ? new Date(field.value)
                                    : null
                                }
                                onChange={(date: Date | null) => {
                                  if (!date || isNaN(date.getTime())) return;

                                  const yyyy = date.getFullYear();
                                  const mm = String(
                                    date.getMonth() + 1,
                                  ).padStart(2, "0");
                                  const dd = String(date.getDate()).padStart(
                                    2,
                                    "0",
                                  );

                                  field.onChange(`${yyyy}-${mm}-${dd}`);
                                }}
                                minDate={
                                  startDate &&
                                  !isNaN(new Date(startDate).getTime())
                                    ? new Date(startDate)
                                    : undefined
                                }
                                dateFormat="dd/MM/yyyy"
                                showYearDropdown
                                showMonthDropdown
                                dropdownMode="select"
                                placeholderText="Select end date"
                                className={`w-full px-3 py-2 border ${
                                  fieldState.error
                                    ? "border-red-500"
                                    : "border-gray-300"
                                } rounded-md focus:ring-blue-500 focus:border-blue-500`}
                              />
                              {fieldState.error && (
                                <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                  <AlertCircle className="h-3 w-3" />
                                  {fieldState.error.message}
                                </p>
                              )}
                            </>
                          );
                        }}
                      />
                    </div>
                  </div>

                  {dateError && (
                    <div className="mt-3 p-2 bg-red-50 border border-red-200 rounded text-red-600 text-sm">
                      ⚠️ End date must be after start date
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {errors.educations && !Array.isArray(errors.educations) && (
          <p className="text-red-500 text-sm mt-2 flex items-center gap-1">
            <AlertCircle className="h-4 w-4" />
            {errors.educations.message as string}
          </p>
        )}
      </div>

      {/* Language Skills Section */}
      <div className="space-y-4 pt-6 border-t border-gray-200">
        <div className="flex items-center justify-between">
          <h3 className="font-medium text-gray-900 flex items-center gap-2">
            <Languages size={20} />
            Language Skills {hasLanguage && <span className="text-red-500 text-sm">(Required)</span>}
          </h3>
          <Button
            type="button"
            onClick={addLanguageSkill}
            size="sm"
            className="gap-2"
          >
            <Plus size={16} />
            Add Language
          </Button>
        </div>

        {languageFields.length === 0 ? (
          <div className="text-center py-6 border border-dashed border-gray-300 rounded-lg">
            <p className="text-gray-500">No language skills added yet</p>
            <p className="text-sm text-gray-400 mt-2">
              Optional - Add your language proficiencies
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {languageFields.map((field, index) => (
              <div
                key={field.id}
                className="border border-gray-200 rounded-lg p-4 bg-gray-50"
              >
                <div className="flex justify-between items-center mb-3">
                  <span className="text-sm font-medium text-gray-700">
                    Language {index + 1}
                  </span>
                  <Button
                    type="button"
                    onClick={() => removeLanguage(index)}
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:text-red-700 hover:bg-red-50 h-8 px-2"
                  >
                    <Trash2 size={14} className="mr-1" />
                    Remove
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">
                      Language <span className="text-gray-700">*</span>
                    </label>
                    <Controller
                      name={`languageSkills.${index}.language`}
                      control={control}
                      rules={{
                        required: hasLanguage ? "Language is required" : false,
                      }}
                      render={({ field, fieldState }) => (
                        <>
                          <select
                            {...field}
                            value={field.value || ""}
                            className={`w-full px-3 py-2 border ${
                              fieldState.error ? "border-red-500" : "border-gray-300"
                            } rounded-md`}
                          >
                            <option value="">Select language</option>
                            {availableLanguages.map((lang) => (
                              <option key={lang} value={lang}>
                                {lang}
                              </option>
                            ))}
                          </select>
                          {fieldState.error && (
                            <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                              <AlertCircle className="h-3 w-3" />
                              {fieldState.error.message}
                            </p>
                          )}
                        </>
                      )}
                    />
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Speak <span className="text-gray-700">*</span>
                      </label>
                      <Controller
                        name={`languageSkills.${index}.speak`}
                        control={control}
                        rules={{
                          required: hasLanguage ? "Speaking proficiency is required" : false,
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <select
                              {...field}
                              value={field.value || ""}
                              className={`w-full px-3 py-2 border ${
                                fieldState.error ? "border-red-500" : "border-gray-300"
                              } rounded-md`}
                            >
                              <option value="">Select proficiency</option>
                              {proficiencyLevels.map((level) => (
                                <option key={level.value} value={level.value}>
                                  {level.label}
                                </option>
                              ))}
                            </select>
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <AlertCircle className="h-3 w-3" />
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Read <span className="text-gray-700">*</span>
                      </label>
                      <Controller
                        name={`languageSkills.${index}.read`}
                        control={control}
                        rules={{
                          required: hasLanguage ? "Reading proficiency is required" : false,
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <select
                              {...field}
                              value={field.value || ""}
                              className={`w-full px-3 py-2 border ${
                                fieldState.error ? "border-red-500" : "border-gray-300"
                              } rounded-md`}
                            >
                              <option value="">Select proficiency</option>
                              {proficiencyLevels.map((level) => (
                                <option key={level.value} value={level.value}>
                                  {level.label}
                                </option>
                              ))}
                            </select>
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <AlertCircle className="h-3 w-3" />
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Write <span className="text-gray-700">*</span>
                      </label>
                      <Controller
                        name={`languageSkills.${index}.write`}
                        control={control}
                        rules={{
                          required: hasLanguage ? "Writing proficiency is required" : false,
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <select
                              {...field}
                              value={field.value || ""}
                              className={`w-full px-3 py-2 border ${
                                fieldState.error ? "border-red-500" : "border-gray-300"
                              } rounded-md`}
                            >
                              <option value="">Select proficiency</option>
                              {proficiencyLevels.map((level) => (
                                <option key={level.value} value={level.value}>
                                  {level.label}
                                </option>
                              ))}
                            </select>
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                                <AlertCircle className="h-3 w-3" />
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Computer Skills Section */}
      <div className="space-y-4 pt-6 border-t border-gray-200">
        <div className="flex items-center justify-between">
          <h3 className="font-medium text-gray-900 flex items-center gap-2">
            <Cpu size={20} />
            Computer Skills {hasComputer && <span className="text-red-500 text-sm">(Required)</span>}
          </h3>
          <Button
            type="button"
            onClick={addComputerSkill}
            size="sm"
            className="gap-2"
          >
            <Plus size={16} />
            Add Skill
          </Button>
        </div>

        {computerFields.length === 0 ? (
          <div className="text-center py-6 border border-dashed border-gray-300 rounded-lg">
            <p className="text-gray-500">No computer skills added yet</p>
            <p className="text-sm text-gray-400 mt-2">
              Optional - Add your computer skills
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {computerFields.map((field, index) => (
              <div
                key={field.id}
                className="flex items-center gap-3 border border-gray-200 rounded-lg p-3 bg-white"
              >
                <div className="flex-1 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">
                      Skill Name <span className="text-gray-700">*</span>
                    </label>
                    <Controller
                      name={`computerSkills.${index}.skillName`}
                      control={control}
                      rules={{
                        required: hasComputer ? "Skill name is required" : false,
                        minLength: hasComputer ? {
                          value: 1,
                          message: "Skill name must be at least 1 character",
                        } : undefined,
                      }}
                      render={({ field, fieldState }) => (
                        <>
                          <input
                            {...field}
                            value={field.value || ""}
                            className={`w-full px-3 py-2 border ${
                              fieldState.error ? "border-red-500" : "border-gray-300"
                            } rounded-md`}
                            placeholder="Skill name (e.g., Microsoft Excel)"
                          />
                          {fieldState.error && (
                            <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                              <AlertCircle className="h-3 w-3" />
                              {fieldState.error.message}
                            </p>
                          )}
                        </>
                      )}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">
                      Proficiency <span className="text-gray-700">*</span>
                    </label>
                    <Controller
                      name={`computerSkills.${index}.proficiency`}
                      control={control}
                      rules={{
                        required: hasComputer ? "Proficiency level is required" : false,
                      }}
                      render={({ field, fieldState }) => (
                        <>
                          <select
                            {...field}
                            value={field.value || ""}
                            className={`w-full px-3 py-2 border ${
                              fieldState.error ? "border-red-500" : "border-gray-300"
                            } rounded-md`}
                          >
                            <option value="">Select proficiency</option>
                            {skillLevels.map((level) => (
                              <option key={level.value} value={level.value}>
                                {level.label}
                              </option>
                            ))}
                          </select>
                          {fieldState.error && (
                            <p className="text-red-500 text-xs mt-1 flex items-center gap-1">
                              <AlertCircle className="h-3 w-3" />
                              {fieldState.error.message}
                            </p>
                          )}
                        </>
                      )}
                    />
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={() => removeComputer(index)}
                  variant="ghost"
                  size="sm"
                  className="text-red-600 hover:text-red-700 hover:bg-red-50 mt-6"
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SkillsEducationEdit;