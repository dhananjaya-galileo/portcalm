"use client";

import {
  UseFormRegister,
  FieldErrors,
  Control,
  Controller,
} from "react-hook-form";
import { EmployeeOnboardingForm } from "@/types/candidate-onboarding-form";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardHeader, CardContent, CardTitle } from "@/components/ui/card";
import {
  User,
  Languages,
  Monitor,
  Briefcase,
  GraduationCap,
  Heart,
  Users,
} from "lucide-react";

interface Props {
  register: UseFormRegister<any>;
  errors: FieldErrors<EmployeeOnboardingForm>;
  control: Control<EmployeeOnboardingForm>;
}

export default function AdditionalInfoStep({
  register,
  errors,
  control,
}: Props) {
  return (
    <div className="space-y-8">
      {/* Section Grid - Modern Layout */}
      <div className="grid lg:grid-cols-2 gap-8">
        {/* Left Column */}
        <div className="space-y-8">
          {/* ================= EMERGENCY CONTACT ================= */}
          <Card className="border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <User className="h-5 w-5 text-blue-600" />
                </div>
                <CardTitle className="text-lg font-semibold text-gray-800">
                  Emergency Contact
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="grid gap-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-gray-700">
                      Contact Person
                    </Label>
                    <Input
                      {...register("emergencyContact.name")}
                      placeholder="Full name"
                      className="focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-gray-700">
                      Relationship
                    </Label>
                    <Input
                      {...register("emergencyContact.relationship")}
                      placeholder="e.g., Spouse, Parent"
                      className="focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-gray-700">
                      Mobile Number
                    </Label>
                    <Input
                      {...register("emergencyContact.mobile")}
                      placeholder="+1 (555) 000-0000"
                      className="focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-gray-700">
                      Office Number
                    </Label>
                    <Input
                      {...register("emergencyContact.officeNumber")}
                      placeholder="Optional"
                      className="focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Email Address
                  </Label>
                  <Input
                    {...register("emergencyContact.email")}
                    placeholder="contact@example.com"
                    className="focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Address
                  </Label>
                  <Input
                    {...register("emergencyContact.address")}
                    placeholder="Complete address"
                    className="focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ================= COMPUTER SKILLS ================= */}
          <Card className="border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="bg-gradient-to-r from-purple-50 to-pink-50 border-b">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 rounded-lg">
                  <Monitor className="h-5 w-5 text-purple-600" />
                </div>
                <CardTitle className="text-lg font-semibold text-gray-800">
                  Computer Skills
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-6">
              <Controller
                name="computerSkills"
                control={control}
                render={({ field }) => (
                  <RadioGroup
                    onValueChange={field.onChange}
                    value={typeof field.value === "string" ? field.value : ""}
                    className="flex flex-col md:flex-row gap-4"
                  >
                    {[
                      {
                        value: "Very Good",
                        color: "bg-green-100 text-green-800 border-green-300",
                      },
                      {
                        value: "Good",
                        color: "bg-blue-100 text-blue-800 border-blue-300",
                      },
                      {
                        value: "Fair",
                        color:
                          "bg-yellow-100 text-yellow-800 border-yellow-300",
                      },
                    ].map(({ value, color }) => (
                      <div key={value} className="flex-1">
                        <RadioGroupItem
                          value={value}
                          id={`computer-${value}`}
                          className="peer sr-only"
                        />
                        <Label
                          htmlFor={`computer-${value}`}
                          className={`flex flex-col items-center justify-center p-4 border-2 rounded-xl cursor-pointer transition-all hover:scale-[1.02] peer-data-[state=checked]:ring-2 peer-data-[state=checked]:ring-purple-500 peer-data-[state=checked]:${color}`}
                        >
                          <span className="text-lg font-semibold">{value}</span>
                          <span className="text-sm text-gray-600 mt-1">
                            {value === "Very Good"
                              ? "Expert Level"
                              : value === "Good"
                                ? "Proficient"
                                : "Basic Skills"}
                          </span>
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                )}
              />
            </CardContent>
          </Card>

          {/* ================= HEALTH DECLARATION ================= */}
          <Card className="border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="bg-gradient-to-r from-red-50 to-orange-50 border-b">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-red-100 rounded-lg">
                  <Heart className="h-5 w-5 text-red-600" />
                </div>
                <CardTitle className="text-lg font-semibold text-gray-800">
                  Health Declaration
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
              <div className="space-y-4">
                <div className="space-y-3">
                  <Label className="text-sm font-medium text-gray-700">
                    Any Physical Disability?
                  </Label>
                  <RadioGroup
                    {...register("physicalDisability")}
                    className="flex gap-4"
                  >
                    {["Yes", "No"].map((option) => (
                      <div key={option} className="flex items-center">
                        <RadioGroupItem
                          value={option}
                          id={`disability-${option}`}
                          className="peer"
                        />
                        <Label
                          htmlFor={`disability-${option}`}
                          className="ml-2 px-4 py-2 rounded-lg cursor-pointer peer-data-[state=checked]:bg-red-50 peer-data-[state=checked]:text-red-700 peer-data-[state=checked]:font-medium"
                        >
                          {option}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </div>
                <Input
                  {...register("physicalDisabilityDetails")}
                  placeholder="If yes, please provide details"
                  className="focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="space-y-4">
                <div className="space-y-3">
                  <Label className="text-sm font-medium text-gray-700">
                    Any Major Illness?
                  </Label>
                  <RadioGroup
                    {...register("majorIllness")}
                    className="flex gap-4"
                  >
                    {["Yes", "No"].map((option) => (
                      <div key={option} className="flex items-center">
                        <RadioGroupItem
                          value={option}
                          id={`illness-${option}`}
                          className="peer"
                        />
                        <Label
                          htmlFor={`illness-${option}`}
                          className="ml-2 px-4 py-2 rounded-lg cursor-pointer peer-data-[state=checked]:bg-red-50 peer-data-[state=checked]:text-red-700 peer-data-[state=checked]:font-medium"
                        >
                          {option}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </div>
                <Input
                  {...register("majorIllnessDetails")}
                  placeholder="If yes, please provide details"
                  className="focus:ring-2 focus:ring-red-500"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column */}
        <div className="space-y-8">
          {/* ================= LINGUISTIC SKILLS ================= */}
          <Card className="border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="bg-gradient-to-r from-emerald-50 to-teal-50 border-b">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-100 rounded-lg">
                  <Languages className="h-5 w-5 items-center text-emerald-600" />
                </div>
                <CardTitle className="text-lg font-semibold text-gray-800">
                  Linguistic Skills
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="">
              <div className="grid md:grid-cols-3 gap-6">
                {[
                  { key: "speak", label: "Speaking" },
                  { key: "read", label: "Reading" },
                  { key: "write", label: "Writing" },
                ].map(({ key, label }) => (
                  <div key={key} className="space-y-4">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium text-gray-700">
                        {label}
                      </Label>
                    </div>
                    <Controller
                      name={`linguisticSkills.${key}` as any}
                      control={control}
                      render={({ field }) => (
                        <RadioGroup
                          onValueChange={field.onChange}
                          value={field.value}
                          className="space-y-2"
                        >
                          {["Very Good", "Good", "Fair"].map((level) => (
                            <div
                              key={level}
                              className="flex items-center space-x-3"
                            >
                              <RadioGroupItem
                                value={level}
                                id={`${key}-${level}`}
                                className="data-[state=checked]:bg-emerald-500"
                              />
                              <Label
                                htmlFor={`${key}-${level}`}
                                className="text-sm text-gray-600"
                              >
                                {level}
                              </Label>
                            </div>
                          ))}
                        </RadioGroup>
                      )}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* ================= EMPLOYMENT HISTORY ================= */}
          <Card className="border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="bg-gradient-to-r from-amber-50 to-orange-50 border-b">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-100 rounded-lg">
                  <Briefcase className="h-5 w-5 text-amber-600" />
                </div>
                <CardTitle className="text-lg font-semibold text-gray-800">
                  Employment History
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Company Name
                  </Label>
                  <Input
                    {...register("employmentHistory.companyName")}
                    placeholder="Current/Previous employer"
                    className="focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Position Held
                  </Label>
                  <Input
                    {...register("employmentHistory.positionHeld")}
                    placeholder="Your role"
                    className="focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Employment Period
                  </Label>
                  <Input
                    {...register("employmentHistory.periodOfEmployment")}
                    placeholder="MM/YYYY - MM/YYYY"
                    className="focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Salary Drawn
                  </Label>
                  <Input
                    {...register("employmentHistory.salary")}
                    placeholder="Annual/ monthly salary"
                    className="focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Supervisor
                  </Label>
                  <Input
                    {...register("employmentHistory.supervisor")}
                    placeholder="Supervisor name"
                    className="focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Contact Number
                  </Label>
                  <Input
                    {...register("employmentHistory.contactNumber")}
                    placeholder="Company phone"
                    className="focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="md:col-span-2 space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Reason for Leaving
                  </Label>
                  <Input
                    {...register("employmentHistory.reasonForLeaving")}
                    placeholder="Brief reason"
                    className="focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ================= REFERENCES ================= */}
          <Card className="border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
            <CardHeader className="bg-gradient-to-r from-indigo-50 to-blue-50 border-b">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-100 rounded-lg">
                  <Users className="h-5 w-5 text-indigo-600" />
                </div>
                <CardTitle className="text-lg font-semibold text-gray-800">
                  Personal References
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Name
                  </Label>
                  <Input
                    {...register("referenceName")}
                    placeholder="Reference name"
                    className="focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Designation
                  </Label>
                  <Input
                    {...register("referenceDesignation")}
                    placeholder="Job title"
                    className="focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Contact Number
                  </Label>
                  <Input
                    {...register("referenceContact")}
                    placeholder="Phone number"
                    className="focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    Email Address
                  </Label>
                  <Input
                    {...register("referenceEmail")}
                    placeholder="reference@example.com"
                    className="focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ================= EDUCATION - Full Width ================= */}
      <Card className="border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
        <CardHeader className="bg-gradient-to-r from-violet-50 to-purple-50 border-b">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-violet-100 rounded-lg">
              <GraduationCap className="h-5 w-5 text-violet-600" />
            </div>
            <CardTitle className="text-lg font-semibold text-gray-800">
              Educational Qualifications
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="space-y-4">
            <div className="grid grid-cols-12 gap-4 text-sm font-medium text-gray-500 pb-2 border-b">
              <div className="col-span-3">Education Level</div>
              <div className="col-span-4">Institution</div>
              <div className="col-span-2">Year From</div>
              <div className="col-span-2">Year To</div>
              <div className="col-span-1"></div>
            </div>

            {[
              { level: "Primary", color: "bg-blue-50" },
              { level: "Secondary", color: "bg-emerald-50" },
              { level: "Advanced Level", color: "bg-amber-50" },
              { level: "Higher", color: "bg-purple-50" },
              { level: "Professional", color: "bg-rose-50" },
            ].map(({ level, color }, index) => (
              <div
                key={level}
                className={`grid grid-cols-12 gap-4 items-center p-3 rounded-lg ${color}`}
              >
                <div className="col-span-3">
                  <span className="font-medium text-gray-700">{level}</span>
                </div>
                <div className="col-span-4">
                  <Input
                    {...register(`education.${level}.institution` as any)}
                    placeholder="School/University name"
                    className="border-gray-300 focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    {...register(`education.${level}.yearFrom` as any)}
                    placeholder="YYYY"
                    className="border-gray-300 focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div className="col-span-2">
                  <Input
                    {...register(`education.${level}.yearTo` as any)}
                    placeholder="YYYY"
                    className="border-gray-300 focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div className="col-span-1 flex justify-center">
                  <div className="h-2 w-2 rounded-full bg-gray-300"></div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
