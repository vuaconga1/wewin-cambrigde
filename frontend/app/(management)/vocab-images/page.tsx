import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/app/api/auth/authOptions";
import { VocabImagesReviewClient } from "@/app/components/vocabulary/vocab-images-review-client";
import { isStaffSession } from "@/app/components/class-management/staff";

export default async function VocabImagesReviewPage() {
  const session = await getServerSession(authOptions);

  if (!session) redirect("/login");
  if (!isStaffSession(session)) redirect("/");

  return <VocabImagesReviewClient />;
}