/**
 * @file RenameInput.tsx
 * @description Form đổi tên CV inline với xử lý try/catch và phím tắt (Enter/Escape).
 * Design: Midnight & Gold, @tabler/icons-react.
 */

import { useState, useRef, useEffect } from "react";
import { IconCheck, IconX, IconLoader2 } from "@tabler/icons-react";
import { useRenameCv } from "../../hooks/useCandidateCvs";

interface RenameInputProps {
  initial: string;
  cvId: string;
  onDone: () => void;
}

export function RenameInput({ initial, cvId, onDone }: RenameInputProps) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const renameMutation = useRenameCv();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleSubmit = async () => {
    const trimmed = value.trim();
    if (!trimmed || trimmed === initial) {
      onDone();
      return;
    }

    setError(null);
    try {
      await renameMutation.mutateAsync({ id: cvId, title: trimmed });
      onDone();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Đổi tên thất bại.";
      setError(message);
    }
  };

  return (
    <div className="flex-1 min-w-0 space-y-1">
      <div className="flex items-center gap-2 min-w-0">
        <input
          ref={inputRef}
          aria-label="Tên mới cho CV"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSubmit();
            if (e.key === "Escape") onDone();
          }}
          placeholder="Nhập tên mới cho CV..."
          disabled={renameMutation.isPending}
          className="h-10 flex-1 min-w-0 rounded-default border border-gold/50 bg-surface px-3 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gold disabled:opacity-50"
        />
        <button
          type="button"
          title="Lưu tên mới"
          aria-label="Lưu tên mới"
          onClick={handleSubmit}
          disabled={renameMutation.isPending}
          className="inline-flex h-10 w-10 items-center justify-center rounded-default bg-success/15 text-success-text hover:bg-success/25 transition-colors disabled:opacity-50 shrink-0"
        >
          {renameMutation.isPending ? (
            <IconLoader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : (
            <IconCheck size={16} aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          title="Hủy đổi tên"
          aria-label="Hủy đổi tên"
          onClick={onDone}
          disabled={renameMutation.isPending}
          className="inline-flex h-10 w-10 items-center justify-center rounded-default bg-surface-high text-ink-muted hover:bg-border-strong transition-colors shrink-0"
        >
          <IconX size={16} aria-hidden="true" />
        </button>
      </div>
      {error && (
        <p role="alert" className="text-label-sm text-danger font-medium px-1">
          {error}
        </p>
      )}
    </div>
  );
}
