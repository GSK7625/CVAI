import { useState } from "react";

export function useImageSource(src?: string | null) {
  const url = src?.trim() || undefined;
  const [failedUrl, setFailedUrl] = useState<string>();

  // Retry even a previously broken URL after switching to another source.
  if (failedUrl && failedUrl !== url) {
    setFailedUrl(undefined);
  }

  return {
    imageSrc: url === failedUrl ? undefined : url,
    onImageError: () => setFailedUrl(url),
  };
}
