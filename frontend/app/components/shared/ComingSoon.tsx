import { Link } from "react-router";
import { IconArrowLeft, IconSettings } from "@tabler/icons-react";
import { buttonVariants } from "~/components/ui/Button";

export interface ComingSoonProps {
  title: string;
  description?: string;
  backTo?: string;
  backLabel?: string;
}

/** Placeholder cho các chức năng đang được phát triển. */
export function ComingSoon({
  title,
  description = "Chức năng đang được phát triển và sẽ ra mắt sớm.",
  backTo,
  backLabel = "Quay lại",
}: ComingSoonProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-default border border-dashed border-border-strong bg-surface px-6 py-20 text-center">
      <IconSettings size={44} stroke={1.3} className="text-ink-muted" aria-hidden="true" />
      <h1 className="mt-4 text-headline font-bold tracking-tight text-navy text-balance">
        {title}
      </h1>
      <p className="mt-2 max-w-md text-body-sm text-ink-variant">{description}</p>
      {backTo && (
        <Link
          to={backTo}
          className={buttonVariants({ variant: "secondary", size: "md" }) + " mt-6"}
        >
          <IconArrowLeft size={16} aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>
      )}
    </div>
  );
}
