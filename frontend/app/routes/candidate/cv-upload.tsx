/**
 * @file cv-upload.tsx
 * @description Route chính cho trang Tải CV lên (/cv/upload).
 * @architecture Thin Route Pattern: Ủy quyền toàn bộ UI cho CvUploadView.
 */

import type { ClientLoaderFunctionArgs, MetaFunction } from "react-router";
import { requireRole } from "~/guards/requireRole";
import { CvUploadView } from "~/features/candidate/components/cv-upload/CvUploadView";

export const clientLoader = ({ request }: ClientLoaderFunctionArgs) => {
  const url = new URL(request.url);
  const returnTo = `${url.pathname}${url.search}`;
  const { user } = requireRole(["candidate"], returnTo);
  return { user };
};

export const meta: MetaFunction = () => [
  { title: "Tải CV lên | FutureCV" },
  {
    name: "description",
    content:
      "Tải lên CV cá nhân dạng PDF để hệ thống FutureCV trích xuất kỹ năng và đối chiếu với các vị trí tuyển dụng.",
  },
];

export default function CvUploadPage() {
  return <CvUploadView />;
}
