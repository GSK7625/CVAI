import { useEffect, useRef, useState } from "react";
import { IconBuilding } from "@tabler/icons-react";
import { cn } from "~/lib/cn";

export interface CompanyLogoProps {
  src?: string | null;
  name: string;
  size?: "sm" | "md" | "lg" | "responsive";
  fallbackVariant?: "initial" | "icon";
  className?: string;
  imgClassName?: string;
  iconSize?: number;
}

const SIZE_CONFIG = {
  sm: {
    container: "h-12 w-12 rounded-default p-1",
    dimension: 48,
    initialText: "text-base",
  },
  md: {
    container: "h-14 w-14 rounded-default p-1.5",
    dimension: 56,
    initialText: "text-body-lg",
  },
  lg: {
    container: "h-20 w-20 rounded-xl p-2",
    dimension: 80,
    initialText: "text-headline-md",
  },
  responsive: {
    container: "h-16 w-16 rounded-default p-2 sm:h-20 sm:w-20",
    dimension: 80,
    initialText: "text-headline-md",
  },
} as const;

export function CompanyLogo({
  src,
  name,
  size = "md",
  fallbackVariant = "initial",
  className,
  imgClassName,
  iconSize = 24,
}: CompanyLogoProps) {
  const [logoError, setLogoError] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const trimmedSrc = src?.trim() || undefined;

  useEffect(() => {
    setLogoError(false);
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) {
      setLogoError(true);
    }
  }, [trimmedSrc]);

  const config = SIZE_CONFIG[size];
  const initial = name.trim().charAt(0).toUpperCase() || "C";

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden border border-border-subtle bg-surface-low text-navy",
        config.container,
        className,
      )}
    >
      {trimmedSrc && !logoError ? (
        <img
          ref={imgRef}
          src={trimmedSrc}
          alt={name}
          width={config.dimension}
          height={config.dimension}
          loading="lazy"
          decoding="async"
          onError={() => setLogoError(true)}
          className={cn("h-full w-full object-contain", imgClassName)}
        />
      ) : fallbackVariant === "icon" ? (
        <IconBuilding size={iconSize} stroke={1.5} aria-hidden="true" />
      ) : (
        <span
          className={cn("font-bold text-navy", config.initialText)}
          aria-hidden="true"
        >
          {initial}
        </span>
      )}
    </div>
  );
}
