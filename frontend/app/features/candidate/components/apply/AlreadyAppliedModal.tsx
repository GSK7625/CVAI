/**
 * @file AlreadyAppliedModal.tsx
 * @description Modal thông báo lỗi 409 khi ứng viên đã nộp hồ sơ trước đó (FC-81a).
 * @architecture Modal chuyển hướng xem danh sách đơn ứng tuyển tại /candidate/applications.
 */

import { Modal } from "~/components/ui";
import { Button } from "~/components/ui/Button";

interface AlreadyAppliedModalProps {
  open: boolean;
  onClose: () => void;
  jobTitle: string;
  onNavigateApplications: () => void;
}

export function AlreadyAppliedModal({
  open,
  onClose,
  jobTitle,
  onNavigateApplications,
}: AlreadyAppliedModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Thông báo ứng tuyển">
      <div className="py-2">
        <p className="text-sm text-ink-variant leading-relaxed">
          Bạn đã nộp hồ sơ ứng tuyển cho công việc <strong className="text-navy">{jobTitle}</strong> trước đó.
          Hồ sơ của bạn đang được nhà tuyển dụng xem xét.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row justify-end gap-3">
          <Button variant="secondary" size="sm" className="min-h-10" onClick={onClose}>
            Đóng
          </Button>
          <Button variant="primary" size="sm" className="min-h-10" onClick={onNavigateApplications}>
            Đến danh sách ứng tuyển
          </Button>
        </div>
      </div>
    </Modal>
  );
}
