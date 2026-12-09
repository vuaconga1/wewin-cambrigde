import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/app/api/auth/authOptions";
import { VocabularyManagementClient } from "@/app/components/vocabulary/vocabulary-management-client";
import { isStaffSession } from "@/app/components/class-management/staff";

export default async function VocabularyManagementPage() {
  const session = await getServerSession(authOptions);

  if (!session) redirect("/login");
  if (!isStaffSession(session)) redirect("/");

  return <VocabularyManagementClient />;
}