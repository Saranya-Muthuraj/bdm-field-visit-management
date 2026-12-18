import { notFound } from "next/navigation";
import VisitDetailClient from "@/components/visit/VisitDetailClient";
import { getVisitById } from "@/lib/visits.mjs";

export const dynamic = "force-dynamic";

export default async function VisitDetailPage({ params }) {
  const { id } = await params;

  let visit;
  try {
    visit = await getVisitById(id);
  } catch {
    notFound();
  }

  return <VisitDetailClient initialVisit={visit} />;
}
