import { redirect } from "next/navigation";

// middleware.ts already redirects any authenticated session (role + token_exp
// cookies) away from "/" to its role-specific dashboard, so this page only
// ever runs for unauthenticated visitors.
export default async function Page() {
  redirect("/login");
}
