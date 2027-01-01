/**
 * @file JobSortSelect.tsx
 * @description Dropdown sắp xếp việc làm tùy biến đồng bộ phong cách Midnight & Gold với JobSearchBar.
 * @architecture Controlled accessible listbox với hỗ trợ bàn phím đầy đủ và motion/react AnimatePresence.
 */

import {
  useState,
  useEffect,
  useRef,
  useId,
  memo,
  type KeyboardEvent,
} from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  IconSortDescending,
  IconChevronDown,
  IconCheck,
} from "@tabler/icons-react";

export interface JobSortSelectProps {
  value: string;
  onChange: (value: string) => void;
}

const SORT_OPTIONS = [
  { value: "newest", label: "Mới nhất" },
  { value: "salary_desc", label: "Lương cao nhất" },
  { value: "deadline", label: "Hạn nộp gần nhất" },
] as const;

export const JobSortSelect = memo(function JobSortSelect({
  value,
  onChange,
}: JobSortSelectProps) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const labelId = useId();
  const valueId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selectedOption =
    SORT_OPTIONS.find((opt) => opt.value === value) ?? SORT_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const selectedIdx = SORT_OPTIONS.findIndex((opt) => opt.value === value);
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const handleSelect = (newValue: string) => {
    setOpen(false);
    triggerRef.current?.focus();
    if (newValue !== value) {
      onChange(newValue);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setHighlightedIndex((prev) => (prev + 1) % SORT_OPTIONS.length);
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setHighlightedIndex((prev) =>
        prev <= 0 ? SORT_OPTIONS.length - 1 : prev - 1,
      );
      return;
    }

    if (e.key === "Enter" || e.key === " ") {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        const opt = SORT_OPTIONS[highlightedIndex];
        if (opt) handleSelect(opt.value);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      onKeyDown={handleKeyDown}
      className="flex items-center gap-2 text-body-sm"
    >
      <IconSortDescending
        size={18}
        stroke={1.6}
        className="shrink-0 text-ink-muted"
        aria-hidden="true"
      />
      <span id={labelId} className="sr-only text-ink-variant sm:not-sr-only">
        Sắp xếp:
      </span>
      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-labelledby={`${labelId} ${valueId}`}
          onClick={() => setOpen((prev) => !prev)}
          className={`flex min-h-11 min-w-[168px] cursor-pointer items-center justify-between gap-2 rounded-default border bg-surface px-3 py-1.5 text-label text-ink transition-colors hover:border-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:min-h-9 ${
            open ? "border-navy bg-surface-low" : "border-border-strong"
          }`}
        >
          <span id={valueId} className="truncate font-medium">
            {selectedOption.label}
          </span>
          <IconChevronDown
            size={16}
            stroke={1.8}
            aria-hidden="true"
            className={`shrink-0 text-ink-muted transition-transform duration-200 ${
              open ? "rotate-180 text-gold-text" : ""
            }`}
          />
        </button>

        <AnimatePresence>
          {open && (
            <motion.div
              id={listboxId}
              role="listbox"
              aria-label="Tùy chọn sắp xếp"
              initial={{ opacity: 0, y: -4, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{
                opacity: 0,
                y: -3,
                scale: 0.99,
                transition: { duration: 0.12, ease: [0.4, 0, 1, 1] },
              }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="absolute right-0 top-full z-dropdown mt-1.5 min-w-[184px] origin-top rounded-lg border border-border-subtle bg-surface p-1.5 shadow-overlay"
            >
              {SORT_OPTIONS.map((opt, idx) => {
                const isSelected = opt.value === selectedOption.value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelect(opt.value)}
                    className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-default px-3 py-2 text-left text-label transition-colors sm:min-h-9 ${
                      isSelected
                        ? "bg-navy/10 font-semibold text-navy"
                        : isHighlighted
                          ? "bg-surface-low text-navy"
                          : "font-normal text-ink hover:bg-surface-low"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <IconCheck
                        size={16}
                        stroke={2.2}
                        className="shrink-0 text-gold-text"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
});
