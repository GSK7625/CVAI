/**
 * @file job-detail.tsx
 * @description Route xem chi tiết việc làm ứng viên.
 * @architecture Thin Route Pattern (≤ 20 dòng): Ủy quyền toàn bộ UI cho JobDetailView.
 */

import { useParams, type MetaFunction } from "react-router";
import { JobDetailView } from "~/features/candidate/components/job-detail/JobDetailView";

export const meta: MetaFunction = () => [
  { title: "Chi tiết việc làm | FutureCV" },
  {
    name: "description",
    content:
      "Xem chi tiết mô tả công việc, yêu cầu ứng viên, quyền lợi và thông tin công ty trên FutureCV.",
  },
];

export default function JobDetailPage() {
  const { jobId = "" } = useParams();
  return <JobDetailView jobId={jobId} />;
}
