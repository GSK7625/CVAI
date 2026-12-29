import { IconBuilding } from "@tabler/icons-react";
import { useImageSource } from "~/hooks/useImageSource";
import { cn } from "~/lib/cn";

export interface CompanyLogoProps {
  src?: string | null;
  alt?: string;
  name?: string;
  className?: string;
  fallbackIconSize?: number;
  fallbackType?: "icon" | "initial";
  fallbackClassName?: string;
  loading?: "lazy" | "eager";
}

/**
 * CompanyLogo renders an image if available and valid.
 * If the image fails to load (HTTP 400/404, network error, invalid URL),
 * it gracefully switches to an icon or company name initial fallback
 * instead of displaying a broken image placeholder in the browser.
 */
export function CompanyLogo({
  src,
  alt = "",
  name,
  className = "h-full w-full object-cover",
  fallbackIconSize = 24,
  fallbackType = "icon",
  fallbackClassName,
  loading,
}: CompanyLogoProps) {
  const { imageSrc, onImageError } = useImageSource(src);

  const initial = (name?.trim() || alt.trim() || "C").charAt(0).toUpperCase();

  if (!imageSrc) {
    if (fallbackType === "initial") {
      return (
        <span
          className={cn("select-none font-bold text-navy", fallbackClassName)}
          aria-hidden="true"
        >
          {initial}
        </span>
      );
    }

    return (
      <IconBuilding
        size={fallbackIconSize}
        className={cn("shrink-0 text-navy", fallbackClassName)}
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      key={imageSrc}
      src={imageSrc}
      alt={alt || name || "Logo"}
      className={className}
      loading={loading}
      onError={onImageError}
    />
  );
}
