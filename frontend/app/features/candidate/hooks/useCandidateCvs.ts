/**
 * @file useCandidateCvs.ts
 * @description Hooks đầy đủ cho quản lý CV: query + mutations (FC-82, Phase 1).
 * @architecture TanStack Query, invalidate candidateQueryKeys.cvs.all sau mỗi mutation.
 * Pattern: disabled per-item khi isPending, toast từ hook, KHÔNG mock.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { candidateCvService } from "../services/candidateCvService";
import { candidateQueryKeys } from "../queries/candidateQueryKeys";
import { useAuthStore } from "~/stores/useAuthStore";
import { useUIStore } from "~/stores/useUIStore";

// ── Read Queries ──────────────────────────────────────────────────────────────

/** Danh sách tất cả CV của ứng viên. Key: cvs.all */
export function useCandidateCvs() {
  const user = useAuthStore((s) => s.user);

  return useQuery({
    queryKey: candidateQueryKeys.cvs.all,
    queryFn: ({ signal }) => candidateCvService.list(signal),
    enabled: !!user && user.role === "candidate",
    staleTime: 2 * 60 * 1000,
  });
}

// ── Mutations ─────────────────────────────────────────────────────────────────

/** Tải lên CV mới (PDF ≤ 5MB). Invalidate cvs.all khi thành công. */
export function useUploadCandidateCv() {
  const queryClient = useQueryClient();
  const showToast = useUIStore((s) => s.showToast);

  return useMutation({
    mutationFn: ({
      file,
      title,
      rawText,
      source,
    }: {
      file: File;
      title?: string;
      rawText?: string;
      source?: "Builder" | "Upload";
    }) => candidateCvService.upload(file, title, { rawText, source }),
    onSuccess: (newCv) => {
      showToast(`Đã tải lên CV "${newCv.title || "mới"}" thành công`, "success");
      queryClient.invalidateQueries({ queryKey: candidateQueryKeys.cvs.all });
    },
    onError: (err: Error) => {
      showToast(`Tải lên CV thất bại: ${err.message}`, "error");
    },
  });
}

/** Đổi tên CV inline (PATCH). Optimistic invalidate. */
export function useRenameCv() {
  const queryClient = useQueryClient();
  const showToast = useUIStore((s) => s.showToast);

  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      candidateCvService.updateTitle(id, title),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: candidateQueryKeys.cvs.all });
    },
    onError: (err: Error) => {
      showToast(`Đổi tên CV thất bại: ${err.message}`, "error");
    },
  });
}

/** Xóa CV (soft-delete, 204). Invalidate cvs.all sau thành công. */
export function useDeleteCv() {
  const queryClient = useQueryClient();
  const showToast = useUIStore((s) => s.showToast);

  return useMutation({
    mutationFn: (id: string) => candidateCvService.delete(id),
    onSuccess: () => {
      showToast("Đã xóa CV khỏi kho hồ sơ.", "success");
      queryClient.invalidateQueries({ queryKey: candidateQueryKeys.cvs.all });
    },
    onError: (err: Error) => {
      showToast(`Xóa CV thất bại: ${err.message}`, "error");
    },
  });
}

