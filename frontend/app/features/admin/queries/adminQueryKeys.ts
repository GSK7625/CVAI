import type {
  AdminJobFilterRequest,
  AuditLogQueryFilter,
  CompanyQueryFilter,
  UserQueryFilter,
} from "../types";

export const adminQueryKeys = {
  all: ["admin"] as const,
  dashboard: () => [...adminQueryKeys.all, "dashboard"] as const,
  users: {
    all: () => [...adminQueryKeys.all, "users"] as const,
    list: (filters: UserQueryFilter) => [...adminQueryKeys.users.all(), "list", filters] as const,
  },
  companies: {
    all: () => [...adminQueryKeys.all, "companies"] as const,
    list: (filters: CompanyQueryFilter) =>
      [...adminQueryKeys.companies.all(), "list", filters] as const,
  },
  jobs: {
    all: () => [...adminQueryKeys.all, "jobs"] as const,
    list: (filters: AdminJobFilterRequest) =>
      [...adminQueryKeys.jobs.all(), "list", filters] as const,
  },
  auditLogs: {
    all: () => [...adminQueryKeys.all, "audit-logs"] as const,
    list: (filters: AuditLogQueryFilter) =>
      [...adminQueryKeys.auditLogs.all(), "list", filters] as const,
  },
};
