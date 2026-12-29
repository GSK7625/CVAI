/**
 * @file CvMegaMenu.tsx
 * @description Dropdown điều hướng quản lý & tải lên CV PDF (phạm vi MVP).
 */

import { Link } from "react-router";
import { IconFileText, IconCloudUpload } from "@tabler/icons-react";
import { CV_TOOL_LINKS } from "./navConfig";

interface CvMegaMenuProps {
  onClose: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

const CV_ICONS: Record<string, React.ReactNode> = {
  "file-text": <IconFileText size={19} className="text-gold" />,
  "cloud-upload": <IconCloudUpload size={19} className="text-gold" />,
};

export function CvMegaMenu({ onClose, onMouseEnter, onMouseLeave }: CvMegaMenuProps) {
  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="absolute left-0 top-full z-50 w-[260px] rounded-2xl border border-border-subtle bg-white p-5 shadow-2xl animate-in fade-in slide-in-from-top-2 duration-200"
    >
      <ul className="flex flex-col gap-3 text-body-sm">
        {CV_TOOL_LINKS.map((item) => (
          <li key={item.label}>
            <Link
              to={item.href}
              onClick={onClose}
              className="group flex items-center gap-2.5 font-medium text-ink hover:text-gold"
            >
              {item.iconName && CV_ICONS[item.iconName]}
              <span>{item.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
