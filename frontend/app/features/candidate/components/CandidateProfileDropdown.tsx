/**
 * @file CandidateProfileDropdown.tsx
 * @description Popover tài khoản ứng viên trên Header (đã làm phẳng 3 nhóm tĩnh, đạt chuẩn WCAG AA & DESIGN.md).
 */

import { useState, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { motion } from "motion/react";
import {
  IconBriefcase,
  IconFileText,
  IconBell,
  IconMailCog,
  IconUser,
  IconUserShield,
  IconLock,
  IconShieldCheck,
  IconArrowRight,
  IconCamera,
  IconLoader2,
} from "@tabler/icons-react";
import { Avatar } from "~/components/ui/Avatar";
import { useAuthStore } from "~/stores/useAuthStore";
import { useUIStore } from "~/stores/useUIStore";
import { authService } from "~/features/auth/services/authService";
import { queryClient } from "~/lib/queryClient";
import { useCandidateProfile } from "~/features/candidate/hooks/useCandidateProfile";
import { useUploadCandidateAvatar } from "~/features/candidate/hooks/useUploadCandidateAvatar";
import { cn } from "~/lib/cn";

export interface CandidateProfileDropdownProps {
  id?: string;
  onClose: () => void;
  className?: string;
  triggerRef?: React.RefObject<HTMLElement | null>;
  onLockChange?: (locked: boolean) => void;
}

interface MenuItem {
  label: string;
  href: string;
  icon: typeof IconBriefcase;
  activeAliases?: readonly string[];
}

interface MenuSection {
  id: string;
  title: string;
  items: readonly MenuItem[];
}

const SECTIONS: readonly MenuSection[] = [
  {
    id: "career",
    title: "Hồ sơ & Việc làm",
    items: [
      {
        label: "Việc làm đã ứng tuyển",
        href: "/candidate/applications",
        icon: IconBriefcase,
      },
      {
        label: "CV của tôi",
        href: "/candidate/cvs",
        icon: IconFileText,
      },
    ],
  },
  {
    id: "notifications",
    title: "Thông báo & Email",
    items: [
      {
        label: "Cài đặt thông báo việc làm",
        href: "/candidate/job-alerts",
        icon: IconBell,
        activeAliases: ["/candidate/notifications"],
      },
      {
        label: "Cài đặt email từ nhà tuyển dụng",
        href: "/candidate/email-settings",
        icon: IconMailCog,
      },
    ],
  },
  {
    id: "account",
    title: "Cá nhân & Bảo mật",
    items: [
      {
        label: "Cài đặt thông tin cá nhân",
        href: "/candidate/personal-info",
        icon: IconUser,
      },
      {
        label: "Cài đặt bảo mật",
        href: "/candidate/security",
        icon: IconUserShield,
      },
      {
        label: "Đổi mật khẩu",
        href: "/candidate/change-password",
        icon: IconLock,
      },
    ],
  },
];

export function CandidateProfileDropdown({
  id,
  onClose,
  className,
  triggerRef,
  onLockChange,
}: CandidateProfileDropdownProps) {
  const dropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileDialogTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const showToast = useUIStore((s) => s.showToast);
  const uploadAvatarMutation = useUploadCandidateAvatar();
  const { displayName, email, avatarUrl, candidateId, isLoading } =
    useCandidateProfile();

  // Đồng bộ khóa tự đóng hover khi đang tải lên ảnh đại diện
  useEffect(() => {
    onLockChange?.(uploadAvatarMutation.isPending);
  }, [uploadAvatarMutation.isPending, onLockChange]);

  useEffect(() => {
    return () => {
      if (fileDialogTimerRef.current) clearTimeout(fileDialogTimerRef.current);
      onLockChange?.(false);
    };
  }, [onLockChange]);

  // Kích hoạt chọn file avatar và khóa hover auto-close khi hộp thoại OS mở
  const handleAvatarClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (uploadAvatarMutation.isPending) return;

    onLockChange?.(true);
    const releaseOnFocus = () => {
      if (fileDialogTimerRef.current) clearTimeout(fileDialogTimerRef.current);
      fileDialogTimerRef.current = setTimeout(() => {
        if (!uploadAvatarMutation.isPending) {
          onLockChange?.(false);
        }
      }, 300);
    };
    window.addEventListener("focus", releaseOnFocus, { once: true });
    fileInputRef.current?.click();
  };

  // Xử lý upload ảnh đại diện qua API thật
  const handleAvatarFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) {
      onLockChange?.(false);
      return;
    }

    e.target.value = "";

    const validMimeTypes = ["image/jpeg", "image/png", "image/jpg"];
    const validExtensions = [".jpg", ".jpeg", ".png"];
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (
      !validMimeTypes.includes(file.type.toLowerCase()) &&
      !validExtensions.includes(ext)
    ) {
      showToast("Ảnh đại diện phải có định dạng JPG hoặc PNG.", "error");
      onLockChange?.(false);
      return;
    }

    const maxSizeBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      showToast("Kích thước ảnh đại diện không được vượt quá 5MB.", "error");
      onLockChange?.(false);
      return;
    }

    try {
      await uploadAvatarMutation.mutateAsync(file);
      showToast("Cập nhật ảnh đại diện thành công!", "success");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Tải ảnh đại diện thất bại";
      showToast(message, "error");
    } finally {
      onLockChange?.(false);
    }
  };

  // Đóng khi click ngoài hoặc bấm phím Escape (khôi phục focus về trigger)
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef?.current?.contains(target)) return;
      if (dropdownRef.current && !dropdownRef.current.contains(target)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        triggerRef?.current?.focus();
      }
    };

    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, triggerRef]);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    try {
      const { refreshToken } = useAuthStore.getState();
      if (refreshToken) {
        try {
          await authService().logout(refreshToken);
        } catch {
          // Revoke best-effort
        }
      }
      onClose();
      logout();
      queryClient.removeQueries({ type: "all" });
      navigate("/");
    } finally {
      setIsLoggingOut(false);
    }
  };

  const idFormatted = candidateId
    ? candidateId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase()
    : null;

  return (
    <motion.div
      ref={dropdownRef}
      id={id}
      role="region"
      aria-label="Menu tài khoản"
      initial={{ opacity: 0, y: 6, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{
        opacity: 0,
        y: 4,
        scale: 0.99,
        transition: { duration: 0.14, ease: [0.4, 0, 1, 1] },
      }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        "absolute right-0 top-full z-dropdown mt-2 w-[min(336px,calc(100vw-2rem))]",
        "rounded-lg border border-border-subtle bg-surface shadow-overlay",
        className,
      )}
    >
      <div className="flex max-h-[calc(100dvh-6rem)] flex-col overflow-hidden rounded-lg bg-surface">
        {/* Header Block */}
        <div className="border-b border-border-subtle bg-surface-low p-4">
          <div className="flex items-start gap-3">
            {/* Avatar with Upload Capability */}
            <div className="group/avatar relative shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                className="hidden"
                onChange={handleAvatarFileChange}
              />
              <button
                type="button"
                onClick={handleAvatarClick}
                disabled={uploadAvatarMutation.isPending}
                aria-busy={uploadAvatarMutation.isPending}
                title="Nhấp để thay đổi ảnh đại diện (JPG/PNG, tối đa 5MB)"
                aria-label="Thay đổi ảnh đại diện"
                className={cn(
                  "relative block rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                  uploadAvatarMutation.isPending
                    ? "cursor-wait"
                    : "cursor-pointer",
                )}
              >
                <Avatar
                  src={avatarUrl}
                  name={displayName}
                  size="md"
                  className="border border-border-subtle shadow-surface transition-[filter] duration-200 group-hover/avatar:brightness-90"
                />

                {/* Hover & Loading Overlay */}
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-0 flex items-center justify-center rounded-full bg-navy/60 text-white transition-opacity duration-200",
                    uploadAvatarMutation.isPending
                      ? "opacity-100"
                      : "opacity-0 group-hover/avatar:opacity-100",
                  )}
                >
                  {uploadAvatarMutation.isPending ? (
                    <IconLoader2
                      size={18}
                      className="animate-spin text-gold"
                      aria-hidden="true"
                    />
                  ) : (
                    <IconCamera size={18} stroke={1.8} aria-hidden="true" />
                  )}
                </span>

                {/* Camera Badge Icon */}
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-surface text-navy shadow-surface ring-1 ring-border-subtle transition-colors duration-200 group-hover/avatar:bg-gold group-hover/avatar:text-navy",
                    uploadAvatarMutation.isPending && "bg-gold text-navy",
                  )}
                >
                  <IconCamera size={11} stroke={2} aria-hidden="true" />
                </span>
              </button>
            </div>

            <div className="min-w-0 flex-1">
              <p
                className="truncate text-body font-semibold text-navy"
                title={displayName}
              >
                {displayName}
              </p>
              <p
                className="mt-0.5 truncate text-label-sm font-normal text-ink-variant"
                title={email}
              >
                {email || (isLoading ? "Đang tải..." : "Chưa có email")}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-label-sm font-semibold text-success-text ring-1 ring-success/25">
                  <IconShieldCheck
                    size={13}
                    stroke={2}
                    aria-hidden="true"
                  />
                  Tài khoản đã xác thực
                </span>
                {idFormatted && (
                  <span className="rounded-tag border border-border-subtle bg-surface px-1.5 py-0.5 font-mono text-label-sm font-medium tabular-nums text-ink-variant">
                    ID {idFormatted}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Flattened Navigation Sections */}
        <nav
          aria-label="Điều hướng tài khoản ứng viên"
          className="scrollbar-thin flex-1 divide-y divide-border-subtle overflow-y-auto overscroll-contain px-2.5 py-2"
        >
          {SECTIONS.map((section, idx) => (
            <div
              key={section.id}
              className={cn(idx === 0 ? "pb-2" : "py-2", idx === SECTIONS.length - 1 && "pb-1")}
            >
              <p className="px-2.5 pb-1 text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
                {section.title}
              </p>
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const ItemIcon = item.icon;
                  const isActive =
                    location.pathname === item.href ||
                    Boolean(item.activeAliases?.includes(location.pathname));

                  return (
                    <li key={item.href}>
                      <Link
                        to={item.href}
                        onClick={onClose}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "group/link flex min-h-10 items-center justify-between gap-2 rounded-default px-2.5 py-2 text-label transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                          isActive
                            ? "bg-gold/15 font-semibold text-gold-text"
                            : "font-medium text-ink-variant hover:bg-surface-low hover:text-navy",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <ItemIcon
                            size={17}
                            stroke={1.7}
                            aria-hidden="true"
                            className={cn(
                              "shrink-0 transition-colors duration-150",
                              isActive
                                ? "text-gold-text"
                                : "text-ink-muted group-hover/link:text-navy",
                            )}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>

                        {isActive ? (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-gold-text"
                            aria-hidden="true"
                          />
                        ) : (
                          <IconArrowRight
                            size={14}
                            stroke={2}
                            aria-hidden="true"
                            className="shrink-0 text-ink-muted/0 transition-[transform,color] duration-200 ease-[var(--ease-out-soft)] group-hover/link:translate-x-0.5 group-hover/link:text-ink-muted"
                          />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Footer Action */}
        <div className="border-t border-border-subtle bg-surface-low/40 p-2.5">
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={() => {
              void handleLogout();
            }}
            className="flex min-h-10 w-full cursor-pointer items-center justify-center rounded-default border border-danger/25 bg-danger/5 px-4 py-2 text-label font-semibold text-danger transition-colors duration-150 hover:bg-danger hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:pointer-events-none disabled:opacity-60"
          >
            {isLoggingOut ? "Đang đăng xuất..." : "Đăng xuất"}
          </button>
        </div>
      </div>
    </motion.div>
  );
}
