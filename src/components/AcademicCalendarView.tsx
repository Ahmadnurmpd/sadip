import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  HOLIDAY_TYPES,
  type AcademicYearRecord,
  type AttendanceRecord,
  type Holiday,
  type HolidayType,
  type School,
  type UserProfile,
} from '../types';
import {
  BULAN_INDONESIA,
  formatTanggalIndonesia,
  formatTanggalPendek,
  getCurrentYearMonth,
  getDaysInMonth,
  getEffectiveSchoolDays,
  getMonthNameIndonesia,
  getTodayLocalDateStr,
  toDateStr,
} from '../utils/attendanceLogic';
import { LIMITS, validateAcademicYearInput, validateHolidayInput } from '../utils/validation';

interface AcademicCalendarViewProps {
  school: School;
  currentUser: UserProfile;
  academicYears: AcademicYearRecord[];
  holidays: Holiday[];
  attendanceRecords: AttendanceRecord[];
  onSaveAcademicYear: (input: {
    id?: string;
    name: string;
    startDate: string;
    endDate: string;
    isActive: boolean;
  }) => Promise<void>;
  onDeleteAcademicYear: (academicYearId: string) => Promise<void>;
  onUpdateWeekendDays: (weekendDays: number[]) => Promise<void>;
  onSaveHoliday: (
    input: { date: string; name: string; type: HolidayType },
    isUpdate: boolean
  ) => Promise<void>;
  onDeleteHoliday: (holidayIdOrDate: string) => Promise<void>;
}

const WEEKDAY_CONFIG: Array<{ dow: number; label: string; short: string }> = [
  { dow: 1, label: 'Senin', short: 'Sen' },
  { dow: 2, label: 'Selasa', short: 'Sel' },
  { dow: 3, label: 'Rabu', short: 'Rab' },
  { dow: 4, label: 'Kamis', short: 'Kam' },
  { dow: 5, label: 'Jumat', short: 'Jum' },
  { dow: 6, label: 'Sabtu', short: 'Sab' },
  { dow: 0, label: 'Minggu', short: 'Min' },
];

type CalendarSubTab = 'calendar' | 'weekdays' | 'years';

interface PendingConfirmAction {
  title: string;
  description: string;
  affectedCount: number;
  onConfirm: () => Promise<void>;
}

function getHolidayStyle(type: HolidayType | string): {
  bg: string;
  border: string;
  text: string;
  badge: string;
} {
  if (type === 'Libur Nasional' || type === 'Cuti Bersama') {
    return {
      bg: 'bg-orange-50/90',
      border: 'border-orange-200',
      text: 'text-orange-900',
      badge: 'bg-orange-100 text-orange-800',
    };
  }
  if (type === 'Libur Semester') {
    return {
      bg: 'bg-sky-50/90',
      border: 'border-sky-200',
      text: 'text-sky-900',
      badge: 'bg-sky-100 text-sky-800',
    };
  }
  if (type === 'Libur Kegiatan Tertentu') {
    return {
      bg: 'bg-amber-50/90',
      border: 'border-amber-200',
      text: 'text-amber-900',
      badge: 'bg-amber-100 text-amber-900',
    };
  }
  return {
    bg: 'bg-amber-50/80',
    border: 'border-amber-200',
    text: 'text-amber-900',
    badge: 'bg-amber-100 text-amber-800',
  };
}

export const AcademicCalendarView: React.FC<AcademicCalendarViewProps> = ({
  school,
  currentUser,
  academicYears,
  holidays,
  attendanceRecords,
  onSaveAcademicYear,
  onDeleteAcademicYear,
  onUpdateWeekendDays,
  onSaveHoliday,
  onDeleteHoliday,
}) => {
  const isAdmin = currentUser.role === 'super_admin' || currentUser.role === 'school_admin';
  const isPrincipal = currentUser.role === 'principal';

  const { year: currentYear, month: currentMonth } = getCurrentYearMonth();
  const todayStr = getTodayLocalDateStr();

  const [subTab, setSubTab] = useState<CalendarSubTab>('calendar');
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedDate, setSelectedDate] = useState(todayStr);

  // Holiday form state
  const [holidayDate, setHolidayDate] = useState(todayStr);
  const [holidayName, setHolidayName] = useState('');
  const [holidayType, setHolidayType] = useState<HolidayType>('Libur Nasional');
  const [holidayBusy, setHolidayBusy] = useState(false);
  const [holidayListScope, setHolidayListScope] = useState<'month' | 'all'>('month');

  // Weekday (Senin-Minggu) draft state
  const [draftWeekendDays, setDraftWeekendDays] = useState<number[]>(school.weekendDays);
  const [weekdaysBusy, setWeekdaysBusy] = useState(false);

  useEffect(() => {
    setDraftWeekendDays(school.weekendDays);
  }, [school.weekendDays]);

  // Academic year form state
  const [ayName, setAyName] = useState('');
  const [ayStartDate, setAyStartDate] = useState('');
  const [ayEndDate, setAyEndDate] = useState('');
  const [aySetActive, setAySetActive] = useState(true);
  const [ayBusy, setAyBusy] = useState(false);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmModal, setConfirmModal] = useState<PendingConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const activeAcademicYearMeta = useMemo(() => {
    return (
      academicYears.find((ay) => ay.isActive) ||
      academicYears.find((ay) => ay.name === school.academicYear) ||
      null
    );
  }, [academicYears, school.academicYear]);

  const sortedAcademicYears = useMemo(() => {
    return [...academicYears].sort(
      (a, b) => Number(b.isActive) - Number(a.isActive) || b.name.localeCompare(a.name, 'id')
    );
  }, [academicYears]);

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([
      currentYear - 1,
      currentYear,
      currentYear + 1,
      currentYear + 2,
    ]);
    for (const h of holidays) {
      if (/^\d{4}-/.test(h.date)) {
        const y = Number(h.date.slice(0, 4));
        if (!Number.isNaN(y)) yearSet.add(y);
      }
    }
    return Array.from(yearSet).sort((a, b) => a - b);
  }, [currentYear, holidays]);

  const holidayByDate = useMemo(() => {
    const map = new Map<string, Holiday>();
    for (const h of holidays) {
      map.set(h.date, h);
    }
    return map;
  }, [holidays]);

  // Deduplicated attendance count per date (never automatically modified)
  const attendanceCountByDate = useMemo(() => {
    const seenByDate = new Map<string, Set<string>>();
    for (const rec of attendanceRecords) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.date) || !rec.studentId) continue;
      let set = seenByDate.get(rec.date);
      if (!set) {
        set = new Set<string>();
        seenByDate.set(rec.date, set);
      }
      set.add(rec.studentId);
    }
    const counts = new Map<string, number>();
    seenByDate.forEach((set, dateStr) => {
      counts.set(dateStr, set.size);
    });
    return counts;
  }, [attendanceRecords]);

  const effectiveInfo = useMemo(
    () => getEffectiveSchoolDays(selectedYear, selectedMonth, school.weekendDays, holidays),
    [selectedYear, selectedMonth, school.weekendDays, holidays]
  );

  // Build Monday-first monthly calendar grid
  const calendarCells = useMemo(() => {
    const totalDays = getDaysInMonth(selectedYear, selectedMonth);
    const firstDow = new Date(selectedYear, selectedMonth - 1, 1).getDay(); // 0=Sun..6=Sat
    const leadingEmpty = (firstDow + 6) % 7; // Mon=0..Sun=6
    const cells: Array<{
      key: string;
      day: number | null;
      dateStr: string;
      dow: number;
      isWeekend: boolean;
      holiday: Holiday | null;
      isEffective: boolean;
      isToday: boolean;
      attendanceCount: number;
    }> = [];

    for (let i = 0; i < leadingEmpty; i++) {
      cells.push({
        key: `empty-start-${i}`,
        day: null,
        dateStr: '',
        dow: (i + 1) % 7,
        isWeekend: false,
        holiday: null,
        isEffective: false,
        isToday: false,
        attendanceCount: 0,
      });
    }

    for (let day = 1; day <= totalDays; day++) {
      const dateStr = toDateStr(selectedYear, selectedMonth, day);
      const dow = new Date(selectedYear, selectedMonth - 1, day).getDay();
      const isWeekend = school.weekendDays.includes(dow);
      const holiday = holidayByDate.get(dateStr) || null;
      const isEffective = !isWeekend && !holiday;
      cells.push({
        key: dateStr,
        day,
        dateStr,
        dow,
        isWeekend,
        holiday,
        isEffective,
        isToday: dateStr === todayStr,
        attendanceCount: attendanceCountByDate.get(dateStr) || 0,
      });
    }

    while (cells.length % 7 !== 0) {
      cells.push({
        key: `empty-end-${cells.length}`,
        day: null,
        dateStr: '',
        dow: 0,
        isWeekend: false,
        holiday: null,
        isEffective: false,
        isToday: false,
        attendanceCount: 0,
      });
    }

    return cells;
  }, [selectedYear, selectedMonth, school.weekendDays, holidayByDate, todayStr, attendanceCountByDate]);

  const activeWeekdaysLabel = useMemo(() => {
    const active = WEEKDAY_CONFIG.filter((d) => !school.weekendDays.includes(d.dow)).map(
      (d) => d.short
    );
    return active.length > 0 ? active.join(', ') : 'Tidak ada hari sekolah aktif';
  }, [school.weekendDays]);

  const displayedHolidays = useMemo(() => {
    const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-`;
    const list =
      holidayListScope === 'month'
        ? holidays.filter((h) => h.date.startsWith(monthPrefix))
        : holidays;
    return [...list].sort((a, b) => a.date.localeCompare(b.date));
  }, [holidays, holidayListScope, selectedYear, selectedMonth]);

  const selectedDateHoliday = holidayByDate.get(selectedDate) || null;
  const selectedDateDow = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) return -1;
    const [y, m, d] = selectedDate.split('-').map(Number);
    return new Date(y, m - 1, d).getDay();
  }, [selectedDate]);
  const selectedDateIsWeekend =
    selectedDateDow >= 0 && school.weekendDays.includes(selectedDateDow);
  const selectedDateAttendanceCount = attendanceCountByDate.get(selectedDate) || 0;

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    const now = getCurrentYearMonth();
    setSelectedYear(now.year);
    setSelectedMonth(now.month);
    setSelectedDate(todayStr);
    if (isAdmin) {
      const existing = holidayByDate.get(todayStr);
      setHolidayDate(todayStr);
      if (existing) {
        setHolidayName(existing.name);
        setHolidayType(existing.type);
      }
    }
  };

  const handleSelectCalendarCell = (dateStr: string) => {
    if (!dateStr) return;
    setSelectedDate(dateStr);
    setNotice(null);
    if (isAdmin) {
      setHolidayDate(dateStr);
      const existing = holidayByDate.get(dateStr);
      if (existing) {
        setHolidayName(existing.name);
        setHolidayType(existing.type);
      } else {
        setHolidayName('');
      }
    }
  };

  const executeSaveHoliday = async (date: string, name: string, type: HolidayType) => {
    const isUpdate = holidays.some((h) => h.date === date);
    setHolidayBusy(true);
    setNotice(null);
    try {
      await onSaveHoliday({ date, name, type }, isUpdate);
      setHolidayName('');
      setNotice({
        type: 'success',
        text: isUpdate
          ? `Hari libur tanggal ${formatTanggalPendek(date)} berhasil diperbarui.`
          : `Hari libur "${name}" (${formatTanggalPendek(date)}) berhasil disimpan dan otomatis dikecualikan dari rekap absensi.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan hari libur.',
      });
    } finally {
      setHolidayBusy(false);
    }
  };

  const handleHolidaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const err = validateHolidayInput({ date: holidayDate, name: holidayName, type: holidayType });
    if (err) {
      setNotice({ type: 'error', text: err });
      return;
    }

    const existingAttendanceCount = attendanceCountByDate.get(holidayDate) || 0;
    if (existingAttendanceCount > 0) {
      setConfirmModal({
        title: 'Tanggal Ini Memiliki Riwayat Absensi',
        description: `Terdapat ${existingAttendanceCount} catatan absensi siswa pada ${formatTanggalIndonesia(
          holidayDate
        )}. Menandai tanggal ini sebagai hari libur TIDAK akan menghapus atau mengubah riwayat absensi lama secara otomatis, namun tanggal tersebut akan dikecualikan dari hari efektif rekap absensi.`,
        affectedCount: existingAttendanceCount,
        onConfirm: () => executeSaveHoliday(holidayDate, holidayName, holidayType),
      });
      return;
    }

    await executeSaveHoliday(holidayDate, holidayName, holidayType);
  };

  const handleDeleteHolidayClick = async (h: Holiday) => {
    if (!isAdmin) return;
    setHolidayBusy(true);
    setNotice(null);
    try {
      await onDeleteHoliday(h.id);
      if (holidayDate === h.date) {
        setHolidayName('');
      }
      setNotice({
        type: 'success',
        text: `Hari libur "${h.name}" (${formatTanggalPendek(h.date)}) dihapus.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus hari libur.',
      });
    } finally {
      setHolidayBusy(false);
    }
  };

  const toggleDraftWeekday = (dow: number) => {
    if (!isAdmin) return;
    setDraftWeekendDays((prev) =>
      prev.includes(dow) ? prev.filter((d) => d !== dow) : [...prev, dow].sort((a, b) => a - b)
    );
  };

  const executeSaveWeekendDays = async (nextWeekendDays: number[]) => {
    setWeekdaysBusy(true);
    setNotice(null);
    try {
      await onUpdateWeekendDays(nextWeekendDays);
      setNotice({
        type: 'success',
        text: 'Pengaturan hari sekolah (Senin–Minggu) berhasil disimpan dan langsung tersinkron dengan perhitungan rekap.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan hari sekolah.',
      });
    } finally {
      setWeekdaysBusy(false);
    }
  };

  const handleSaveWeekendDaysClick = async () => {
    if (!isAdmin) return;
    if (draftWeekendDays.length >= 7) {
      setNotice({
        type: 'error',
        text: 'Minimal harus ada 1 hari sekolah aktif dalam seminggu.',
      });
      return;
    }

    // Check newly disabled days of week that already have recorded attendance
    const newlyDisabledDows = draftWeekendDays.filter((d) => !school.weekendDays.includes(d));
    let affectedRecords = 0;
    if (newlyDisabledDows.length > 0) {
      const seen = new Set<string>();
      for (const rec of attendanceRecords) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.date)) continue;
        const [y, m, d] = rec.date.split('-').map(Number);
        const dow = new Date(y, m - 1, d).getDay();
        if (newlyDisabledDows.includes(dow)) {
          seen.add(`${rec.studentId}_${rec.date}`);
        }
      }
      affectedRecords = seen.size;
    }

    if (affectedRecords > 0) {
      const disabledLabels = newlyDisabledDows
        .map((dow) => WEEKDAY_CONFIG.find((w) => w.dow === dow)?.label || '')
        .filter(Boolean)
        .join(', ');
      setConfirmModal({
        title: 'Konfirmasi Perubahan Hari Sekolah',
        description: `Terdapat ${affectedRecords} catatan absensi historis pada hari ${disabledLabels}. Mengubah hari tersebut menjadi hari tanpa kegiatan belajar TIDAK akan mengubah atau menghapus riwayat absensi lama secara otomatis, namun hari tersebut tidak dihitung dalam hari efektif rekap.`,
        affectedCount: affectedRecords,
        onConfirm: () => executeSaveWeekendDays(draftWeekendDays),
      });
      return;
    }

    await executeSaveWeekendDays(draftWeekendDays);
  };

  const handleAddAcademicYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const err = validateAcademicYearInput({
      name: ayName,
      startDate: ayStartDate,
      endDate: ayEndDate,
    });
    if (err) {
      setNotice({ type: 'error', text: err });
      return;
    }
    setAyBusy(true);
    setNotice(null);
    try {
      await onSaveAcademicYear({
        name: ayName,
        startDate: ayStartDate,
        endDate: ayEndDate,
        isActive: aySetActive,
      });
      setAyName('');
      setAyStartDate('');
      setAyEndDate('');
      setNotice({
        type: 'success',
        text: `Tahun ajaran "${ayName.trim()}" berhasil ditambahkan.`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal menyimpan tahun ajaran.',
      });
    } finally {
      setAyBusy(false);
    }
  };

  const handleActivateAcademicYear = async (ay: AcademicYearRecord) => {
    if (!isAdmin) return;
    setAyBusy(true);
    setNotice(null);
    try {
      await onSaveAcademicYear({
        id: ay.id,
        name: ay.name,
        startDate: ay.startDate || '',
        endDate: ay.endDate || '',
        isActive: true,
      });
      setNotice({
        type: 'success',
        text: `Tahun ajaran aktif diubah menjadi "${ay.name}".`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal mengaktifkan tahun ajaran.',
      });
    } finally {
      setAyBusy(false);
    }
  };

  const handleDeleteAcademicYearClick = async (ay: AcademicYearRecord) => {
    if (!isAdmin || ay.isActive) return;
    setAyBusy(true);
    setNotice(null);
    try {
      await onDeleteAcademicYear(ay.id);
      setNotice({
        type: 'success',
        text: `Tahun ajaran "${ay.name}" berhasil dihapus.`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal menghapus tahun ajaran.',
      });
    } finally {
      setAyBusy(false);
    }
  };

  const weekdaysDirty = useMemo(() => {
    const a = [...school.weekendDays].sort((x, y) => x - y).join(',');
    const b = [...draftWeekendDays].sort((x, y) => x - y).join(',');
    return a !== b;
  }, [school.weekendDays, draftWeekendDays]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-gradient-to-r from-orange-50/90 via-white to-amber-50/85 border border-orange-200/80 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-orange-700">
            SADIP · {school.name} ·{' '}
            {isAdmin
              ? 'Kelola Kalender Efektif, Hari Sekolah & Tahun Ajaran'
              : isPrincipal
                ? 'Tampilan Kalender Akademik Kepala Sekolah (Hanya Lihat)'
                : 'Kalender Akademik Sekolah (Hanya Lihat)'}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
            Kalender Akademik &amp; Hari Efektif
          </h1>
        </div>

        <div className="bg-white/90 border border-orange-200/80 rounded-xl px-3.5 py-2 text-xs flex flex-wrap items-center gap-3 shrink-0">
          <div>
            <span className="text-slate-500">Tahun Ajaran Aktif: </span>
            <span className="font-mono font-bold text-slate-900">{school.academicYear}</span>
            {activeAcademicYearMeta?.startDate && activeAcademicYearMeta?.endDate && (
              <span className="text-slate-500 ml-1.5">
                ({formatTanggalPendek(activeAcademicYearMeta.startDate)} –{' '}
                {formatTanggalPendek(activeAcademicYearMeta.endDate)})
              </span>
            )}
          </div>
          <span className="text-slate-300 hidden sm:inline">|</span>
          <div>
            <span className="text-slate-500">Hari Aktif: </span>
            <span className="font-semibold text-emerald-700">{activeWeekdaysLabel}</span>
          </div>
        </div>
      </div>

      {/* KPI Monthly Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-gradient-to-br from-emerald-50/90 to-white border border-emerald-200/90 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-emerald-800">Hari Sekolah Efektif</p>
            <CalendarCheck2 className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="font-display text-2xl font-bold text-emerald-950 mt-1">
            {effectiveInfo.effectiveCount} hari
          </p>
          <p className="text-[11px] text-emerald-800/80 mt-0.5">
            {getMonthNameIndonesia(selectedMonth)} {selectedYear}
          </p>
        </div>

        <div className="bg-gradient-to-br from-orange-50/95 to-white border border-orange-200/90 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-orange-800">Hari Libur Terdaftar</p>
            <CalendarOff className="w-4 h-4 text-orange-700 shrink-0" />
          </div>
          <p className="font-display text-2xl font-bold text-orange-950 mt-1">
            {effectiveInfo.holidayCount} hari
          </p>
          <p className="text-[11px] text-orange-800/80 mt-0.5">
            Tidak dihitung Alpa di rekap
          </p>
        </div>

        <div className="bg-gradient-to-br from-slate-100/85 to-white border border-slate-200 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">Tanpa Kegiatan Belajar</p>
            <CalendarDays className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <p className="font-display text-2xl font-bold text-slate-900 mt-1">
            {effectiveInfo.weekendCount} hari
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Sesuai jadwal Senin–Minggu</p>
        </div>

        <div className="bg-gradient-to-br from-sky-50/90 to-white border border-sky-200/80 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-sky-700">Total Hari Kalender</p>
            <CalendarRange className="w-4 h-4 text-sky-600 shrink-0" />
          </div>
          <p className="font-display text-2xl font-bold text-sky-950 mt-1">
            {effectiveInfo.totalCalendarDays} hari
          </p>
          <p className="text-[11px] text-sky-700/80 mt-0.5">
            {holidays.length} libur tersimpan total
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 p-1 bg-orange-100/60 border border-orange-200/60 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => {
              setSubTab('calendar');
              setNotice(null);
            }}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'calendar'
                ? 'bg-white text-orange-950 shadow-sm'
                : 'text-orange-900/75 hover:text-orange-950'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5 text-orange-600" />
            <span>Kalender Bulanan &amp; Hari Libur</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('weekdays');
              setNotice(null);
            }}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'weekdays'
                ? 'bg-white text-orange-950 shadow-sm'
                : 'text-orange-900/75 hover:text-orange-950'
            }`}
          >
            <CalendarCheck2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>Hari Sekolah (Senin–Minggu)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('years');
              setNotice(null);
            }}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'years'
                ? 'bg-white text-orange-950 shadow-sm'
                : 'text-orange-900/75 hover:text-orange-950'
            }`}
          >
            <CalendarRange className="w-3.5 h-3.5 text-amber-600" />
            <span>Tahun Ajaran ({sortedAcademicYears.length})</span>
          </button>
        </div>

        {!isAdmin && (
          <p className="text-xs text-slate-500">
            Hak akses Anda: <strong className="text-slate-700">Hanya Lihat</strong> (pengaturan diubah oleh Admin Sekolah)
          </p>
        )}
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-sm flex items-start gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-orange-50 border-orange-200 text-orange-900'
          }`}
        >
          <Check className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* SUB-TAB 1: KALENDER BULANAN & MANAJEMEN HARI LIBUR */}
      {subTab === 'calendar' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Monthly Grid */}
          <div className="xl:col-span-8 bg-white border border-orange-200/80 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
            {/* Month Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Bulan sebelumnya"
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-orange-200 bg-orange-50/70 text-orange-800 hover:bg-orange-100 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <select
                  aria-label="Pilih bulan"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {BULAN_INDONESIA.map((mName, idx) => (
                    <option key={mName} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Pilih tahun"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-sm font-mono font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Bulan berikutnya"
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-orange-200 bg-orange-50/70 text-orange-800 hover:bg-orange-100 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleGoToday}
                className="min-h-[36px] px-3 py-1.5 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-xs font-semibold text-orange-800 cursor-pointer whitespace-nowrap"
              >
                Bulan Ini
              </button>
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pb-1 border-b border-orange-100">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300 inline-block" />
                <span>Hari Sekolah Efektif ({effectiveInfo.effectiveCount})</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-amber-100 border border-amber-300 inline-block" />
                <span>Hari Libur ({effectiveInfo.holidayCount})</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-slate-100 border border-slate-300 inline-block" />
                <span>Tanpa Kegiatan Belajar ({effectiveInfo.weekendCount})</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-white ring-2 ring-sky-500 inline-block" />
                <span>Hari Ini</span>
              </span>
            </div>

            {/* 7-column Day Header */}
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAY_CONFIG.map((w) => {
                const isOff = school.weekendDays.includes(w.dow);
                return (
                  <div
                    key={w.dow}
                    className={`py-2 rounded-lg text-xs font-bold ${
                      isOff ? 'bg-slate-600 text-white' : 'bg-orange-600 text-white'
                    }`}
                  >
                    {w.short}
                  </div>
                );
              })}
            </div>

            {/* Calendar Cells */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell) => {
                if (!cell.day) {
                  return (
                    <div
                      key={cell.key}
                      className="min-h-[76px] sm:min-h-[86px] rounded-xl bg-slate-50/50 border border-dashed border-slate-100"
                    />
                  );
                }

                const isSelected = selectedDate === cell.dateStr;
                const holidayStyle = cell.holiday ? getHolidayStyle(cell.holiday.type) : null;

                let cellContainerClass =
                  'bg-emerald-50/45 border-emerald-200/80 hover:border-emerald-400';
                if (cell.holiday && holidayStyle) {
                  cellContainerClass = `${holidayStyle.bg} ${holidayStyle.border} hover:border-amber-400`;
                } else if (cell.isWeekend) {
                  cellContainerClass =
                    'bg-slate-100/80 border-slate-200 hover:border-slate-300';
                }

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => handleSelectCalendarCell(cell.dateStr)}
                    className={`min-h-[76px] sm:min-h-[86px] p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${cellContainerClass} ${
                      cell.isToday ? 'ring-2 ring-sky-500' : ''
                    } ${isSelected ? 'outline-2 outline-slate-900 outline-offset-1' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span
                        className={`text-xs sm:text-sm font-mono font-bold tabular-nums ${
                          cell.isToday
                            ? 'text-sky-700'
                            : cell.holiday
                              ? 'text-amber-950'
                              : cell.isWeekend
                                ? 'text-slate-500'
                                : 'text-slate-900'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {cell.attendanceCount > 0 && (
                        <span
                          title={`${cell.attendanceCount} absensi siswa tersimpan`}
                          className="text-[10px] font-mono font-semibold text-sky-700 bg-white/90 border border-sky-200 px-1 rounded tabular-nums"
                        >
                          {cell.attendanceCount}
                        </span>
                      )}
                    </div>

                    <div className="space-y-0.5 w-full">
                      {cell.holiday ? (
                        <>
                          <p
                            className={`text-[10px] font-bold leading-tight truncate ${
                              holidayStyle?.text || 'text-amber-900'
                            }`}
                            title={`${cell.holiday.type}: ${cell.holiday.name}`}
                          >
                            {cell.holiday.name}
                          </p>
                          <p className="text-[9px] font-medium text-slate-600 truncate hidden sm:block">
                            {cell.holiday.type}
                          </p>
                        </>
                      ) : cell.isWeekend ? (
                        <p className="text-[10px] font-medium text-slate-500 truncate">
                          Non-KBM
                        </p>
                      ) : (
                        <p className="text-[10px] font-semibold text-emerald-800 truncate">
                          Efektif
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-slate-500 pt-1">
              Angka kecil biru di sudut kanan atas tanggal menunjukkan jumlah siswa yang sudah memiliki catatan absensi pada tanggal tersebut.
            </p>
          </div>

          {/* Right Side Panel: Selected Date Info + Add Holiday Form + Holiday List */}
          <div className="xl:col-span-4 space-y-4">
            {/* Selected Date Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Detail Tanggal Terpilih
              </p>
              <p className="font-display text-base font-bold text-slate-900">
                {formatTanggalIndonesia(selectedDate)}
              </p>
              <div className="text-xs space-y-1">
                {selectedDateHoliday ? (
                  <p className="text-amber-900 font-semibold">
                    Status: {selectedDateHoliday.type} — {selectedDateHoliday.name}
                  </p>
                ) : selectedDateIsWeekend ? (
                  <p className="text-slate-600 font-semibold">
                    Status: Hari Tanpa Kegiatan Belajar (Jadwal Sekolah)
                  </p>
                ) : (
                  <p className="text-emerald-700 font-semibold">
                    Status: Hari Sekolah Efektif
                  </p>
                )}
                <p className="text-slate-500 tabular-nums">
                  Catatan absensi tersimpan:{' '}
                  <strong className="text-slate-800">{selectedDateAttendanceCount} siswa</strong>
                </p>
              </div>
            </div>

            {/* Admin Holiday Form */}
            {isAdmin && (
              <form
                onSubmit={handleHolidaySubmit}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    {holidayByDate.has(holidayDate) ? 'Edit Hari Libur' : 'Tambah Hari Libur'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Klik tanggal pada kalender atau pilih tanggal di bawah ini.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Libur *
                  </label>
                  <input
                    type="date"
                    required
                    value={holidayDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHolidayDate(val);
                      const existing = holidayByDate.get(val);
                      if (existing) {
                        setHolidayName(existing.name);
                        setHolidayType(existing.type);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama / Keterangan Libur *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.HOLIDAY_NAME_MAX}
                    value={holidayName}
                    onChange={(e) => setHolidayName(e.target.value)}
                    placeholder="Contoh: Libur Semester Ganjil / HUT RI"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori Libur *
                  </label>
                  <select
                    value={holidayType}
                    onChange={(e) => setHolidayType(e.target.value as HolidayType)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {HOLIDAY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={holidayBusy}
                  className={`w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shadow-xs ${
                    holidayByDate.has(holidayDate)
                      ? 'bg-blue-600 hover:bg-blue-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {holidayBusy
                      ? 'Menyimpan...'
                      : holidayByDate.has(holidayDate)
                        ? 'Perbarui Hari Libur'
                        : 'Simpan Hari Libur'}
                  </span>
                </button>
              </form>
            )}

            {/* Registered Holidays List */}
            <div className="bg-white border border-orange-200/80 rounded-2xl overflow-hidden shadow-xs">
              <div className="p-4 bg-gradient-to-r from-orange-600 to-amber-600 text-white flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-bold text-white">
                    Daftar Hari Libur ({displayedHolidays.length})
                  </h2>
                </div>
                <div className="flex p-0.5 bg-white/15 rounded-lg text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setHolidayListScope('month')}
                    className={`px-2 py-1 rounded-md cursor-pointer whitespace-nowrap ${
                      holidayListScope === 'month'
                        ? 'bg-white text-orange-900 shadow-sm'
                        : 'text-orange-50 hover:text-white'
                    }`}
                  >
                    Bulan Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => setHolidayListScope('all')}
                    className={`px-2 py-1 rounded-md cursor-pointer whitespace-nowrap ${
                      holidayListScope === 'all'
                        ? 'bg-white text-orange-900 shadow-sm'
                        : 'text-orange-50 hover:text-white'
                    }`}
                  >
                    Semua
                  </button>
                </div>
              </div>

              {displayedHolidays.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {holidayListScope === 'month'
                    ? `Belum ada hari libur terdaftar pada ${getMonthNameIndonesia(
                        selectedMonth
                      )} ${selectedYear}.`
                    : 'Belum ada hari libur terdaftar untuk sekolah ini.'}
                </div>
              ) : (
                <div className="divide-y divide-orange-100 max-h-80 overflow-y-auto">
                  {displayedHolidays.map((h) => {
                    const style = getHolidayStyle(h.type);
                    return (
                      <div key={h.id} className="p-3.5 flex items-start justify-between gap-2.5 odd:bg-white even:bg-orange-50/40 hover:bg-orange-100/50 transition-colors">
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {h.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatTanggalIndonesia(h.date)}
                          </p>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold ${style.badge}`}
                          >
                            {h.type}
                          </span>
                        </div>
                        {isAdmin && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setHolidayDate(h.date);
                                setHolidayName(h.name);
                                setHolidayType(h.type);
                                setSelectedDate(h.date);
                              }}
                              aria-label={`Edit libur ${h.name}`}
                              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={holidayBusy}
                              onClick={() => handleDeleteHolidayClick(h)}
                              aria-label={`Hapus libur ${h.name}`}
                              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: PENGATURAN HARI SEKOLAH (SENIN - MINGGU) */}
      {subTab === 'weekdays' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 max-w-3xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Pengaturan Hari Sekolah (Senin – Minggu)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur setiap hari secara mandiri sebagai Hari Sekolah atau Tanpa Kegiatan Belajar. Pengaturan ini berlaku khusus untuk {school.name}.
              </p>
            </div>
            {isAdmin && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setDraftWeekendDays([0, 6])}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  Senin–Jumat
                </button>
                <button
                  type="button"
                  onClick={() => setDraftWeekendDays([0])}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  Senin–Sabtu
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {WEEKDAY_CONFIG.map((item) => {
              const isOff = draftWeekendDays.includes(item.dow);
              return (
                <button
                  key={item.dow}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => toggleDraftWeekday(item.dow)}
                  className={`p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                    isOff
                      ? 'bg-slate-50 border-slate-200 text-slate-700'
                      : 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                  } ${isAdmin ? 'cursor-pointer hover:border-sky-400' : 'cursor-default'}`}
                >
                  <div className="flex items-center gap-2.5">
                    {isOff ? (
                      <CalendarOff className="w-4.5 h-4.5 text-slate-400 shrink-0" />
                    ) : (
                      <CalendarCheck2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                    )}
                    <div>
                      <p className="text-sm font-bold">{item.label}</p>
                      <p className="text-[11px] text-slate-500">
                        {isOff ? 'Libur / Tanpa Kegiatan Belajar' : 'Hari Sekolah Aktif'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                      isOff
                        ? 'bg-slate-200/80 text-slate-700'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {isOff ? 'Libur' : 'Sekolah'}
                  </span>
                </button>
              );
            })}
          </div>

          {isAdmin && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                Hari tanpa kegiatan belajar tidak pernah dihitung sebagai Alpa dalam rekap absensi siswa.
              </p>
              <button
                type="button"
                disabled={weekdaysBusy || !weekdaysDirty}
                onClick={handleSaveWeekendDaysClick}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4" />
                <span>{weekdaysBusy ? 'Menyimpan...' : 'Simpan Hari Sekolah'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: PENGATURAN TAHUN AJARAN */}
      {subTab === 'years' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {isAdmin && (
            <form
              onSubmit={handleAddAcademicYear}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 h-fit"
            >
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Buat Tahun Ajaran Baru
                </h2>
                <p className="text-xs text-slate-500">
                  Buat periode tahun ajaran sesuai kebutuhan sekolah (misal: 2026/2027 atau 2027/2028 Semester 1).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Tahun Ajaran *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.ACADEMIC_YEAR_MAX}
                  value={ayName}
                  onChange={(e) => setAyName(e.target.value)}
                  placeholder="Contoh: 2026/2027"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Mulai (Opsional)
                  </label>
                  <input
                    type="date"
                    value={ayStartDate}
                    onChange={(e) => setAyStartDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Selesai (Opsional)
                  </label>
                  <input
                    type="date"
                    value={ayEndDate}
                    onChange={(e) => setAyEndDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aySetActive}
                  onChange={(e) => setAySetActive(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-sky-600"
                />
                <span>Langsung jadikan tahun ajaran aktif sekolah</span>
              </label>

              <button
                type="submit"
                disabled={ayBusy}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{ayBusy ? 'Menyimpan...' : 'Simpan Tahun Ajaran'}</span>
              </button>
            </form>
          )}

          <div
            className={`${
              isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'
            } bg-white border border-orange-200/80 rounded-2xl overflow-hidden shadow-xs`}
          >
            <div className="p-4 bg-orange-600 text-white flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Daftar Tahun Ajaran Sekolah
                </h2>
                <p className="text-xs text-orange-100 mt-0.5">
                  Tahun ajaran aktif saat ini:{' '}
                  <strong className="text-white">{school.academicYear}</strong>
                </p>
              </div>
              <span className="text-xs font-mono text-white bg-white/15 border border-white/25 px-2.5 py-1 rounded-lg tabular-nums">
                {sortedAcademicYears.length} periode
              </span>
            </div>

            {sortedAcademicYears.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada data tahun ajaran tersimpan.
              </div>
            ) : (
              <div className="divide-y divide-orange-100">
                {sortedAcademicYears.map((ay) => (
                  <div key={ay.id} className="p-4 flex items-center justify-between gap-3 odd:bg-white even:bg-orange-50/40 hover:bg-orange-100/50 transition-colors">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">{ay.name}</p>
                        {ay.isActive && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                            Aktif
                          </span>
                        )}
                      </div>
                      {(ay.startDate || ay.endDate) && (
                        <p className="text-xs text-slate-500 mt-0.5 font-mono">
                          {ay.startDate ? formatTanggalIndonesia(ay.startDate) : '—'} s.d.{' '}
                          {ay.endDate ? formatTanggalIndonesia(ay.endDate) : '—'}
                        </p>
                      )}
                    </div>
                    {isAdmin && !ay.isActive && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={ayBusy}
                          onClick={() => handleActivateAcademicYear(ay)}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Aktifkan</span>
                        </button>
                        <button
                          type="button"
                          disabled={ayBusy}
                          onClick={() => handleDeleteAcademicYearClick(ay)}
                          aria-label={`Hapus tahun ajaran ${ay.name}`}
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal for Calendar Changes Overlapping Existing Attendance History */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {confirmModal.title}
                </h3>
              </div>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">{confirmModal.description}</p>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmModal(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmModal.onConfirm();
                    setConfirmModal(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {confirmBusy ? 'Menyimpan...' : 'Ya, Tetap Simpan Kalender'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
