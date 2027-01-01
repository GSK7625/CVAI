import { memo, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import {
  IconBriefcase,
  IconDeviceDesktop,
  IconCode,
  IconCalculator,
  IconTool,
  IconSpeakerphone,
  IconUsers,
  IconHeartbeat,
  IconPalette,
  IconChevronLeft,
  IconChevronRight,
} from "@tabler/icons-react";
import { JobCard } from "~/components/shared/JobCard";
import { useJobList } from "~/features/candidate/hooks/useJobList";
import { useJobMasterData } from "~/features/candidate/hooks/useJobMasterData";
import { candidateQueryKeys } from "~/features/candidate/queries/candidateQueryKeys";
import { jobService } from "~/features/candidate/services/jobService";
import { JobSearchBar } from "~/features/candidate/components/job-list/JobSearchBar";
import { formatNumber } from "~/utils";
import type { Job } from "~/features/candidate/types";

function pickCategoryIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes("công nghệ") || lower.includes("phần mềm") || lower.includes("lập trình") || lower.includes("it")) return IconCode;
  if (lower.includes("marketing") || lower.includes("truyền thông") || lower.includes("quảng cáo")) return IconSpeakerphone;
  if (lower.includes("kế toán") || lower.includes("tài chính") || lower.includes("kiểm toán")) return IconCalculator;
  if (lower.includes("nhân sự") || lower.includes("hr")) return IconUsers;
  if (lower.includes("thiết kế") || lower.includes("sáng tạo")) return IconPalette;
  if (lower.includes("y tế") || lower.includes("sức khỏe")) return IconHeartbeat;
  if (lower.includes("kỹ thuật")) return IconTool;
  return IconBriefcase;
}

const popularCategories = [
  { icon: IconBriefcase, label: "Kinh doanh / Bán hàng" },
  { icon: IconSpeakerphone, label: "Marketing / PR" },
  { icon: IconCode, label: "IT Phần mềm" },
  { icon: IconCalculator, label: "Kế toán / Kiểm toán" },
  { icon: IconTool, label: "Kỹ thuật" },
  { icon: IconUsers, label: "Nhân sự (HR)" },
];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

const sharedViewport = { once: true, margin: "-64px" } as const;



const AnimatedJobCard = memo(function AnimatedJobCard({
  job,
}: {
  job: Job;
  index?: number;
}) {
  return <JobCard job={job} />;
});

export default function HomePage() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { data: masterData, isLoading: loadingMasterData } = useJobMasterData();
  const [activeChip, setActiveChip] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const resolveCategoryHref = (label: string) => {
    if (masterData?.categories && masterData.categories.length > 0) {
      const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
      const targetNorm = normalize(label);

      // 1. So khớp tuyệt đối hoặc so sánh không phân biệt hoa thường
      const exact = masterData.categories.find(
        (c) => normalize(c.name) === targetNorm || c.name.toLowerCase() === label.toLowerCase(),
      );
      if (exact) return `/jobs?categoryId=${encodeURIComponent(exact.id)}`;

      // 2. So khớp chuỗi con
      const substr = masterData.categories.find((c) => {
        const cNorm = normalize(c.name);
        return cNorm.includes(targetNorm) || targetNorm.includes(cNorm);
      });
      if (substr) return `/jobs?categoryId=${encodeURIComponent(substr.id)}`;

      // 3. So khớp theo cụm từ phụ (cắt theo ký tự /, -)
      const parts = label
        .toLowerCase()
        .split(/[/,-]+/)
        .map((p) => p.trim())
        .filter((p) => p.length > 1);

      const phraseMatch = masterData.categories.find((c) => {
        const cLower = c.name.toLowerCase();
        return parts.some((p) => cLower.includes(p) || normalize(cLower).includes(normalize(p)));
      });
      if (phraseMatch) return `/jobs?categoryId=${encodeURIComponent(phraseMatch.id)}`;
    }

    // Fallback: nếu chưa tải xong master data hoặc không khớp danh mục nào, dùng từ khóa ?q=
    return `/jobs?q=${encodeURIComponent(label)}`;
  };

  const activeLocationId = useMemo(() => {
    if (!activeChip || !masterData?.locations) return undefined;
    const found = masterData.locations.find(
      (l) =>
        l.name.toLowerCase() === activeChip.toLowerCase() ||
        l.name.toLowerCase().includes(activeChip.toLowerCase()),
    );
    return found?.id;
  }, [activeChip, masterData]);

  const { data: featuredJobs } = useJobList({
    locationId: activeLocationId,
    page,
    pageSize: 8,
  });

  const { data: highlights, isLoading: loadingHighlights } = useQuery({
    queryKey: candidateQueryKeys.jobs.homeHighlights,
    queryFn: ({ signal }) => jobService().getHomeHighlights(signal),
    staleTime: 5 * 60 * 1000,
  });

  const featuredCompanies = highlights?.featuredCompanies ?? [];
  const topCategories = highlights?.topCategories ?? [];

  return (
    <div>
      {/* ── Hero: navy, search-centric ─────────────────────── */}
      <section className="w-full bg-navy px-margin-mobile pb-14 pt-16 text-white md:px-margin-desktop">
        <div className="container-page mx-auto flex flex-col items-center">
          <motion.h1
            initial={{ opacity: 0.92, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-4xl text-center text-display leading-tight md:text-display"
          >
            Tạo CV, Tìm việc làm, Tuyển dụng hiệu quả
          </motion.h1>
          <motion.p
            initial={{ opacity: 0.92, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="mt-4 text-body-lg text-white/70"
          >
            Hàng nghìn cơ hội việc làm từ các doanh nghiệp uy tín trên toàn quốc.
          </motion.p>

          {/* Search bar độc lập state */}
          <motion.div
            initial={{ opacity: 0.94, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.09, ease: [0.16, 1, 0.3, 1] }}
            className="mt-10 w-full max-w-4xl"
          >
            <JobSearchBar
              keyword=""
              locations={masterData?.locations ?? []}
              loadingLocations={loadingMasterData}
              onSubmit={(v) => {
                const params = new URLSearchParams();
                if (v.keyword) params.set("q", v.keyword);
                if (v.locationId) params.set("locationId", v.locationId);
                navigate(`/jobs${params.size ? `?${params}` : ""}`);
              }}
            />
          </motion.div>

          {/* Categories + Banner 1 */}
          <div className="mt-10 grid w-full max-w-4xl grid-cols-1 gap-6 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-xl border border-white/20 bg-white/10 p-6 backdrop-blur-md">
              <h2 className="mb-4 text-body font-semibold text-white">Ngành nghề phổ biến</h2>
              <ul className="flex flex-col gap-1">
                {popularCategories.map((cat) => (
                  <li key={cat.label}>
                    <Link
                      to={resolveCategoryHref(cat.label)}
                      className="group -mx-2.5 flex rounded-default px-2.5 py-2 text-white/85 transition-[color,background-color] duration-200 ease-[var(--ease-out-expo)] hover:bg-white/10 hover:text-white"
                    >
                      <span className="flex items-center gap-3 transition-transform duration-200 ease-[var(--ease-out-expo)] group-hover:translate-x-1">
                        <cat.icon
                          size={18}
                          stroke={1.6}
                          className="shrink-0 text-white/70 transition-colors duration-200 group-hover:text-gold"
                        />
                        <span>{cat.label}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              to="/jobs"
              className="relative flex max-h-[290px] w-full items-center justify-center overflow-hidden rounded-xl bg-surface shadow-overlay md:col-span-2"
            >
              <img
                src="/banner1.png"
                alt="Cơ hội việc làm phổ thông - Thu nhập hấp dẫn"
                className="h-full w-full object-cover"
              />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Việc làm hấp dẫn ─────────────────────────────────── */}
      <section className="w-full bg-surface py-14">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          {/* Header row */}
          <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-headline-md font-bold text-navy">
                Việc làm hấp dẫn
              </h2>
            </div>

            <div className="flex items-center gap-4">
              <Link
                to="/jobs"
                className="text-label font-semibold text-navy transition-colors hover:text-gold-text"
              >
                Xem tất cả
              </Link>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Trang trước"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-border-strong bg-surface text-ink-variant transition-colors hover:border-navy hover:text-navy disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <IconChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  aria-label="Trang sau"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= Math.ceil((featuredJobs?.total ?? 8) / 8)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-border-strong bg-surface text-ink-variant transition-colors hover:border-navy hover:text-navy disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <IconChevronRight size={18} />
                </button>
              </div>
            </div>
          </div>

          {/* Filter row */}
          <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-1">
            <div className="flex shrink-0 items-center gap-1 rounded-full border border-border-strong bg-surface px-3 py-1.5 text-label-sm text-ink-variant">
              <span className="text-ink-muted">Lọc theo:</span>
              <span className="font-semibold text-ink">Địa điểm</span>
            </div>
            {["Tất cả", "Hà Nội", "TP. HCM", "Đà Nẵng", "Từ xa"].map((chip) => {
              const isSelected = activeChip === chip || (chip === "Tất cả" && !activeChip);
              return (
                <button
                  key={chip}
                  type="button"
                  data-location-chip={chip}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setActiveChip(chip === "Tất cả" ? null : chip);
                    setPage(1);
                  }}
                  className={`relative overflow-hidden whitespace-nowrap rounded-full border px-4 py-2 text-label-sm transition-colors duration-200 ${
                    isSelected
                      ? "border-navy font-semibold text-white"
                      : "border-border-subtle bg-surface text-ink-variant hover:border-border-strong hover:bg-surface-low"
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="home-location-chip"
                      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-full bg-navy shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{chip}</span>
                </button>
              );
            })}
          </div>

          {/* Main Content: 2 columns grid + Banner */}
          <div className="flex flex-col items-stretch gap-5 lg:flex-row">
            {/* Left: Cards Grid */}
            <div className="grid w-full flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
              {(featuredJobs?.items ?? []).map((job, i) => (
                <AnimatedJobCard key={job.id} job={job} index={i} />
              ))}
            </div>

            {/* Right: Vertical Banner */}
            <div className="w-full shrink-0 lg:w-[250px]">
              <Link
                to="/jobs"
                className="group relative block h-full overflow-hidden rounded-lg bg-surface shadow-surface transition-shadow duration-200 hover:shadow-overlay"
              >
                <img
                  src="/banner2.png"
                  alt="2000+ Việc làm phổ thông thu nhập hấp dẫn"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full rounded-lg object-cover"
                />
              </Link>
            </div>
          </div>

          {/* Pagination */}
          <div className="mt-8 flex items-center justify-center gap-3">
            <button
              type="button"
              aria-label="Trang trước"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-border-strong bg-surface text-ink-variant transition-colors hover:border-navy hover:text-navy disabled:cursor-not-allowed disabled:opacity-30"
            >
              <IconChevronLeft size={18} />
            </button>
            <span className="text-label-sm font-medium tabular-nums text-ink-muted">
              {page} / {Math.max(1, Math.ceil((featuredJobs?.total ?? 8) / 8))} trang
            </span>
            <button
              type="button"
              aria-label="Trang sau"
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= Math.max(1, Math.ceil((featuredJobs?.total ?? 8) / 8))}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-border-strong bg-surface text-ink-variant transition-colors hover:border-navy hover:text-navy disabled:cursor-not-allowed disabled:opacity-30"
            >
              <IconChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* ── Công ty nổi bật ────────────────────────────────── */}
      <section className="w-full bg-background py-14">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <h2 className="mb-8 text-center text-headline text-navy">Công ty nổi bật</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {loadingHighlights ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-[144px] animate-pulse rounded-default border border-border-subtle bg-surface p-4"
                />
              ))
            ) : featuredCompanies.length === 0 ? (
              <p className="col-span-full text-center text-body-sm text-ink-muted">
                Chưa có doanh nghiệp nào đang mở tuyển dụng.
              </p>
            ) : (
              featuredCompanies.map((company) => (
                <article
                  key={company.id}
                  className="group flex min-h-[144px] flex-col justify-between gap-4 rounded-default border border-border-subtle bg-surface p-4 text-left shadow-surface transition-[border-color,box-shadow] duration-200 hover:border-gold/60 hover:shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-default border border-border-subtle bg-surface-low p-1.5">
                      {company.logoUrl ? (
                        <img
                          src={company.logoUrl}
                          alt={company.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <IconDeviceDesktop size={24} stroke={1.4} className="text-ink-muted" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-1 text-label font-bold text-navy">{company.name}</h3>
                      <p className="mt-0.5 line-clamp-1 text-label-sm font-normal text-ink-muted">
                        {company.industry || "Doanh nghiệp tuyển dụng"}
                      </p>
                    </div>
                  </div>
                  <Link
                    to={`/jobs?q=${encodeURIComponent(company.name)}`}
                    className="inline-flex min-h-10 w-full items-center justify-center rounded-default bg-navy-secondary/10 px-3 py-2 text-label-sm font-semibold tabular-nums text-navy transition-colors hover:bg-navy-secondary/20"
                  >
                    {formatNumber(company.openJobsCount)} việc làm đang tuyển
                  </Link>
                </article>
              ))
            )}
          </div>
        </div>
      </section>

      {/* ── Top ngành nghề nổi bật ──────────────────────────── */}
      <section className="w-full bg-surface py-14">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <h2 className="mb-8 text-center text-headline text-navy">Top ngành nghề nổi bật</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-2 md:grid-cols-4">
            {loadingHighlights ? (
              Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-[116px] animate-pulse rounded-default border border-border-subtle bg-surface-low p-3"
                />
              ))
            ) : topCategories.length === 0 ? (
              <p className="col-span-full text-center text-body-sm text-ink-muted">
                Chưa có ngành nghề nào có tin tuyển dụng đang mở.
              </p>
            ) : (
              topCategories.map((cat) => {
                const CategoryIcon = pickCategoryIcon(cat.name);
                return (
                  <Link
                    key={cat.id}
                    to={`/jobs?categoryId=${encodeURIComponent(cat.id)}`}
                    className="group flex min-h-[116px] flex-col items-center justify-center rounded-default border border-border-subtle bg-surface p-4 text-center shadow-surface transition-[border-color,box-shadow] duration-200 hover:border-gold/60 hover:shadow-md"
                  >
                    <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-navy-secondary/5 transition-colors group-hover:bg-gold/10">
                      <CategoryIcon
                        size={22}
                        stroke={1.6}
                        className="text-navy transition-colors group-hover:text-gold-text"
                      />
                    </div>
                    <h3 className="line-clamp-1 text-label font-bold text-navy">{cat.name}</h3>
                    <p className="mt-0.5 text-label-sm font-normal tabular-nums text-ink-muted">
                      {formatNumber(cat.openJobsCount)} việc làm
                    </p>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
