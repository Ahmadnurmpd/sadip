import React, { useEffect, useState } from 'react';
import { Download, FileDown, QrCode, X } from 'lucide-react';
import type { School, Student } from '../types';
import {
  buildStudentQrPayload,
  exportStudentQrCardsToPDF,
  generateStudentQrDataUrl,
} from '../utils/qrAttendance';

interface StudentQrCardsModalProps {
  open: boolean;
  onClose: () => void;
  school: School;
  students: Student[];
  title: string;
}

export const StudentQrCardsModal: React.FC<StudentQrCardsModalProps> = ({
  open,
  onClose,
  school,
  students,
  title,
}) => {
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (!open || students.length === 0) {
      setQrMap({});
      return;
    }

    let cancelled = false;
    setLoading(true);
    Promise.all(
      students.map(async (stu) => {
        const url = await generateStudentQrDataUrl(stu, 220);
        return [stu.id, url] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const next: Record<string, string> = {};
        for (const [id, url] of entries) {
          next[id] = url;
        }
        setQrMap(next);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, students]);

  if (!open) return null;

  const handleDownloadSinglePng = (stu: Student) => {
    const dataUrl = qrMap[stu.id];
    if (!dataUrl) return;
    const link = document.createElement('a');
    const safeName = stu.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    link.href = dataUrl;
    link.download = `QR_${stu.studentNumber}_${safeName}.png`;
    link.click();
  };

  const handleExportPdf = async () => {
    if (students.length === 0) return;
    setExportingPdf(true);
    try {
      await exportStudentQrCardsToPDF(school, students, title);
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kartu QR Absensi Siswa"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 truncate">
              {school.name} · {students.length} siswa
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900 truncate">
              Kartu QR Absensi — {title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={students.length === 0 || exportingPdf}
              onClick={handleExportPdf}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <FileDown className="w-4 h-4" />
              <span>{exportingPdf ? 'Menyiapkan PDF...' : 'Unduh Kartu PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal kartu QR"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 bg-slate-50/60">
          {students.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <QrCode className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="font-display text-base font-bold text-slate-900">
                Belum Ada Siswa Aktif
              </p>
              <p className="text-sm text-slate-500">
                Tambahkan siswa terlebih dahulu sebelum mencetak Kartu QR Absensi.
              </p>
            </div>
          ) : loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {students.slice(0, 6).map((stu) => (
                <div
                  key={stu.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 h-56 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {students.map((stu) => {
                const qrUrl = qrMap[stu.id];
                const payload = buildStudentQrPayload(stu);
                return (
                  <div
                    key={stu.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500 truncate">
                          {stu.className} · NIS <span className="font-mono">{stu.studentNumber}</span>
                        </p>
                        <h3 className="font-display text-sm font-bold text-slate-900 truncate mt-0.5">
                          {stu.name}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center justify-center py-2 bg-slate-50 rounded-xl border border-slate-100">
                      {qrUrl ? (
                        <img
                          src={qrUrl}
                          alt={`QR Code ${stu.name}`}
                          className="w-36 h-36 object-contain"
                        />
                      ) : (
                        <div className="w-36 h-36 flex items-center justify-center text-slate-400">
                          <QrCode className="w-8 h-8" />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span
                        title={payload}
                        className="text-[11px] font-mono text-slate-400 truncate"
                      >
                        {stu.id}
                      </span>
                      <button
                        type="button"
                        disabled={!qrUrl}
                        onClick={() => handleDownloadSinglePng(stu)}
                        className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PNG</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
