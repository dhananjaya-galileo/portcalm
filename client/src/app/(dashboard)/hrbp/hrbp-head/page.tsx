import { redirect } from "next/navigation";

/**
 * HRBP Head has one dashboard URL: /hrbp-head/dashboard.
 * Dashboard content is role-dynamic (Head view vs HRBP view).
 */
export default function Page() {
  redirect("/hrbp-head/dashboard");
}
