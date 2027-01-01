/**
 * @file useJobSuggestions.ts
 * @description React Query hook lấy danh sách việc làm gợi ý AI theo CV cho ứng viên đã đăng nhập.
 */

import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "~/stores/useAuthStore";
import { jobService } from "../services/jobService";
import { candidateQueryKeys } from "../queries/candidateQueryKeys";

export function useJobSuggestions(page = 1, pageSize = 3) {
  const role = useAuthStore((s) => s.user?.role);

  return useQuery({
    queryKey: candidateQueryKeys.jobs.suggestions(page, pageSize),
    queryFn: ({ signal }) => jobService().suggestions(page, pageSize, signal),
    enabled: role === "candidate",
    placeholderData: (prev) => prev,
    staleTime: 60_000,
    retry: false,
  });
}
