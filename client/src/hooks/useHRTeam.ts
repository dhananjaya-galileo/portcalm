import { useState, useEffect, useCallback } from "react";
import { HRTeamResponse } from "@/types/division";

const dummyHRTeamData: HRTeamResponse = {
  hrbpTeam: [
    {
      id: "123e4567-e89b-12d3-a456-426614174000",
      name: "Sarah Johnson",
      email: "sarah.johnson@company.com",
      role: "HR Business Partner",
      department: "Human Resources",
    },
    {
      id: "123e4567-e89b-12d3-a456-426614174001",
      name: "Michael Chen",
      email: "michael.chen@company.com",
      role: "HR Business Partner",
      department: "Human Resources",
    },
    {
      id: "123e4567-e89b-12d3-a456-426614174002",
      name: "Priya Sharma",
      email: "priya.sharma@company.com",
      role: "HR Business Partner",
      department: "Human Resources",
    },
    {
      id: "123e4567-e89b-12d3-a456-426614174003",
      name: "David Wilson",
      email: "david.wilson@company.com",
      role: "HR Business Partner",
      department: "Human Resources",
    },
    {
      id: "123e4567-e89b-12d3-a456-426614174004",
      name: "Emma Rodriguez",
      email: "emma.rodriguez@company.com",
      role: "HR Business Partner",
      department: "Human Resources",
    },
  ],
  hrbpHeads: [
    {
      id: "223e4567-e89b-12d3-a456-426614174000",
      name: "Robert Miller",
      email: "robert.miller@company.com",
      role: "HRBP Lead",
      department: "Human Resources Leadership",
    },
    {
      id: "223e4567-e89b-12d3-a456-426614174001",
      name: "Jennifer Lee",
      email: "jennifer.lee@company.com",
      role: "HRBP Lead",
      department: "Human Resources Leadership",
    },
    {
      id: "223e4567-e89b-12d3-a456-426614174002",
      name: "Thomas Anderson",
      email: "thomas.anderson@company.com",
      role: "HRBP Lead",
      department: "Human Resources Leadership",
    },
  ],
  divisionHeads: [
    {
      id: "323e4567-e89b-12d3-a456-426614174000",
      name: "Elizabeth Taylor",
      email: "elizabeth.taylor@company.com",
      role: "Division Head",
      department: "HR Operations",
    },
    {
      id: "323e4567-e89b-12d3-a456-426614174001",
      name: "James Wilson",
      email: "james.wilson@company.com",
      role: "Division Head",
      department: "HR Operations",
    },
    {
      id: "323e4567-e89b-12d3-a456-426614174002",
      name: "Sophia Martinez",
      email: "sophia.martinez@company.com",
      role: "Division Head",
      department: "HR Operations",
    },
  ],
  divisionErTeam: [
    {
      id: "423e4567-e89b-12d3-a456-426614174000",
      name: "Alex Thompson",
      email: "alex.thompson@company.com",
      role: "Division ER",
      department: "HR Operations",
    },
    {
      id: "423e4567-e89b-12d3-a456-426614174001",
      name: "Olivia Brown",
      email: "olivia.brown@company.com",
      role: "Division ER",
      department: "HR Operations",
    },
    {
      id: "423e4567-e89b-12d3-a456-426614174002",
      name: "William Davis",
      email: "william.davis@company.com",
      role: "Division ER",
      department: "HR Operations",
    },
    {
      id: "423e4567-e89b-12d3-a456-426614174003",
      name: "Isabella Garcia",
      email: "isabella.garcia@company.com",
      role: "Division ER",
      department: "HR Operations",
    },
    {
      id: "423e4567-e89b-12d3-a456-426614174004",
      name: "Ethan Wilson",
      email: "ethan.wilson@company.com",
      role: "Division ER",
      department: "HR Operations",
    },
  ],
};

export const useHRTeam = () => {
  const [hrTeam, setHrTeam] = useState<HRTeamResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHRTeam = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      // In real app, replace with actual API call
      // const response = await fetch('/api/hr-team');
      // const data = await response.json();

      // Simulate API delay
      await new Promise((resolve) => setTimeout(resolve, 500));

      setHrTeam(dummyHRTeamData);
    } catch (err) {
      setError("Failed to load HR team data");
      console.error("Error fetching HR team:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHRTeam();
  }, [fetchHRTeam]);

  const refetch = () => {
    fetchHRTeam();
  };

  return {
    hrTeam,
    isLoading,
    error,
    refetch,
  };
};
