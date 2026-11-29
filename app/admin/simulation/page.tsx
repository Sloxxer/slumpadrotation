import { redirect } from "next/navigation";

// Simuleringen har flyttat till debugpanelen.
export default function SimulationPage() {
  redirect("/admin/debug?tab=simulation");
}
