/**
 * @file JobSearchBar.tsx
 * @description Khung tìm kiếm việc làm độc lập (từ khóa + dropdown địa điểm tùy biến + nút tìm kiếm).
 * @architecture Uncontrolled/Local-state cho từ khóa tới khi submit; chọn địa điểm kích hoạt submit ngay.
 */

import {
  useState,
  useEffect,
  useMemo,
  useRef,
  useId,
  memo,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  IconSearch,
  IconMapPin,
  IconChevronDown,
  IconCheck,
  IconX,
} from "@tabler/icons-react";
import { Button } from "~/components/ui/Button";
import type { LookupOption } from "../../types";

export interface JobSearchBarProps {
  keyword: string;
  locationId?: string;
  locations?: LookupOption[];
  loadingLocations?: boolean;
  className?: string;
  onSubmit: (v: { keyword: string; locationId?: string }) => void;
}

const ALL_LOCATION_OPTION: LookupOption = { id: "", name: "Tất cả địa điểm" };

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();
}

export const JobSearchBar = memo(function JobSearchBar({
  keyword,
  locationId,
  locations = [],
  loadingLocations = false,
  className = "",
  onSubmit,
}: JobSearchBarProps) {
  const [localKeyword, setLocalKeyword] = useState(keyword);
  const [localLocationId, setLocalLocationId] = useState(locationId ?? "");
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const listboxId = useId();
  const pickerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const keyboardNavRef = useRef(false);

  useEffect(() => {
    setLocalKeyword(keyword);
  }, [keyword]);

  useEffect(() => {
    setLocalLocationId(locationId ?? "");
  }, [locationId]);

  const showSearch = locations.length > 6;

  const filteredOptions = useMemo(() => {
    const normalizedQuery = normalizeSearchText(locationQuery);
    const allOptions = [ALL_LOCATION_OPTION, ...locations];
    if (!normalizedQuery) return allOptions;
    return allOptions.filter((opt) =>
      normalizeSearchText(opt.name).includes(normalizedQuery),
    );
  }, [locations, locationQuery]);

  const selectedLabel = useMemo(() => {
    if (!localLocationId) return ALL_LOCATION_OPTION.name;
    return (
      locations.find((loc) => loc.id === localLocationId)?.name ??
      ALL_LOCATION_OPTION.name
    );
  }, [locations, localLocationId]);

  // Reset filter query when closing popover
  useEffect(() => {
    if (!locationOpen) {
      setLocationQuery("");
      return;
    }
    const selectedIdx = filteredOptions.findIndex(
      (opt) => opt.id === localLocationId,
    );
    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
    if (showSearch) {
      requestAnimationFrame(() =>
        filterInputRef.current?.focus({ preventScroll: true }),
      );
    }
    // Only run when popover opens/closes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationOpen]);

  // Keep highlighted option within bounds after filtering
  useEffect(() => {
    if (!locationOpen) return;
    if (highlightedIndex >= filteredOptions.length) {
      setHighlightedIndex(0);
    }
  }, [filteredOptions.length, highlightedIndex, locationOpen]);

  // Scroll highlighted option into view only during keyboard navigation
  useEffect(() => {
    if (!locationOpen || !keyboardNavRef.current) return;
    keyboardNavRef.current = false;
    optionRefs.current[highlightedIndex]?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex, locationOpen]);

  // Close popover on outside click
  useEffect(() => {
    if (!locationOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setLocationOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [locationOpen]);

  const handleSubmit = (e?: FormEvent) => {
    e?.preventDefault();
    setLocationOpen(false);
    onSubmit({
      keyword: localKeyword.trim(),
      locationId: localLocationId || undefined,
    });
  };

  const handleLocationSelect = (newLocId: string) => {
    setLocalLocationId(newLocId);
    setLocationOpen(false);
    triggerRef.current?.focus();
    onSubmit({
      keyword: localKeyword.trim(),
      locationId: newLocId || undefined,
    });
  };

  const handlePickerKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape") {
      if (locationOpen) {
        e.preventDefault();
        e.stopPropagation();
        setLocationOpen(false);
        triggerRef.current?.focus();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!locationOpen) {
        setLocationOpen(true);
        return;
      }
      if (filteredOptions.length === 0) return;
      keyboardNavRef.current = true;
      setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!locationOpen) {
        setLocationOpen(true);
        return;
      }
      if (filteredOptions.length === 0) return;
      keyboardNavRef.current = true;
      setHighlightedIndex((prev) =>
        prev <= 0 ? filteredOptions.length - 1 : prev - 1,
      );
      return;
    }

    if (e.key === "Enter" && locationOpen) {
      e.preventDefault();
      e.stopPropagation();
      const option = filteredOptions[highlightedIndex];
      if (option) {
        handleLocationSelect(option.id);
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="location-search-region"
      className={`flex w-full flex-col gap-2 rounded-lg border border-border-subtle bg-surface p-2 shadow-overlay md:flex-row md:items-center md:gap-0 ${className}`}
    >
      {/* Keyword input segment */}
      <div className="flex flex-grow items-center rounded-default border-b border-border-subtle px-3 transition-colors focus-within:bg-surface-low focus-within:ring-2 focus-within:ring-gold/50 md:border-b-0">
        <IconSearch
          size={20}
          stroke={1.6}
          className="mr-3 shrink-0 text-ink-muted"
          aria-hidden="true"
        />
        <input
          type="text"
          value={localKeyword}
          onChange={(e) => setLocalKeyword(e.target.value)}
          placeholder="Tìm kiếm việc làm, công ty..."
          className="w-full border-none bg-transparent py-3 text-body text-ink ring-0 placeholder:text-ink-muted focus:outline-none focus:ring-0 focus-visible:outline-none"
          aria-label="Từ khóa tìm kiếm"
        />
      </div>

      <span
        aria-hidden="true"
        className="hidden h-7 w-px shrink-0 bg-border-subtle md:block"
      />

      {/* Custom Location Picker */}
      <div
        ref={pickerRef}
        onKeyDown={handlePickerKeyDown}
        className="relative border-b border-border-subtle md:w-56 md:shrink-0 md:border-b-0"
      >
        <button
          ref={triggerRef}
          type="button"
          disabled={loadingLocations}
          aria-haspopup="listbox"
          aria-expanded={locationOpen}
          aria-controls={listboxId}
          aria-label="Địa điểm"
          onClick={() => setLocationOpen((prev) => !prev)}
          className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-default px-3 py-2.5 text-left text-body text-ink transition-colors hover:bg-surface-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-60 ${
            locationOpen ? "bg-surface-low" : "bg-transparent"
          }`}
        >
          <IconMapPin
            size={20}
            stroke={1.6}
            className="shrink-0 text-ink-muted"
            aria-hidden="true"
          />
          <span className="flex-1 truncate text-body font-normal text-ink">
            {selectedLabel}
          </span>
          <IconChevronDown
            size={18}
            stroke={1.8}
            aria-hidden="true"
            className={`shrink-0 text-ink-muted transition-transform duration-200 ${
              locationOpen ? "rotate-180 text-gold-text" : ""
            }`}
          />
        </button>

        <AnimatePresence>
          {locationOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -3, scale: 0.99, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="absolute left-0 right-0 top-full z-dropdown mt-2 min-w-[260px] origin-top overflow-hidden rounded-lg border border-border-subtle bg-surface shadow-overlay"
            >
            {showSearch && (
              <div className="border-b border-border-subtle p-2">
                <div className="flex items-center gap-2 rounded-default border border-border-strong bg-surface-low px-2.5 transition-colors focus-within:border-gold focus-within:bg-surface focus-within:ring-2 focus-within:ring-gold/25">
                  <IconSearch
                    size={16}
                    stroke={1.8}
                    className="shrink-0 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    ref={filterInputRef}
                    type="text"
                    value={locationQuery}
                    onChange={(e) => {
                      setLocationQuery(e.target.value);
                      setHighlightedIndex(0);
                    }}
                    placeholder="Tìm tỉnh/thành, quận..."
                    aria-label="Lọc địa điểm"
                    className="h-9 w-full border-none bg-transparent text-label text-ink placeholder:text-ink-muted focus:outline-none focus-visible:outline-none"
                  />
                  {locationQuery && (
                    <button
                      type="button"
                      aria-label="Xóa từ khóa lọc địa điểm"
                      onClick={() => {
                        setLocationQuery("");
                        setHighlightedIndex(0);
                        filterInputRef.current?.focus();
                      }}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-high hover:text-ink"
                    >
                      <IconX size={14} stroke={2} />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div
              id={listboxId}
              role="listbox"
              aria-label="Danh sách địa điểm"
              className="scrollbar-thin max-h-64 overflow-y-auto overscroll-contain p-1.5"
            >
              {filteredOptions.length === 0 ? (
                <p className="px-3 py-4 text-center text-label-sm font-normal text-ink-muted">
                  Không tìm thấy địa điểm phù hợp
                </p>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = opt.id === localLocationId;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={opt.id || "__all__"}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleLocationSelect(opt.id)}
                      className={`flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-default px-3 py-2 text-left text-label transition-colors ${
                        isSelected
                          ? "bg-navy/10 font-semibold text-navy"
                          : isHighlighted
                            ? "bg-surface-low text-navy"
                            : "font-normal text-ink hover:bg-surface-low"
                      }`}
                    >
                      <span className="truncate">{opt.name}</span>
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
                })
              )}
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Button
        type="submit"
        variant="accent"
        size="lg"
        className="shrink-0 font-semibold md:ml-2 md:px-8"
      >
        Tìm kiếm
      </Button>
    </form>
  );
});
