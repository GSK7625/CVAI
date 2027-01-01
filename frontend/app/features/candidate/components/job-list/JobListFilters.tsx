/**
 * @file JobListFilters.tsx
 * @description Sidebar bộ lọc tìm kiếm việc làm (desktop) và nội dung nhúng trong MobileFilterSheet kết nối với Master Data.
 * @architecture Dumb/Controlled component — toàn bộ trạng thái đẩy lên URL search params.
 * Bố cục single-scroll, block-flow space-y-1 chống chồng chữ khi label nhiều dòng, hỗ trợ tìm kiếm và progressive disclosure cho ngành nghề.
 */

import { memo, useState, useMemo } from "react";
import {
  IconFilter,
  IconRotate2,
  IconBolt,
  IconSearch,
  IconX,
} from "@tabler/icons-react";
import { useJobMasterData } from "../../hooks/useJobMasterData";
import { Button } from "~/components/ui/Button";

// TODO(FC-80): Bật lại khi backend triển khai param ExperienceYearsMax trong JobFilterRequest
const EXPERIENCE_FILTER_ENABLED = false;
const CATEGORY_SEARCH_THRESHOLD = 6;

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim();
}

interface JobListFiltersProps {
  categoryId?: string;
  locationId?: string;
  employmentTypeId?: string;
  salaryMin?: number;
  salaryMax?: number;
  embedded?: boolean;
  onFilterChange: (updates: {
    categoryId?: string;
    locationId?: string;
    employmentTypeId?: string;
    salaryMin?: number;
    salaryMax?: number;
  }) => void;
  onClearAll: () => void;
  hasActiveFilters: boolean;
}

const SALARY_RANGES = [
  { label: "Tất cả mức lương", min: undefined, max: undefined },
  { label: "Dưới 10 triệu", min: undefined, max: 10_000_000 },
  { label: "10 - 20 triệu", min: 10_000_000, max: 20_000_000 },
  { label: "20 - 35 triệu", min: 20_000_000, max: 35_000_000 },
  { label: "Trên 35 triệu", min: 35_000_000, max: undefined },
];

export const JobListFilters = memo(function JobListFilters({
  categoryId,
  employmentTypeId,
  salaryMin,
  salaryMax,
  embedded = false,
  onFilterChange,
  onClearAll,
  hasActiveFilters,
}: JobListFiltersProps) {
  const { data: masterData, isLoading } = useJobMasterData();
  const [categoryQuery, setCategoryQuery] = useState("");

  const namePrefix = embedded ? "mobile-filter-" : "desktop-filter-";
  const optionClass = `flex w-full cursor-pointer items-start gap-2.5 rounded-default px-2.5 text-body-sm leading-snug transition-colors hover:bg-surface-low ${
    embedded ? "min-h-11 py-2.5" : "py-2"
  }`;
  const radioClass = "mt-[3px] h-4 w-4 shrink-0 accent-navy";

  const isCurrentSalary = (min?: number, max?: number) => {
    return salaryMin === min && salaryMax === max;
  };

  const allCategories = useMemo(
    () => masterData?.categories ?? [],
    [masterData?.categories],
  );
  const trimmedCategoryQuery = categoryQuery.trim();
  const showCategoryControls = allCategories.length > CATEGORY_SEARCH_THRESHOLD;

  const filteredCategories = useMemo(() => {
    if (!trimmedCategoryQuery) return allCategories;
    const normalizedQuery = normalizeSearchText(trimmedCategoryQuery);
    return allCategories.filter((cat) =>
      normalizeSearchText(cat.name).includes(normalizedQuery),
    );
  }, [allCategories, trimmedCategoryQuery]);

  const filterGroups = (
    <>
      {import.meta.env.DEV && masterData?.isDemoFallback && (
        <div className="flex items-center gap-1.5 rounded-default border border-warning/20 bg-warning/10 px-2.5 py-1.5 text-label-sm font-medium text-warning-text">
          <IconBolt size={14} stroke={2} className="shrink-0" aria-hidden="true" />
          <span>Chế độ demo: Đang dùng bộ lọc mẫu</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col gap-4 animate-pulse">
          <div className="h-4 w-24 rounded-tag bg-surface-low" />
          <div className="h-9 rounded-default bg-surface-low" />
          <div className="h-24 rounded-default bg-surface-low" />
          <div className="h-4 w-24 rounded-tag bg-surface-low" />
          <div className="h-20 rounded-default bg-surface-low" />
        </div>
      ) : (
        <>
          {/* Ngành nghề / Danh mục */}
          <div>
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2.5 text-label font-bold text-navy">
                Ngành nghề
              </legend>

              {showCategoryControls && (
                <div className="mb-2.5 flex items-center gap-2 rounded-default border border-border-strong bg-surface-low px-2.5 transition-colors focus-within:border-gold focus-within:bg-surface focus-within:ring-2 focus-within:ring-gold/25">
                  <IconSearch
                    size={15}
                    stroke={1.8}
                    className="shrink-0 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={categoryQuery}
                    onChange={(e) => setCategoryQuery(e.target.value)}
                    placeholder="Tìm ngành nghề..."
                    aria-label="Tìm ngành nghề"
                    className="h-9 w-full border-none bg-transparent text-body-sm text-ink placeholder:text-ink-muted focus:outline-none focus-visible:outline-none"
                  />
                  {categoryQuery && (
                    <button
                      type="button"
                      onClick={() => setCategoryQuery("")}
                      aria-label="Xóa từ khóa lọc ngành nghề"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-default text-ink-muted transition-colors hover:bg-surface-high hover:text-ink"
                    >
                      <IconX size={14} stroke={2} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              <div className="scrollbar-thin max-h-64 space-y-1 overflow-y-auto overscroll-contain pr-1.5">
                {!trimmedCategoryQuery && (
                  <label className={optionClass}>
                    <input
                      type="radio"
                      name={`${namePrefix}category`}
                      checked={!categoryId}
                      onChange={() => onFilterChange({ categoryId: undefined })}
                      className={radioClass}
                    />
                    <span
                      className={`min-w-0 flex-1 break-words ${
                        !categoryId ? "font-semibold text-navy" : "text-ink-variant"
                      }`}
                    >
                      Tất cả ngành nghề
                    </span>
                  </label>
                )}

                {filteredCategories.length === 0 ? (
                  <p className="px-2.5 py-2 text-label-sm font-normal text-ink-muted">
                    Không tìm thấy ngành nghề phù hợp
                  </p>
                ) : (
                  filteredCategories.map((cat) => (
                    <label key={cat.id} className={optionClass}>
                      <input
                        type="radio"
                        name={`${namePrefix}category`}
                        checked={categoryId === cat.id}
                        onChange={() => onFilterChange({ categoryId: cat.id })}
                        className={radioClass}
                      />
                      <span
                        className={`min-w-0 flex-1 break-words ${
                          categoryId === cat.id
                            ? "font-semibold text-navy"
                            : "text-ink-variant"
                        }`}
                      >
                        {cat.name}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </fieldset>
          </div>

          {/* Mức lương */}
          <div className="border-t border-border-subtle pt-4">
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2.5 text-label font-bold text-navy">
                Mức lương
              </legend>
              <div className="space-y-1">
                {SALARY_RANGES.map((sal, idx) => {
                  const active = isCurrentSalary(sal.min, sal.max);
                  return (
                    <label key={idx} className={optionClass}>
                      <input
                        type="radio"
                        name={`${namePrefix}salary`}
                        checked={active}
                        onChange={() =>
                          onFilterChange({ salaryMin: sal.min, salaryMax: sal.max })
                        }
                        className={radioClass}
                      />
                      <span
                        className={`min-w-0 flex-1 break-words ${
                          active ? "font-semibold text-navy" : "text-ink-variant"
                        }`}
                      >
                        {sal.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {/* Hình thức làm việc */}
          <div className="border-t border-border-subtle pt-4">
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2.5 text-label font-bold text-navy">
                Hình thức làm việc
              </legend>
              <div className="space-y-1">
                <label className={optionClass}>
                  <input
                    type="radio"
                    name={`${namePrefix}employmentType`}
                    checked={!employmentTypeId}
                    onChange={() =>
                      onFilterChange({ employmentTypeId: undefined })
                    }
                    className={radioClass}
                  />
                  <span
                    className={`min-w-0 flex-1 break-words ${
                      !employmentTypeId
                        ? "font-semibold text-navy"
                        : "text-ink-variant"
                    }`}
                  >
                    Tất cả hình thức
                  </span>
                </label>

                {masterData?.employmentTypes.map((type) => (
                  <label key={type.id} className={optionClass}>
                    <input
                      type="radio"
                      name={`${namePrefix}employmentType`}
                      checked={employmentTypeId === type.id}
                      onChange={() =>
                        onFilterChange({ employmentTypeId: type.id })
                      }
                      className={radioClass}
                    />
                    <span
                      className={`min-w-0 flex-1 break-words ${
                        employmentTypeId === type.id
                          ? "font-semibold text-navy"
                          : "text-ink-variant"
                      }`}
                    >
                      {type.name}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Feature-flagged Experience filter */}
          {EXPERIENCE_FILTER_ENABLED && (
            <div className="border-t border-border-subtle pt-4">
              <fieldset className="m-0 border-0 p-0">
                <legend className="mb-2.5 text-label font-bold text-navy">
                  Kinh nghiệm
                </legend>
                <p className="text-label-sm text-ink-muted">
                  Chờ backend hỗ trợ
                </p>
              </fieldset>
            </div>
          )}
        </>
      )}
    </>
  );

  if (embedded) {
    return <div className="flex w-full flex-col gap-5">{filterGroups}</div>;
  }

  return (
    <aside
      aria-label="Bộ lọc tìm kiếm"
      className="flex w-full shrink-0 flex-col overflow-hidden rounded-default border border-border-subtle bg-surface shadow-surface lg:max-h-[calc(100vh-7rem)]"
    >
      {/* Pinned Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-border-subtle px-5 py-4">
        <h2 className="flex items-center gap-2 text-body-md font-semibold text-navy">
          <IconFilter
            size={18}
            stroke={1.8}
            className="text-gold"
            aria-hidden="true"
          />
          <span>Bộ lọc tìm kiếm</span>
        </h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearAll}
            className="flex min-h-9 items-center gap-1 rounded-default px-2.5 text-label-sm font-medium text-ink-muted transition-colors hover:bg-surface-low hover:text-navy"
          >
            <IconRotate2 size={14} stroke={1.6} aria-hidden="true" />
            <span>Xóa lọc</span>
          </button>
        )}
      </div>

      {/* Single Scrollable Body */}
      <div className="scrollbar-thin flex-1 overflow-y-auto overscroll-contain p-5">
        <div className="flex flex-col gap-5">{filterGroups}</div>
      </div>

      {/* Pinned Footer when filters active */}
      {hasActiveFilters && (
        <div className="shrink-0 border-t border-border-subtle bg-surface px-5 py-3.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={onClearAll}
            className="w-full text-label"
          >
            Xóa bộ lọc
          </Button>
        </div>
      )}
    </aside>
  );
});
