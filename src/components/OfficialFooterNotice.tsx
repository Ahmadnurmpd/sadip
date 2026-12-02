import React from 'react';

interface OfficialFooterNoticeProps {
  className?: string;
}

export const OfficialFooterNotice: React.FC<OfficialFooterNoticeProps> = ({ className = '' }) => (
  <div
    className={`flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1 text-right text-xs text-slate-700 leading-relaxed ${className}`}
  >
    <span>© Ahmad Nur, M.Pd</span>
    <span aria-hidden="true" className="text-slate-400">
      |
    </span>
    <span>Fast Respon</span>
    <a
      href="https://wa.me/6281977953776"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Hubungi Fast Respon via WhatsApp 0819-7795-3776"
      title="Hubungi via WhatsApp (0819-7795-3776)"
      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded transition-colors whitespace-nowrap"
    >
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="w-3.5 h-3.5 shrink-0"
        aria-hidden="true"
      >
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.76 14.01c-.24.68-1.39 1.3-1.94 1.38-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.38.79-.38.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.02 2.09 1.33 2.39 1.48.3.15.47.12.64-.08.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.49.22.56.34.07.12.07.7-.17 1.38Z" />
      </svg>
      <span className="tabular-nums">0819-7795-3776</span>
    </a>
  </div>
);
