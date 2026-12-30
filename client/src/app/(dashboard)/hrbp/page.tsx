import { redirect } from "next/navigation";

export default function Page() {
  // Common HR entry point for HRBP, HRBP_HEAD, SENIOR_MANAGER_HR
  redirect("/hrbp/dashboard");
}
