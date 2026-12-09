import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/app/api/auth/authOptions";
import { UserManagementClient } from "@/app/components/users/user-management-client";
import { isStaffSession } from "@/app/components/class-management/staff";

export default async function UserManagementPage() {
  const session = await getServerSession(authOptions);

  if (!session) redirect("/login");
  if (!isStaffSession(session)) redirect("/");

  return <UserManagementClient currentUserId={session.user.id} />;
}