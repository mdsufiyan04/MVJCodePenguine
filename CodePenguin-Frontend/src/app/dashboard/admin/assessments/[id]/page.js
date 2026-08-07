"use client";
import { AssessmentDetailPage } from "../../../super-admin/assessments/[id]/page";

export default function AdminAssessmentDetailPage() {
    return <AssessmentDetailPage role="admin" basePath="/dashboard/admin/assessments" />;
}
