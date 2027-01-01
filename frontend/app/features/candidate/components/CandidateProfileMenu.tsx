/**
 * @file CandidateProfileMenu.tsx
 * @description Component hoàn chỉnh gồm Avatar Trigger + Popover Menu tài khoản ứng viên.
 * Hỗ trợ hover, click, bàn phím (Escape trả focus) và tạm khóa tự đóng khi đang chọn/tải ảnh đại diện.
 */

import { useState, useRef, useEffect, useId, useCallback } from "react";
import { AnimatePresence } from "motion/react";
import { IconChevronDown } from "@tabler/icons-react";
import { Avatar } from "~/components/ui/Avatar";
import { useCandidateProfile } from "~/features/candidate/hooks/useCandidateProfile";
import { cn } from "~/lib/cn";
import { CandidateProfileDropdown } from "./CandidateProfileDropdown";

export interface CandidateProfileMenuProps {
  variant?: "navy" | "light";
  className?: string;
}

export function CandidateProfileMenu({
  variant = "navy",
  className,
}: CandidateProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { displayName, avatarUrl } = useCandidateProfile();

  const isNavy = variant === "navy";

  const handleClose = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setOpen(false);
  }, []);

  const handleMouseEnter = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setOpen(true);
  };

  const handleMouseLeave = () => {
    if (locked) return;
    timeoutRef.current = setTimeout(() => setOpen(false), 200);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={cn("relative inline-block", className)}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Menu hồ sơ của ${displayName}`}
        onClick={() => setOpen((v) => !v)}
        className="group relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        <Avatar
          src={avatarUrl}
          name={displayName}
          size="md"
          className={cn(
            "transition-transform duration-200 group-hover:scale-105",
            isNavy
              ? "border border-white/20 shadow-surface"
              : "border border-border-subtle shadow-surface",
          )}
        />
        <span
          aria-hidden="true"
          className={cn(
            "absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border shadow-surface transition-colors duration-200",
            isNavy
              ? "border-navy bg-navy-secondary text-white/90"
              : "border-border-subtle bg-surface text-ink-muted",
            open && (isNavy ? "text-gold" : "text-gold-text"),
          )}
        >
          <IconChevronDown
            size={11}
            stroke={2.5}
            aria-hidden="true"
            className={cn(
              "transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <CandidateProfileDropdown
            id={panelId}
            onClose={handleClose}
            triggerRef={triggerRef}
            onLockChange={setLocked}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
