/**
 * @file my-cvs.tsx
 * @description Route thin wrapper cho trang Quản lý CV (/candidate/cvs — FC-82).
 * Sửa triệt để lỗi 404 từ dropdown điều hướng ứng viên.
 */
import type { MetaFunction } from "react-router";
import { CvManagementView } from "~/features/candidate/components/cv-management/CvManagementView";

export const meta: MetaFunction = () => [
  { title: "CV của tôi | FutureCV" },
  {
    name: "description",
    content:
      "Quản lý CV PDF cá nhân để trích xuất kỹ năng và đối chiếu với các vị trí tuyển dụng trên FutureCV.",
  },
];

export default function MyCvsPage() {
  return <CvManagementView />;
}
