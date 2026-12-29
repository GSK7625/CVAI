/**
 * @file job-search.tsx
 * @description Route công khai tìm kiếm danh sách việc làm (/jobs).
 * @architecture Thin Route Pattern (≤ 20 dòng): Ủy quyền toàn bộ UI cho JobListView.
 */

import type { MetaFunction } from "react-router";
import { JobListView } from "~/features/candidate/components/job-list/JobListView";

export const meta: MetaFunction = () => [
  { title: "Tìm việc làm | FutureCV" },
  {
    name: "description",
    content:
      "Khám phá cơ hội nghề nghiệp mới nhất, lọc theo ngành nghề, mức lương và địa điểm trên FutureCV.",
  },
];

export default function JobListPage() {
  return <JobListView />;
}
