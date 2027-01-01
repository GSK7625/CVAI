/**
 * @file MobileFilterSheet.tsx
 * @description Drawer/Modal bộ lọc cho màn hình mobile/tablet (< 1024px) đạt chuẩn focus-trap, Escape và motion/react.
 */

import { useEffect, useId, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { IconX, IconFilter, IconRotate2 } from "@tabler/icons-react";
import { Button } from "~/components/ui/Button";
import { JobListFilters } from "./JobListFilters";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface MobileFilterSheetProps {
  isOpen: boolean;
  onClose: () => void;
  categoryId?: string;
  locationId?: string;
  employmentTypeId?: string;
  salaryMin?: number;
  salaryMax?: number;
  onFilterChange: (updates: {
    categoryId?: string;
    locationId?: string;
    employmentTypeId?: string;
    salaryMin?: number;
    salaryMax?: number;
  }) => void;
  onClearAll: () => void;
  hasActiveFilters: boolean;
  activeCount: number;
}

export function MobileFilterSheet({
  isOpen,
  onClose,
  categoryId,
  locationId,
  employmentTypeId,
  salaryMin,
  salaryMax,
  onFilterChange,
  onClearAll,
  hasActiveFilters,
  activeCount,
}: MobileFilterSheetProps) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    const rafId = requestAnimationFrame(() => {
      const sheet = sheetRef.current;
      if (!sheet) return;
      const focusables = sheet.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      (focusables[0] ?? sheet).focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab" && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          e.preventDefault();
          sheetRef.current.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            document.activeElement === sheetRef.current
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
      previousFocus?.focus?.();
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-overlay flex lg:hidden">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.14 } }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-navy/50 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Sheet Container */}
          <motion.div
            ref={sheetRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{
              x: "100%",
              transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
            }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-modal ml-auto flex h-full w-full max-w-xs flex-col bg-surface shadow-overlay focus:outline-none sm:max-w-sm"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
              <h2
                id={titleId}
                className="flex items-center gap-2 text-body-md font-bold text-navy"
              >
                <IconFilter
                  size={20}
                  stroke={1.8}
                  className="text-gold"
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  Bộ lọc{activeCount > 0 ? ` (${activeCount})` : ""}
                </span>
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng bộ lọc"
                className="flex h-11 w-11 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-low hover:text-navy"
              >
                <IconX size={20} stroke={1.8} aria-hidden="true" />
              </button>
            </div>

            {/* Filters Body */}
            <div className="scrollbar-thin flex-1 overflow-y-auto overscroll-contain p-4">
              <JobListFilters
                embedded
                categoryId={categoryId}
                locationId={locationId}
                employmentTypeId={employmentTypeId}
                salaryMin={salaryMin}
                salaryMax={salaryMax}
                onFilterChange={onFilterChange}
                onClearAll={onClearAll}
                hasActiveFilters={hasActiveFilters}
              />
            </div>

            {/* Footer Actions */}
            <div className="flex items-center gap-3 border-t border-border-subtle p-4">
              {hasActiveFilters && (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={onClearAll}
                  className="flex-1 gap-1.5"
                >
                  <IconRotate2 size={16} stroke={1.6} aria-hidden="true" />
                  <span>Xóa tất cả</span>
                </Button>
              )}
              <Button
                variant="accent"
                size="md"
                onClick={onClose}
                className="flex-1 font-semibold"
              >
                Áp dụng
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
