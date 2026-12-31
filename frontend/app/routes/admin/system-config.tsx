import type { MetaFunction } from "react-router";
import { ComingSoon } from "~/components/shared/ComingSoon";

export const meta: MetaFunction = () => [
  { title: "Cấu hình hệ thống | FutureCV" },
  {
    name: "description",
    content: "Trang cấu hình hệ thống dành cho quản trị viên FutureCV.",
  },
];

export default function SystemConfigPage() {
  return (
    <ComingSoon
      title="Cấu hình hệ thống"
      description="Các tùy chọn cấu hình hệ thống đang được hoàn thiện và sẽ sớm ra mắt."
      backTo="/admin"
      backLabel="Quay lại Tổng quan"
    />
  );
}
