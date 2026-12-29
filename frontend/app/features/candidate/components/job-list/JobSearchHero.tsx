/**
 * @file JobSearchHero.tsx
 * @description Hero Banner và thanh tìm kiếm chính cho trang danh sách việc làm (/jobs).
 * @architecture Memoized container tách biệt phần tìm kiếm/hero tĩnh khỏi luồng lọc danh sách việc làm.
 */

import { memo } from "react";
import { Link } from "react-router";
import { JobSearchBar } from "./JobSearchBar";
import type { LookupOption } from "../../types";

interface JobSearchHeroProps {
  keyword: string;
  locationId: string;
  locations: LookupOption[];
  loadingLocations: boolean;
  onSearch: (v: { keyword: string; locationId?: string }) => void;
}

export const JobSearchHero = memo(function JobSearchHero({
  keyword,
  locationId,
  locations,
  loadingLocations,
  onSearch,
}: JobSearchHeroProps) {
  return (
    <section className="w-full bg-navy text-white">
      <div className="container-page mx-auto px-margin-mobile py-8 md:px-margin-desktop md:py-10">
        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="mb-4">
          <ol className="flex items-center gap-2 text-label-sm font-medium text-white/70">
            <li>
              <Link to="/" className="transition-colors hover:text-white">
                Trang chủ
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="text-white">
              Việc làm
            </li>
          </ol>
        </nav>

        {/* Search Header Content */}
        <h1 className="text-headline-md font-bold text-balance md:text-headline">
          Khám phá cơ hội nghề nghiệp
        </h1>
        <p className="mt-2 max-w-[72ch] text-body text-white/80">
          Tìm kiếm công việc lý tưởng theo chuyên môn, mức lương và địa điểm của bạn.
        </p>

        <JobSearchBar
          keyword={keyword}
          locationId={locationId}
          locations={locations}
          loadingLocations={loadingLocations}
          className="mt-6"
          onSubmit={onSearch}
        />
      </div>
    </section>
  );
});
