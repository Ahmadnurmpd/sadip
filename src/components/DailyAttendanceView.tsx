import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Lock,
  QrCode,
  Save,
  ScanLine,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  ALL_STATUSES,
  STATUS_META,
  type AttendanceRecord,
  type AttendanceStatus,
  type Classroom,
  type Holiday,
  type School,
  type Student,
  type UserProfile,
} from '../types';
import {
  formatTanggalIndonesia,
  getDateNonSchoolReason,
  getTodayLocalDateStr,
} from '../utils/attendanceLogic';
import { LIMITS, validateAttendanceInput } from '../utils/validation';

const QrScannerModal = lazy(() =>
  import('./QrScannerModal').then((m) => ({ default: m.QrScannerModal }))
);
const StudentQrCardsModal = lazy(() =>
  import('./StudentQrCardsModal').then((m) => ({ default: m.StudentQrCardsModal }))
);

function formatRecordTime(rec: AttendanceRecord): string {
  const ts = rec.updatedAt || rec.createdAt;
  if (!ts || typeof ts.toDate !== 'function') return '';
  try {
    return ts.toDate().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

interface DailyAttendanceViewProps {
  school: School;
  currentUser: UserProfile;
  classrooms: Classroom[];
  accessibleClassNames: string[];
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  holidays: Holiday[];
  selectedClass: string;
  onChangeClass: (cls: string) => void;
  onSaveAttendance: (
    dateStr: string,
    entries: Array<{
      student: Student;
      status: AttendanceStatus;
      notes: string;
      method?: 'manual' | 'qr';
      existingRecord?: AttendanceRecord;
    }>
  ) => Promise<void>;
}

interface DraftRow {
  status: AttendanceStatus;
  notes: string;
  method: 'manual' | 'qr';
  dirty: boolean;
}

export const DailyAttendanceView: React.FC<DailyAttendanceViewProps> = ({
  school,
  currentUser,
  classrooms,
  accessibleClassNames,
  students,
  attendanceRecords,
  holidays,
  selectedClass,
  onChangeClass,
  onSaveAttendance,
}) => {
  const todayStr = getTodayLocalDateStr();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [searchQuery, setSearchQuery] = useState('');
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmOverwriteModal, setConfirmOverwriteModal] = useState<{
    entries: Array<{
      student: Student;
      status: AttendanceStatus;
      notes: string;
      method?: 'manual' | 'qr';
      existingRecord?: AttendanceRecord;
    }>;
    existingCount: number;
    newCount: number;
  } | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [qrCardsOpen, setQrCardsOpen] = useState(false);

  const activeClass = accessibleClassNames.includes(selectedClass)
    ? selectedClass
    : accessibleClassNames[0] || '';

  const activeClassMeta = useMemo(
    () => classrooms.find((c) => c.name === activeClass),
    [classrooms, activeClass]
  );

  const isAdmin = currentUser.role === 'super_admin' || currentUser.role === 'school_admin';
  const isPrincipal = currentUser.role === 'principal';
  const isSchoolSuspended = school.status === 'suspended';
  const isPastDate = selectedDate < todayStr;
  const isFutureDate = selectedDate > todayStr;
  const canEditSelectedDate =
    !isSchoolSuspended &&
    !isPrincipal &&
    (isAdmin || !isPastDate || currentUser.canEditPastAttendance);

  const nonSchoolReason = useMemo(
    () => getDateNonSchoolReason(selectedDate, school.weekendDays, holidays),
    [selectedDate, school.weekendDays, holidays]
  );

  const classStudents = useMemo(() => {
    if (!activeClass) return [];
    return students
      .filter((s) => s.status === 'active' && s.className === activeClass)
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [students, activeClass]);

  const recordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendanceRecords) {
      if (r.date === selectedDate && r.className === activeClass) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [attendanceRecords, selectedDate, activeClass]);

  useEffect(() => {
    const nextDrafts: Record<string, DraftRow> = {};
    for (const stu of classStudents) {
      const existing = recordMap.get(stu.id);
      if (existing) {
        nextDrafts[stu.id] = {
          status: existing.status,
          notes: existing.notes || '',
          method: existing.method || 'manual',
          dirty: false,
        };
      }
    }
    setDrafts(nextDrafts);
    setFeedback(null);
  }, [selectedDate, activeClass, classStudents.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter(
      (s) => s.name.toLowerCase().includes(q) || s.studentNumber.toLowerCase().includes(q)
    );
  }, [classStudents, searchQuery]);

  const getRowState = (
    stu: Student
  ): {
    status?: AttendanceStatus;
    notes: string;
    method: 'manual' | 'qr';
    existing?: AttendanceRecord;
    dirty: boolean;
  } => {
    const existing = recordMap.get(stu.id);
    const draft = drafts[stu.id];
    if (draft) {
      return {
        status: draft.status,
        notes: draft.notes,
        method: draft.method,
        existing,
        dirty: draft.dirty,
      };
    }
    if (existing) {
      return {
        status: existing.status,
        notes: existing.notes || '',
        method: existing.method || 'manual',
        existing,
        dirty: false,
      };
    }
    return { status: undefined, notes: '', method: 'manual', existing: undefined, dirty: false };
  };

  const setStudentStatus = (stu: Student, status: AttendanceStatus) => {
    if (!canEditSelectedDate) return;
    const prev = getRowState(stu);
    setDrafts((current) => ({
      ...current,
      [stu.id]: {
        status,
        notes: prev.notes,
        method: 'manual',
        dirty: true,
      },
    }));
    setFeedback(null);
  };

  const setStudentNotes = (stu: Student, notes: string) => {
    if (!canEditSelectedDate) return;
    const prev = getRowState(stu);
    setDrafts((current) => ({
      ...current,
      [stu.id]: {
        status: prev.status || 'Hadir',
        notes: notes.slice(0, LIMITS.NOTES_MAX),
        method: prev.method,
        dirty: true,
      },
    }));
    setFeedback(null);
  };

  const markAllPresent = () => {
    if (!canEditSelectedDate) return;
    const updated: Record<string, DraftRow> = { ...drafts };
    for (const stu of classStudents) {
      const prev = getRowState(stu);
      updated[stu.id] = {
        status: 'Hadir',
        notes: prev.notes,
        method: prev.status === 'Hadir' && prev.existing ? prev.method : 'manual',
        dirty: prev.status !== 'Hadir' || !prev.existing,
      };
    }
    setDrafts(updated);
    setFeedback(null);
  };

  const summaryCounts = useMemo(() => {
    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpa = 0;
    let unmarked = 0;
    for (const stu of classStudents) {
      const st = getRowState(stu).status;
      if (st === 'Hadir') hadir++;
      else if (st === 'Sakit') sakit++;
      else if (st === 'Izin') izin++;
      else if (st === 'Alpa') alpa++;
      else unmarked++;
    }
    return { hadir, sakit, izin, alpa, unmarked };
  }, [classStudents, drafts, recordMap]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePrepareSave = () => {
    if (isSchoolSuspended) {
      setFeedback({
        type: 'error',
        text: 'Sekolah sedang dinonaktifkan sementara. Pencatatan absensi tidak tersedia hingga sekolah diaktifkan kembali.',
      });
      return;
    }
    if (!canEditSelectedDate) {
      setFeedback({
        type: 'error',
        text: 'Anda tidak memiliki izin untuk mengubah data absensi tanggal lampau.',
      });
      return;
    }
    if (isFutureDate) {
      setFeedback({
        type: 'error',
        text: 'Tidak dapat mengisi absensi untuk tanggal yang akan datang.',
      });
      return;
    }

    const entriesToSave: Array<{
      student: Student;
      status: AttendanceStatus;
      notes: string;
      method?: 'manual' | 'qr';
      existingRecord?: AttendanceRecord;
    }> = [];

    for (const stu of classStudents) {
      const row = getRowState(stu);
      if (!row.status) continue;

      const hasChanged =
        !row.existing ||
        row.existing.status !== row.status ||
        (row.existing.notes || '') !== row.notes.trim();

      if (!hasChanged) continue;

      const err = validateAttendanceInput({
        date: selectedDate,
        status: row.status,
        notes: row.notes,
      });
      if (err) {
        setFeedback({ type: 'error', text: `${stu.name}: ${err}` });
        return;
      }

      entriesToSave.push({
        student: stu,
        status: row.status,
        notes: row.notes.trim(),
        method: row.method,
        existingRecord: row.existing,
      });
    }

    if (entriesToSave.length === 0) {
      setFeedback({
        type: 'error',
        text: 'Belum ada perubahan absensi baru untuk disimpan. Pilih status siswa terlebih dahulu.',
      });
      return;
    }

    const existingCount = entriesToSave.filter((e) => Boolean(e.existingRecord)).length;
    const newCount = entriesToSave.length - existingCount;

    if (existingCount > 0 || isPastDate) {
      setConfirmOverwriteModal({
        entries: entriesToSave,
        existingCount,
        newCount,
      });
      return;
    }

    void executeSave(entriesToSave);
  };

  const executeSave = async (
    entries: Array<{
      student: Student;
      status: AttendanceStatus;
      notes: string;
      method?: 'manual' | 'qr';
      existingRecord?: AttendanceRecord;
    }>
  ) => {
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveAttendance(selectedDate, entries);
      setConfirmOverwriteModal(null);
      setDrafts((prev) => {
        const cleaned = { ...prev };
        for (const item of entries) {
          cleaned[item.student.id] = {
            status: item.status,
            notes: item.notes,
            method: item.method || 'manual',
            dirty: false,
          };
        }
        return cleaned;
      });
      setFeedback({
        type: 'success',
        text: `Berhasil menyimpan ${entries.length} catatan absensi kelas ${activeClass} (${formatTanggalIndonesia(selectedDate)}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan absensi ke database.',
      });
    } finally {
      setSaving(false);
    }
  };

  const draftStatusesByStudent = useMemo(() => {
    const map: Record<string, AttendanceStatus | undefined> = {};
    for (const [sid, row] of Object.entries(drafts) as Array<[string, DraftRow]>) {
      map[sid] = row.status;
    }
    return map;
  }, [drafts]);

  const handleRecordQrScan = async (params: {
    student: Student;
    status: AttendanceStatus;
    notes: string;
    autoSave: boolean;
    existingRecord?: AttendanceRecord;
    switchToClass?: string;
  }) => {
    if (isSchoolSuspended) {
      throw new Error('Sekolah sedang dinonaktifkan sementara. Pencatatan absensi tidak dapat dilakukan.');
    }
    if (!canEditSelectedDate) {
      throw new Error('Anda tidak memiliki izin untuk mengubah data absensi tanggal ini.');
    }
    if (isFutureDate) {
      throw new Error('Tidak dapat mengisi absensi untuk tanggal yang akan datang.');
    }

    const cleanNotes = params.notes.slice(0, LIMITS.NOTES_MAX).trim();
    const err = validateAttendanceInput({
      date: selectedDate,
      status: params.status,
      notes: cleanNotes,
    });
    if (err) {
      throw new Error(`${params.student.name}: ${err}`);
    }

    if (params.switchToClass && params.switchToClass !== activeClass) {
      onChangeClass(params.switchToClass);
    }

    if (params.autoSave) {
      await onSaveAttendance(selectedDate, [
        {
          student: params.student,
          status: params.status,
          notes: cleanNotes,
          method: 'qr',
          existingRecord: params.existingRecord,
        },
      ]);
      setDrafts((prev) => ({
        ...prev,
        [params.student.id]: {
          status: params.status,
          notes: cleanNotes,
          method: 'qr',
          dirty: false,
        },
      }));
      setFeedback({
        type: 'success',
        text: `QR Scan: ${params.student.name} tercatat ${params.status} (${formatTanggalIndonesia(selectedDate)}).`,
      });
    } else {
      setDrafts((prev) => ({
        ...prev,
        [params.student.id]: {
          status: params.status,
          notes: cleanNotes,
          method: 'qr',
          dirty: true,
        },
      }));
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-sky-50/90 via-white to-emerald-50/90 border border-sky-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-emerald-700">
            SADIP · Pencatatan Harian · Anti Duplikasi per Siswa &amp; Tanggal
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
            Absensi Harian Siswa
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={classStudents.length === 0}
            onClick={() => setQrCardsOpen(true)}
            className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-violet-600" />
            <span>Kartu QR</span>
          </button>
          {!isPrincipal && (
            <button
              type="button"
              disabled={!canEditSelectedDate || isFutureDate || accessibleClassNames.length === 0}
              onClick={() => setQrScannerOpen(true)}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <ScanLine className="w-4 h-4" />
              <span>Scan QR</span>
            </button>
          )}
          <button
            type="button"
            disabled={!canEditSelectedDate || isFutureDate || classStudents.length === 0}
            onClick={markAllPresent}
            className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Tandai Semua Hadir</span>
          </button>
          <button
            type="button"
            disabled={saving || !canEditSelectedDate || isFutureDate || classStudents.length === 0}
            onClick={handlePrepareSave}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Absensi'}</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-sky-200/80 rounded-2xl p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal Absensi
            </label>
            <input
              type="date"
              value={selectedDate}
              max={todayStr}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Pilih Kelas
            </label>
            {accessibleClassNames.length <= 4 ? (
              <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl">
                {accessibleClassNames.map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => onChangeClass(cls)}
                    className={`flex-1 min-w-[80px] min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      activeClass === cls
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cls}
                  </button>
                ))}
              </div>
            ) : (
              <select
                value={activeClass}
                onChange={(e) => onChangeClass(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {accessibleClassNames.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cari Siswa
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama atau NIS..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 text-xs tabular-nums">
          <span className="font-medium text-slate-600">
            {formatTanggalIndonesia(selectedDate)} · Kelas {activeClass || '-'}
            {activeClassMeta?.teacherName ? ` · Guru Kelas: ${activeClassMeta.teacherName}` : ''} ·{' '}
            {classStudents.length} siswa
          </span>
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700">
              Hadir: {summaryCounts.hadir}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800">
              Izin: {summaryCounts.izin}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-700">
              Sakit: {summaryCounts.sakit}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700">
              Alpa: {summaryCounts.alpa}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-600">
              Belum Diisi: {summaryCounts.unmarked}
            </span>
          </div>
        </div>
      </div>

      {nonSchoolReason && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-sm text-amber-900">
          <AlertTriangle className="w-4.5 h-4.5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Tanggal Non-Efektif:</span> {nonSchoolReason}. Catatan pada tanggal libur tidak dimasukkan ke pembagi hari efektif laporan bulanan.
          </div>
        </div>
      )}

      {isSchoolSuspended && (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-sm text-orange-900">
          <Lock className="w-4.5 h-4.5 text-orange-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Sekolah Dinonaktifkan Sementara:</span> Pencatatan absensi manual dan QR Code dinonaktifkan selama status sekolah ditangguhkan. Seluruh data siswa, kelas, dan riwayat absensi tetap tersimpan aman.
          </div>
        </div>
      )}

      {isPrincipal && (
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-sm text-sky-900">
          <Lock className="w-4.5 h-4.5 text-sky-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Mode Pemantauan Kepala Sekolah:</span> Anda dapat memantau kehadiran seluruh kelas secara real-time. Pengisian dan perubahan absensi harian dilakukan oleh Guru Kelas atau Admin Sekolah.
          </div>
        </div>
      )}

      {!isSchoolSuspended && !isPrincipal && !canEditSelectedDate && (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-sm text-orange-900">
          <Lock className="w-4.5 h-4.5 text-orange-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Akses Terkunci untuk Tanggal Lampau:</span> Akun guru Anda hanya diizinkan mengisi atau mengubah absensi hari ini. Hubungi Administrator jika perlu izin edit riwayat lampau.
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-2xl p-3.5 border text-sm flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-orange-50 border-orange-200 text-orange-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <Check className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
          ) : (
            <ShieldAlert className="w-4.5 h-4.5 text-orange-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {filteredStudents.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
          <p className="font-display text-base font-bold text-slate-900">
            {activeClass ? `Tidak Ada Siswa di Kelas ${activeClass}` : 'Belum Ada Kelas Tersedia'}
          </p>
          <p className="text-sm text-slate-500">
            {searchQuery
              ? 'Tidak ditemukan siswa yang cocok dengan kata kunci pencarian.'
              : 'Tambahkan siswa ke kelas ini melalui menu Manajemen Kelas atau Data Siswa.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-sky-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="bg-gradient-to-r from-sky-600 to-emerald-600 text-white px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2">
            <span>Daftar Kehadiran Kelas {activeClass || '-'}</span>
            <span className="hidden lg:inline">Status Kehadiran &amp; Catatan</span>
          </div>
          <div className="divide-y divide-sky-100">
            {filteredStudents.map((stu, idx) => {
              const row = getRowState(stu);
              return (
                <div
                  key={stu.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 odd:bg-white even:bg-sky-50/40 hover:bg-emerald-50/45 transition-colors"
                >
                  <div className="min-w-0 lg:w-64">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-mono text-slate-400 tabular-nums w-6 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <p className="text-sm font-bold text-slate-900 truncate">{stu.name}</p>
                    </div>
                    <p className="text-xs text-slate-500 pl-8 mt-0.5 tabular-nums">
                      NIS {stu.studentNumber} ·{' '}
                      {row.existing ? (
                        <span className="text-emerald-700 font-medium">
                          Tersimpan ({row.existing.recordedByName}
                          {formatRecordTime(row.existing)
                            ? ` · ${formatRecordTime(row.existing)}`
                            : ''}
                          )
                        </span>
                      ) : (
                        <span>Belum tersimpan</span>
                      )}
                    </p>
                  </div>

                  <div className="grid grid-cols-4 gap-2 sm:w-auto lg:min-w-[340px]">
                    {ALL_STATUSES.map((st) => {
                      const meta = STATUS_META[st];
                      const selected = row.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={!canEditSelectedDate}
                          onClick={() => setStudentStatus(stu, st)}
                          className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                            selected
                              ? `${meta.activeBg} ${meta.activeText} ${meta.activeBorder}`
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-sky-50/60'
                          }`}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="lg:w-64">
                    <input
                      type="text"
                      disabled={!canEditSelectedDate}
                      maxLength={LIMITS.NOTES_MAX}
                      value={row.notes}
                      onChange={(e) => setStudentNotes(stu, e.target.value)}
                      placeholder={
                        row.existing
                          ? 'Catatan koreksi / keterangan perubahan...'
                          : 'Catatan (opsional, mis. demam)'
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {confirmOverwriteModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Konfirmasi Pembaruan Data Absensi
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Anda akan menyimpan perubahan pada tanggal{' '}
                  <span className="font-semibold text-slate-900">
                    {formatTanggalIndonesia(selectedDate)}
                  </span>{' '}
                  untuk kelas <span className="font-semibold text-slate-900">{activeClass}</span>:
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-1 tabular-nums text-slate-700">
              <p>
                • Catatan baru yang dibuat:{' '}
                <span className="font-bold">{confirmOverwriteModal.newCount}</span> siswa
              </p>
              <p>
                • Catatan historis yang diperbarui:{' '}
                <span className="font-bold">{confirmOverwriteModal.existingCount}</span> siswa
              </p>
            </div>

            <p className="text-xs text-slate-500">
              Riwayat yang sudah ada tidak akan tertimpa tanpa konfirmasi ini. Lanjutkan penyimpanan ke database?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmOverwriteModal(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => executeSave(confirmOverwriteModal.entries)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Ya, Simpan Perubahan'}
              </button>
            </div>
          </div>
        </div>
      )}
      {qrScannerOpen && (
        <Suspense fallback={null}>
          <QrScannerModal
            open={qrScannerOpen}
            onClose={() => setQrScannerOpen(false)}
            school={school}
            activeClass={activeClass}
            selectedDate={selectedDate}
            accessibleClassNames={accessibleClassNames}
            students={students}
            attendanceRecords={attendanceRecords}
            draftStatuses={draftStatusesByStudent}
            onRecordQrScan={handleRecordQrScan}
          />
        </Suspense>
      )}

      {qrCardsOpen && (
        <Suspense fallback={null}>
          <StudentQrCardsModal
            open={qrCardsOpen}
            onClose={() => setQrCardsOpen(false)}
            school={school}
            students={classStudents}
            title={activeClass || 'Kelas'}
          />
        </Suspense>
      )}
    </div>
  );
};
