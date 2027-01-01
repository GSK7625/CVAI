/**
 * @file ApplyFormView.tsx
 * @description View quản lý toàn bộ luồng nộp hồ sơ ứng tuyển vị trí việc làm (FC-81a, P3-UC01).
 * @architecture
 * - Quản lý toàn bộ state, queries, submit mutation và kiểm tra lỗi 409 (err instanceof ApiError && err.status === 409).
 * - Kết hợp các section component con: CandidateInfoSection, CvPickerSection, MatchPreviewSection, CoverLetterSection, ApplySuccess, AlreadyAppliedModal.
 */

import { useState, useEffect, useRef, type FormEvent, type ChangeEvent } from "react";
import { Link, useNavigate } from "react-router";
import {
  IconArrowLeft,
  IconArrowRight,
  IconMapPin,
  IconAlertCircle,
  IconLoader2,
  IconCoin,
} from "@tabler/icons-react";
import { CompanyLogo } from "~/components/shared/CompanyLogo";
import { useJobDetail } from "../../hooks/useJobDetail";
import { useCandidateCvs, useUploadCandidateCv } from "../../hooks/useCandidateCvs";
import { usePreviewJobMatch } from "../../hooks/usePreviewJobMatch";
import { useApplyJob } from "../../hooks/useApplyJob";
import { useCandidateProfile } from "../../hooks/useCandidateProfile";
import { CandidateInfoSection } from "./CandidateInfoSection";
import { CvPickerSection } from "./CvPickerSection";
import { MatchPreviewSection } from "./MatchPreviewSection";
import { CoverLetterSection } from "./CoverLetterSection";
import { ApplySuccess } from "./ApplySuccess";
import { AlreadyAppliedModal } from "./AlreadyAppliedModal";
import { useAuthStore } from "~/stores/useAuthStore";
import { useUIStore } from "~/stores/useUIStore";
import { ApiError } from "~/lib/fetcher";
import { Skeleton } from "~/components/ui";
import { Button, buttonVariants } from "~/components/ui/Button";
import { cn } from "~/lib/cn";
import { validateCvFile, cvTitleFromFile } from "~/utils";

interface ApplyFormViewProps {
  jobId: string;
}

export function ApplyFormView({ jobId }: ApplyFormViewProps) {
  const navigate = useNavigate();
  const showToast = useUIStore((s) => s.showToast);
  const user = useAuthStore((s) => s.user);

  const { email: profileEmail, profile, isLoading: isProfileLoading } = useCandidateProfile();

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Queries
  const { data: job, isLoading: isJobLoading, isError: isJobError } = useJobDetail(jobId);
  const { data: cvs = [], isLoading: isCvsLoading } = useCandidateCvs();
  const uploadCvMutation = useUploadCandidateCv();
  const applyMutation = useApplyJob(jobId);

  // Form states
  const [selectedCvId, setSelectedCvId] = useState<string>("");
  const [coverLetter, setCoverLetter] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [alreadyAppliedModal, setAlreadyAppliedModal] = useState(false);
  const [isUploadingInline, setIsUploadingInline] = useState(false);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);

  // Tự động chọn CV chính hoặc CV đầu tiên khi load danh sách
  useEffect(() => {
    if (cvs.length > 0 && !selectedCvId) {
      const primaryCv = cvs.find((c) => c.isPrimary) ?? cvs[0];
      setSelectedCvId(primaryCv.id);
    }
  }, [cvs, selectedCvId]);

  const { data: matchPreview, isPending: isAnalyzing, mutateAsync: analyzeMatch } = usePreviewJobMatch(jobId);

  const handleAnalyze = async (targetCvId?: string) => {
    const cvToAnalyze = targetCvId ?? selectedCvId;
    if (!cvToAnalyze) {
      showToast("Vui lòng chọn hoặc tải lên một bản CV trước khi phân tích.", "error");
      return;
    }
    setHasAnalyzed(true);
    try {
      await analyzeMatch(cvToAnalyze);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Không thể phân tích CV. Vui lòng thử lại.", "error");
    }
  };

  // Tự động phân tích lại mượt mà ngay khi ứng viên click chọn bản CV khác
  const handleSelectCv = (id: string) => {
    if (id === selectedCvId) return;
    setSelectedCvId(id);
    if (hasAnalyzed) {
      handleAnalyze(id);
    }
  };

  const selectedCv = cvs.find((c) => c.id === selectedCvId);
  const isCvChangedAfterAnalysis =
    !!matchPreview && (matchPreview.cvId !== selectedCvId || matchPreview.jobId !== jobId);

  // Xử lý upload file CV trực tiếp ngay tại trang apply
  const handleInlineFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validateCvFile(file);
    if (validationError) {
      showToast(validationError, "error");
      return;
    }

    setIsUploadingInline(true);
    try {
      const newCv = await uploadCvMutation.mutateAsync({
        file,
        title: cvTitleFromFile(file.name),
      });
      setSelectedCvId(newCv.id);
      if (hasAnalyzed) {
        handleAnalyze(newCv.id);
      }
    } catch {
      // Error đã được handle trong hook toast
    } finally {
      setIsUploadingInline(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCvId) {

      showToast("Vui lòng chọn hoặc tải lên một bản CV để ứng tuyển.", "error");
      return;
    }

    applyMutation.mutate(
      {
        cvId: selectedCvId,
        coverLetter: coverLetter.trim() || undefined,
      },
      {
        onSuccess: () => {
          setSubmitted(true);
        },
        onError: (err) => {
          if (err instanceof ApiError && err.status === 409) {
            setAlreadyAppliedModal(true);
          } else {
            showToast(err.message || "Nộp hồ sơ thất bại. Vui lòng kiểm tra lại.", "error");
          }
        },
      },
    );
  };

  // State: Loading Job Data
  if (isJobLoading) {
    return (
      <div className="mx-auto max-w-4xl py-12 px-margin-mobile md:px-margin-desktop">
        <div className="space-y-6">
          <Skeleton className="h-6 w-48 rounded-full" />
          <Skeleton className="h-12 w-3/4 rounded-default" />
          <div className="rounded-default border border-border-subtle bg-surface p-6 space-y-4">
            <Skeleton className="h-8 w-1/2 rounded-default" />
            <Skeleton className="h-20 w-full rounded-default" />
          </div>
        </div>
      </div>
    );
  }

  // State: Job Not Found or Error
  if (isJobError || !job) {
    return (
      <div className="mx-auto max-w-xl py-20 px-margin-mobile md:px-margin-desktop text-center">
        <div
          role="alert"
          className="rounded-default border border-border-subtle bg-surface p-8 sm:p-10 shadow-surface flex flex-col items-center"
        >
          <div className="w-14 h-14 rounded-full bg-danger/10 flex items-center justify-center text-danger mb-4">
            <IconAlertCircle size={32} stroke={1.5} aria-hidden="true" />
          </div>
          <h1 className="text-headline-md font-bold text-navy text-balance">
            Không tìm thấy thông tin việc làm
          </h1>
          <p className="mt-2 text-ink-variant text-sm">
            Tin tuyển dụng này có thể đã hết hạn hoặc không tồn tại.
          </p>
          <Link
            to="/jobs"
            className={cn(buttonVariants({ variant: "primary", size: "md" }), "mt-6")}
          >
            <IconArrowLeft size={16} aria-hidden="true" />
            <span>Quay lại danh sách việc làm</span>
          </Link>
        </div>
      </div>
    );
  }

  // State: Submitted Successfully
  if (submitted) {
    return <ApplySuccess jobTitle={job.title} companyName={job.company} />;
  }

  return (
    <div className="min-h-[100dvh] pb-24 pt-4 sm:pt-6">
      <div className="mx-auto max-w-4xl px-margin-mobile md:px-margin-desktop">
        {/* Breadcrumb navigation */}
        <nav className="mb-6" aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-variant">
            <li>
              <Link to="/jobs" className="hover:text-navy transition-colors">
                Việc làm
              </Link>
            </li>
            <li aria-hidden="true" className="text-ink-muted">/</li>
            <li>
              <Link to={`/jobs/${jobId}`} className="hover:text-navy line-clamp-1 max-w-[200px] transition-colors">
                {job.title}
              </Link>
            </li>
            <li aria-hidden="true" className="text-ink-muted">/</li>
            <li aria-current="page" className="text-navy font-semibold">
              Ứng tuyển trực tuyến
            </li>
          </ol>
        </nav>

        {/* Header summary card */}
        <header className="rounded-default border border-border-subtle bg-surface p-6 shadow-surface mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <CompanyLogo
                src={job.companyLogo}
                name={job.company}
                size="md"
                fallbackVariant="icon"
                iconSize={28}
                className="h-16 w-16 rounded-default border-border-subtle bg-navy/5 p-0 shrink-0"
                imgClassName="object-cover"
              />
              <div className="min-w-0">
                <h1 className="text-headline-md md:text-headline font-bold text-navy tracking-tight text-balance leading-tight">
                  {job.title}
                </h1>
                <p className="text-sm font-medium text-ink-variant mt-1 flex flex-wrap items-center gap-2">
                  <span>{job.company}</span>
                  <span className="text-ink-muted" aria-hidden="true">&bull;</span>
                  <span className="inline-flex items-center gap-1 text-xs">
                    <IconMapPin size={14} className="text-ink-muted" aria-hidden="true" />
                    {job.location}
                  </span>
                </p>
              </div>
            </div>

            {/* Salary summary */}
            <div className="self-start sm:self-center shrink-0 rounded-default bg-surface-low px-4 py-2.5 sm:text-right">
              <p className="text-label-sm font-medium text-warning-text uppercase tracking-wider flex items-center sm:justify-end gap-1">
                <IconCoin size={14} aria-hidden="true" /> Mức lương
              </p>
              <p className="text-base font-bold text-navy tabular-nums">
                {job.salaryMin && job.salaryMax
                  ? `${job.salaryMin} - ${job.salaryMax} triệu`
                  : job.salaryMin
                    ? `Từ ${job.salaryMin} triệu`
                    : job.salaryMax
                      ? `Đến ${job.salaryMax} triệu`
                      : "Thương lượng"}
              </p>
            </div>
          </div>
        </header>

        {/* Main Application Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* Thông tin ứng viên */}
          <CandidateInfoSection
            fullName={profile?.fullName || user?.fullName}
            email={profile?.email || profileEmail || user?.email}
            phone={profile?.phone}
            isLoading={isProfileLoading}
          />

          {/* Chọn CV ứng tuyển */}
          <CvPickerSection
            cvs={cvs}
            selectedCvId={selectedCvId}
            onSelectCv={handleSelectCv}
            isLoading={isCvsLoading}
            isUploadingInline={isUploadingInline}
            onUploadFile={handleInlineFileUpload}
            fileInputRef={fileInputRef}
          />

          {/* On-Demand AI Match Preview */}
          {selectedCvId && (
            <MatchPreviewSection
              preview={matchPreview}
              isLoading={isAnalyzing}
              hasAnalyzed={hasAnalyzed}
              onAnalyze={() => { void handleAnalyze(); }}
              selectedCvTitle={selectedCv?.title}
              isCvChangedAfterAnalysis={isCvChangedAfterAnalysis}
            />
          )}

          {/* Thư giới thiệu */}
          <CoverLetterSection value={coverLetter} onChange={setCoverLetter} />

          {/* Helper text when submit is blocked because no CV is selected */}
          {!selectedCvId && !isCvsLoading && (
            <p role="status" className="text-xs font-medium text-warning-text text-right">
              Vui lòng chọn hoặc tải lên một tệp CV PDF để bật nút xác nhận nộp đơn.
            </p>
          )}

          {/* Form Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
            <Link
              to={`/jobs/${jobId}`}
              className={cn(buttonVariants({ variant: "ghost", size: "md" }), "w-full sm:w-auto")}
            >
              <IconArrowLeft size={16} aria-hidden="true" />
              <span>Quay lại chi tiết việc làm</span>
            </Link>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={applyMutation.isPending || !selectedCvId}
              className="w-full sm:w-auto"
            >
              <span>{applyMutation.isPending ? "Đang gửi hồ sơ..." : "Xác nhận nộp đơn"}</span>
              {applyMutation.isPending ? (
                <IconLoader2 size={17} className="animate-spin" aria-hidden="true" />
              ) : (
                <IconArrowRight size={17} aria-hidden="true" />
              )}
            </Button>
          </div>
        </form>
      </div>

      {/* Modal báo lỗi 409: Đã ứng tuyển trước đó */}
      <AlreadyAppliedModal
        open={alreadyAppliedModal}
        onClose={() => setAlreadyAppliedModal(false)}
        jobTitle={job.title}
        onNavigateApplications={() => {
          setAlreadyAppliedModal(false);
          navigate("/candidate/applications");
        }}
      />
    </div>
  );
}
