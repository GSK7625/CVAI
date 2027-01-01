/**
 * @file CvMegaMenu.tsx
 * @description Dropdown điều hướng quản lý & tải lên CV PDF (phạm vi MVP).
 */

import { Link } from "react-router";
import { motion } from "motion/react";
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
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, transition: { duration: 0.13, ease: [0.4, 0, 1, 1] } }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="absolute left-0 top-full z-50 w-[260px] origin-top rounded-lg border border-border-subtle bg-surface p-5 shadow-overlay"
    >
      <ul className="flex flex-col gap-3 text-body-sm">
        {CV_TOOL_LINKS.map((item) => (
          <li key={item.label}>
            <Link
              to={item.href}
              onClick={onClose}
              className="group flex items-center gap-2.5 font-medium text-ink transition-colors hover:text-gold-text"
            >
              {item.iconName && CV_ICONS[item.iconName]}
              <span>{item.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}
