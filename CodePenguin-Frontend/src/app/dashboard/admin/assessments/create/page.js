"use client";
import CreateAssessmentForm from "@/components/assessment/CreateAssessmentForm";

export default function AdminCreateAssessmentPage() {
  return <CreateAssessmentForm role="admin" basePath="/dashboard/admin/assessments" />;
}
