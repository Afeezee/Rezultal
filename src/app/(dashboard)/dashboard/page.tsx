import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/auth/context";
import { getRole, roleHome } from "@/lib/roles";

// Neutral entry point after sign-in.
//
// Important: a real lecturer/HOD may still carry the coarse Clerk role
// `admin` (for example, a college officer who also teaches). In that case the
// result-processing application should still open on the actionable staff
// workspace where assigned courses are listed and clickable, not on a generic
// admin home that hides the upload/publish flow.
export default async function DashboardIndex() {
  const staff = await currentStaff();
  if (staff) redirect("/staff");

  const role = await getRole();
  redirect(role ? roleHome[role] : "/onboarding");
}
