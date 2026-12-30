"use client";

import { Controller, useFieldArray } from "react-hook-form";
import { GraduationCap, BookOpen, Languages, Cpu } from "lucide-react";
import DatePicker from "react-datepicker";

interface SkillsEducationStepProps {
  control: any;
  errors: any;
  watch: any;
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

const SkillsEducationStep = ({
  control,
  errors,
  watch,
}: SkillsEducationStepProps) => {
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

  return (
    <div className="space-y-8">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-blue-800 text-sm">
          <strong>Education is optional:</strong> You can add education
          qualifications if you have any. Language and Computer skills are also
          optional.
        </p>
      </div>

      {/* Education Section - OPTIONAL */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-medium text-gray-900 flex items-center gap-2">
            <GraduationCap size={20} />
            Education Qualifications (Optional)
          </h3>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={addEducation}
              className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
            >
              <BookOpen size={16} />
              Add Education
            </button>
          </div>
        </div>

        {educationFields.length === 0 ? (
          <div className="text-center py-8 border-2 border-dashed border-gray-300 rounded-lg">
            <GraduationCap className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">No education entries added yet</p>
            <p className="text-sm text-gray-400 mt-2">
              Optional - Add your education qualifications
            </p>
            <button
              type="button"
              onClick={addEducation}
              className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
            >
              Add First Education
            </button>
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
                    {/* REMOVED the disabled condition - always allow removal */}
                    <button
                      type="button"
                      onClick={() => removeEducation(index)}
                      className="text-red-500 hover:text-red-700 text-sm flex items-center gap-1"
                    >
                      Remove
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Education Level
                      </label>
                      <Controller
                        name={`educations.${index}.educationType`}
                        control={control}
                        rules={{
                          validate: (value) => {
                            // Only validate if any field has data
                            const institution = watch(
                              `educations.${index}.institution`,
                            );
                            const yearFrom = watch(
                              `educations.${index}.yearFrom`,
                            );
                            const yearTo = watch(`educations.${index}.yearTo`);

                            const hasAnyData =
                              value?.trim() ||
                              institution?.trim() ||
                              yearFrom?.trim() ||
                              yearTo?.trim();

                            if (hasAnyData && !value?.trim()) {
                              return "Education level is required when adding education";
                            }
                            return true;
                          },
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <select
                              {...field}
                              className={`w-full px-3 py-2 border ${fieldState.error ? "border-red-500" : "border-gray-300"} rounded-md focus:ring-blue-500 focus:border-blue-500`}
                            >
                              <option value="">Select level</option>
                              {educationLevels.map((level) => (
                                <option key={level.value} value={level.value}>
                                  {level.label}
                                </option>
                              ))}
                            </select>
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1">
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Institution Name
                      </label>
                      <Controller
                        name={`educations.${index}.institution`}
                        control={control}
                        rules={{
                          validate: (value) => {
                            // Only validate if any field has data
                            const educationType = watch(
                              `educations.${index}.educationType`,
                            );
                            const yearFrom = watch(
                              `educations.${index}.yearFrom`,
                            );
                            const yearTo = watch(`educations.${index}.yearTo`);

                            const hasAnyData =
                              educationType?.trim() ||
                              value?.trim() ||
                              yearFrom?.trim() ||
                              yearTo?.trim();

                            if (hasAnyData && !value?.trim()) {
                              return "Institution name is required when adding education";
                            }
                            if (
                              hasAnyData &&
                              value?.trim() &&
                              value.trim().length < 2
                            ) {
                              return "Institution name must be at least 2 characters";
                            }
                            return true;
                          },
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <input
                              {...field}
                              className={`w-full px-3 py-2 border ${fieldState.error ? "border-red-500" : "border-gray-300"} rounded-md focus:ring-blue-500 focus:border-blue-500`}
                              placeholder="University name"
                            />
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1">
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Start Date
                      </label>
                      <Controller
                        name={`educations.${index}.yearFrom`}
                        control={control}
                        rules={{
                          validate: (value) => {
                            const educationType = watch(
                              `educations.${index}.educationType`,
                            );
                            const institution = watch(
                              `educations.${index}.institution`,
                            );
                            const yearTo = watch(`educations.${index}.yearTo`);

                            const hasAnyData =
                              educationType?.trim() ||
                              institution?.trim() ||
                              value?.trim() ||
                              yearTo?.trim();

                            if (hasAnyData && !value?.trim()) {
                              return "Start date is required when adding education";
                            }

                            if (value?.trim()) {
                              const date = new Date(value);
                              if (isNaN(date.getTime()))
                                return "Invalid date format";

                              const currentYear = new Date().getFullYear();
                              const year = date.getFullYear();
                              if (year < 1950 || year > currentYear + 5) {
                                return `Year must be between 1950 and ${currentYear + 5}`;
                              }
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
                              <p className="text-red-500 text-xs mt-1">
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        End Date
                      </label>
                      <Controller
                        name={`educations.${index}.yearTo`}
                        control={control}
                        rules={{
                          validate: (value) => {
                            const educationType = watch(
                              `educations.${index}.educationType`,
                            );
                            const institution = watch(
                              `educations.${index}.institution`,
                            );
                            const yearFrom = watch(
                              `educations.${index}.yearFrom`,
                            );

                            const hasAnyData =
                              educationType?.trim() ||
                              institution?.trim() ||
                              yearFrom?.trim() ||
                              value?.trim();

                            if (hasAnyData && !value?.trim()) {
                              return "End date is required when adding education";
                            }

                            if (value?.trim()) {
                              const date = new Date(value);
                              if (isNaN(date.getTime()))
                                return "Invalid date format";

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
                                <p className="text-red-500 text-xs mt-1">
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
          <p className="text-red-500 text-sm mt-2">
            {errors.educations.message}
          </p>
        )}
      </div>

      {/* Rest of the component remains the same... */}
      {/* Language Skills Section - OPTIONAL */}
      <div className="space-y-4 pt-6 border-t border-gray-200">
        <div className="flex items-center justify-between">
          <h3 className="font-medium text-gray-900 flex items-center gap-2">
            <Languages size={20} />
            Language Skills (Optional)
          </h3>
          <button
            type="button"
            onClick={addLanguageSkill}
            className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
          >
            Add Language
          </button>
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
                  <button
                    type="button"
                    onClick={() => removeLanguage(index)}
                    className="text-red-500 hover:text-red-700"
                  >
                    Remove
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-600 mb-1">
                      Language
                    </label>
                    <Controller
                      name={`languageSkills.${index}.language`}
                      control={control}
                      rules={{
                        validate: (value) => {
                          const speak = watch(`languageSkills.${index}.speak`);
                          const read = watch(`languageSkills.${index}.read`);
                          const write = watch(`languageSkills.${index}.write`);

                          const hasAnyData =
                            value?.trim() ||
                            speak?.trim() ||
                            read?.trim() ||
                            write?.trim();

                          if (hasAnyData && !value?.trim()) {
                            return "Language is required when adding language skill";
                          }
                          return true;
                        },
                      }}
                      render={({ field, fieldState }) => (
                        <>
                          <select
                            {...field}
                            className={`w-full px-3 py-2 border ${fieldState.error ? "border-red-500" : "border-gray-300"} rounded-md`}
                          >
                            <option value="">Select language</option>
                            {availableLanguages.map((lang) => (
                              <option key={lang} value={lang}>
                                {lang}
                              </option>
                            ))}
                          </select>
                          {fieldState.error && (
                            <p className="text-red-500 text-xs mt-1">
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
                        Speak
                      </label>
                      <Controller
                        name={`languageSkills.${index}.speak`}
                        control={control}
                        rules={{
                          validate: (value) => {
                            const language = watch(
                              `languageSkills.${index}.language`,
                            );
                            const read = watch(`languageSkills.${index}.read`);
                            const write = watch(
                              `languageSkills.${index}.write`,
                            );

                            const hasAnyData =
                              language?.trim() ||
                              value?.trim() ||
                              read?.trim() ||
                              write?.trim();

                            if (hasAnyData && !value?.trim()) {
                              return "Speaking proficiency is required when adding language skill";
                            }
                            return true;
                          },
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <select
                              {...field}
                              className={`w-full px-3 py-2 border ${fieldState.error ? "border-red-500" : "border-gray-300"} rounded-md`}
                            >
                              <option value="">Select proficiency</option>
                              {proficiencyLevels.map((level) => (
                                <option key={level.value} value={level.value}>
                                  {level.label}
                                </option>
                              ))}
                            </select>
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1">
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Read
                      </label>
                      <Controller
                        name={`languageSkills.${index}.read`}
                        control={control}
                        rules={{
                          validate: (value) => {
                            const language = watch(
                              `languageSkills.${index}.language`,
                            );
                            const speak = watch(
                              `languageSkills.${index}.speak`,
                            );
                            const write = watch(
                              `languageSkills.${index}.write`,
                            );

                            const hasAnyData =
                              language?.trim() ||
                              speak?.trim() ||
                              value?.trim() ||
                              write?.trim();

                            if (hasAnyData && !value?.trim()) {
                              return "Reading proficiency is required when adding language skill";
                            }
                            return true;
                          },
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <select
                              {...field}
                              className={`w-full px-3 py-2 border ${fieldState.error ? "border-red-500" : "border-gray-300"} rounded-md`}
                            >
                              <option value="">Select proficiency</option>
                              {proficiencyLevels.map((level) => (
                                <option key={level.value} value={level.value}>
                                  {level.label}
                                </option>
                              ))}
                            </select>
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1">
                                {fieldState.error.message}
                              </p>
                            )}
                          </>
                        )}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-600 mb-1">
                        Write
                      </label>
                      <Controller
                        name={`languageSkills.${index}.write`}
                        control={control}
                        rules={{
                          validate: (value) => {
                            const language = watch(
                              `languageSkills.${index}.language`,
                            );
                            const speak = watch(
                              `languageSkills.${index}.speak`,
                            );
                            const read = watch(`languageSkills.${index}.read`);

                            const hasAnyData =
                              language?.trim() ||
                              speak?.trim() ||
                              read?.trim() ||
                              value?.trim();

                            if (hasAnyData && !value?.trim()) {
                              return "Writing proficiency is required when adding language skill";
                            }
                            return true;
                          },
                        }}
                        render={({ field, fieldState }) => (
                          <>
                            <select
                              {...field}
                              className={`w-full px-3 py-2 border ${fieldState.error ? "border-red-500" : "border-gray-300"} rounded-md`}
                            >
                              <option value="">Select proficiency</option>
                              {proficiencyLevels.map((level) => (
                                <option key={level.value} value={level.value}>
                                  {level.label}
                                </option>
                              ))}
                            </select>
                            {fieldState.error && (
                              <p className="text-red-500 text-xs mt-1">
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

      {/* Computer Skills Section - OPTIONAL */}
      <div className="space-y-4 pt-6 border-t border-gray-200">
        <div className="flex items-center justify-between">
          <h3 className="font-medium text-gray-900 flex items-center gap-2">
            <Cpu size={20} />
            Computer Skills (Optional)
          </h3>
          <button
            type="button"
            onClick={addComputerSkill}
            className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
          >
            Add Skill
          </button>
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
                    <Controller
                      name={`computerSkills.${index}.skillName`}
                      control={control}
                      rules={{
                        validate: (value) => {
                          const proficiency = watch(
                            `computerSkills.${index}.proficiency`,
                          );

                          const hasAnyData =
                            value?.trim() || proficiency?.trim();

                          if (hasAnyData && !value?.trim()) {
                            return "Skill name is required when adding computer skill";
                          }
                          if (
                            hasAnyData &&
                            value?.trim() &&
                            value.trim().length < 1
                          ) {
                            return "Skill name must be at least 1 characters";
                          }
                          return true;
                        },
                      }}
                      render={({ field, fieldState }) => (
                        <>
                          <input
                            {...field}
                            className={`w-full px-3 py-2 border ${fieldState.error ? "border-red-500" : "border-gray-300"} rounded-md`}
                            placeholder="Skill name (e.g., Microsoft Excel)"
                          />
                          {fieldState.error && (
                            <p className="text-red-500 text-xs mt-1">
                              {fieldState.error.message}
                            </p>
                          )}
                        </>
                      )}
                    />
                  </div>
                  <div>
                    <Controller
                      name={`computerSkills.${index}.proficiency`}
                      control={control}
                      rules={{
                        validate: (value) => {
                          const skillName = watch(
                            `computerSkills.${index}.skillName`,
                          );

                          const hasAnyData = skillName?.trim() || value?.trim();

                          if (hasAnyData && !value?.trim()) {
                            return "Proficiency level is required when adding computer skill";
                          }
                          return true;
                        },
                      }}
                      render={({ field, fieldState }) => (
                        <>
                          <select
                            {...field}
                            className={`w-full px-3 py-2 border ${fieldState.error ? "border-red-500" : "border-gray-300"} rounded-md`}
                          >
                            <option value="">Select proficiency</option>
                            {skillLevels.map((level) => (
                              <option key={level.value} value={level.value}>
                                {level.label}
                              </option>
                            ))}
                          </select>
                          {fieldState.error && (
                            <p className="text-red-500 text-xs mt-1">
                              {fieldState.error.message}
                            </p>
                          )}
                        </>
                      )}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeComputer(index)}
                  className="text-red-500 hover:text-red-700 p-1"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Summary */}
      <div className="pt-6 border-t border-gray-200">
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div className="text-center p-3 bg-blue-50 rounded-lg">
            <div className="font-medium text-gray-900">
              {educationFields.length}
            </div>
            <div className="text-gray-600">Education Entries</div>
            <div className="text-gray-400 text-xs mt-1">Optional</div>
          </div>
          <div className="text-center p-3 bg-gray-50 rounded-lg">
            <div className="font-medium text-gray-900">
              {languageFields.length}
            </div>
            <div className="text-gray-600">Languages</div>
            <div className="text-gray-400 text-xs mt-1">Optional</div>
          </div>
          <div className="text-center p-3 bg-gray-50 rounded-lg">
            <div className="font-medium text-gray-900">
              {computerFields.length}
            </div>
            <div className="text-gray-600">Computer Skills</div>
            <div className="text-gray-400 text-xs mt-1">Optional</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SkillsEducationStep;
