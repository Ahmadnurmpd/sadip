import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  FileCheck2,
  FolderKanban,
  GraduationCap,
  HeartPulse,
  Users,
} from 'lucide-react';
import {
  getClassPalette,
  type AttendanceRecord,
  type Classroom,
  type Holiday,
  type School,
  type Student,
  type UserProfile,
} from '../types';
import {
  BULAN_INDONESIA,
  calculateDailyStats,
  calculateMonthlyReport,
  formatTanggalIndonesia,
  getCurrentYearMonth,
  getDateNonSchoolReason,
  getMonthNameIndonesia,
  getTodayLocalDateStr,
} from '../utils/attendanceLogic';
import { SadipLogo } from './SadipLogo';

interface DashboardViewProps {
  school: School;
  currentUser: UserProfile;
  classrooms: Classroom[];
  accessibleClassNames: string[];
  teachersCount?: number;
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  holidays: Holiday[];
  onGoToAttendance: (className: string) => void;
  onGoToMonitoring?: () => void;
  onGoToReports: () => void;
  onGoToClasses: () => void;
  onGoToStudents: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  school,
  currentUser,
  classrooms,
  accessibleClassNames,
  teachersCount = 0,
  students,
  attendanceRecords,
  holidays,
  onGoToAttendance,
  onGoToMonitoring,
  onGoToReports,
  onGoToClasses,
  onGoToStudents,
}) => {
  const isAdmin = currentUser.role === 'super_admin' || currentUser.role === 'school_admin';
  const isPrincipal = currentUser.role === 'principal';
  const todayStr = getTodayLocalDateStr();
  const { year: currentYear, month: currentMonth } = getCurrentYearMonth();

  const [chartYear, setChartYear] = useState(currentYear);
  const [chartMonth, setChartMonth] = useState(currentMonth);
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  const nonSchoolReasonToday = useMemo(
    () => getDateNonSchoolReason(todayStr, school.weekendDays, holidays),
    [todayStr, school.weekendDays, holidays]
  );

  const dailyStats = useMemo(
    () => calculateDailyStats(students, attendanceRecords, todayStr, accessibleClassNames),
    [students, attendanceRecords, todayStr, accessibleClassNames]
  );

  const classCards = useMemo(() => {
    const classMetaByName = new Map(classrooms.map((c) => [c.name, c]));
    return accessibleClassNames.map((clsName, index) => {
      const stats = calculateDailyStats(students, attendanceRecords, todayStr, [clsName]);
      const meta = classMetaByName.get(clsName);
      return {
        className: clsName,
        teacherName: meta?.teacherName || '',
        colorKey: meta?.colorKey,
        index,
        ...stats,
      };
    });
  }, [accessibleClassNames, classrooms, students, attendanceRecords, todayStr]);

  const monthlyReport = useMemo(
    () =>
      calculateMonthlyReport(
        students,
        attendanceRecords,
        holidays,
        school.weekendDays,
        chartYear,
        chartMonth,
        'ALL',
        classrooms,
        accessibleClassNames
      ),
    [
      students,
      attendanceRecords,
      holidays,
      school.weekendDays,
      chartYear,
      chartMonth,
      classrooms,
      accessibleClassNames,
    ]
  );

  const maxDailyRecorded = useMemo(() => {
    return Math.max(
      1,
      ...monthlyReport.dailyTrend.map((d) => d.totalRecorded),
      monthlyReport.totals.totalStudents
    );
  }, [monthlyReport]);

  const activeHoveredPoint = useMemo(() => {
    if (hoveredDay === null) return null;
    return monthlyReport.dailyTrend.find((d) => d.dayNumber === hoveredDay) || null;
  }, [hoveredDay, monthlyReport.dailyTrend]);

  const totalMonthlyRecords =
    monthlyReport.totals.hadir +
    monthlyReport.totals.sakit +
    monthlyReport.totals.izin +
    monthlyReport.totals.alpa;

  const statusShares = useMemo(() => {
    if (totalMonthlyRecords === 0) {
      return { hadir: 0, sakit: 0, izin: 0, alpa: 0 };
    }
    return {
      hadir: Math.round((monthlyReport.totals.hadir / totalMonthlyRecords) * 1000) / 10,
      sakit: Math.round((monthlyReport.totals.sakit / totalMonthlyRecords) * 1000) / 10,
      izin: Math.round((monthlyReport.totals.izin / totalMonthlyRecords) * 1000) / 10,
      alpa: Math.round((monthlyReport.totals.alpa / totalMonthlyRecords) * 1000) / 10,
    };
  }, [monthlyReport.totals, totalMonthlyRecords]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-sky-50/90 via-white to-emerald-50/90 border border-sky-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <SadipLogo className="w-12 h-12 sm:w-14 sm:h-14" />
          {school.logoDataUrl && (
            <img
              src={school.logoDataUrl}
              alt={`Logo ${school.name}`}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-2xl object-contain border border-sky-200 bg-white p-1 shrink-0 hidden md:block"
            />
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-emerald-700 truncate">
              SADIP · Sistem Absensi Digital Praktis · Absensi Mudah, Cepat, dan Praktis.
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-0.5 truncate">
              Dasbor Absensi {school.name}
            </h1>
            <p className="text-xs font-medium text-slate-600 truncate mt-0.5">
              {isPrincipal
                ? 'Dashboard Kepala Sekolah'
                : isAdmin
                  ? 'Dashboard Admin Sekolah'
                  : 'Dashboard Guru'}{' '}
              · {formatTanggalIndonesia(todayStr)} · Tahun Ajaran {school.academicYear}
              {school.principalName ? ` · Kepala Sekolah: ${school.principalName}` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onGoToMonitoring && (isPrincipal || currentUser.role === 'school_admin') && (
            <button
              type="button"
              onClick={onGoToMonitoring}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Activity className="w-4 h-4" />
              <span>Monitoring Real-Time</span>
            </button>
          )}
          {!isPrincipal && (
            <button
              type="button"
              onClick={() => onGoToAttendance(accessibleClassNames[0] || '')}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <CalendarCheck2 className="w-4 h-4" />
              <span>Isi Absensi Hari Ini</span>
            </button>
          )}
        </div>
      </div>

      {/* Non-school day notice */}
      {nonSchoolReasonToday && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="text-sm text-amber-900">
            <span className="font-semibold">Hari Non-Efektif:</span> {nonSchoolReasonToday}. Hari ini tidak dihitung dalam pembagi hari sekolah efektif bulanan.
          </div>
        </div>
      )}

      {/* Empty School Onboarding Banner */}
      {students.length === 0 && !isPrincipal && (isAdmin || accessibleClassNames.length > 0) && (
        <div className="bg-gradient-to-r from-sky-50 to-emerald-50 border border-sky-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900">
              Mulai Kelola Kelas &amp; Data Siswa Resmi Sekolah
            </h2>
            <p className="text-sm text-slate-600">
              Buat kelas sesuai kebutuhan sekolah Anda, tetapkan guru kelas, lalu tambahkan daftar siswa aktif untuk mulai mencatat kehadiran harian.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToClasses}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <FolderKanban className="w-4 h-4" />
              <span>Atur Kelas</span>
            </button>
            <button
              type="button"
              onClick={onGoToStudents}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span>Tambah Siswa</span>
            </button>
          </div>
        </div>
      )}

      {/* School Overview & Daily Attendance KPI Cards */}
      <section aria-label="Ringkasan data dan absensi hari ini" className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-gradient-to-br from-blue-50/90 via-white to-sky-50 border border-blue-200/80 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-blue-800">Jumlah Siswa</p>
              <p className="font-display text-3xl font-bold text-blue-700 tabular-nums mt-1">
                {dailyStats.totalStudents}
              </p>
              <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                {dailyStats.belumDiabsen === 0 && dailyStats.totalStudents > 0
                  ? 'Semua siswa sudah diabsen'
                  : `${dailyStats.belumDiabsen} belum diabsen hari ini`}
              </p>
            </div>
            <span className="w-11 h-11 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </span>
          </div>

          <div className="bg-gradient-to-br from-emerald-50/90 via-white to-teal-50 border border-emerald-200/80 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-emerald-800">Jumlah Guru Aktif</p>
              <p className="font-display text-3xl font-bold text-emerald-700 tabular-nums mt-1">
                {teachersCount}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">Pendidik &amp; wali kelas terdaftar</p>
            </div>
            <span className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </span>
          </div>

          <div className="bg-gradient-to-br from-violet-50/90 via-white to-purple-50 border border-violet-200/80 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-violet-800">Jumlah Kelas</p>
              <p className="font-display text-3xl font-bold text-violet-700 tabular-nums mt-1">
                {accessibleClassNames.length}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">Rombongan belajar aktif</p>
            </div>
            <span className="w-11 h-11 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
              <FolderKanban className="w-5 h-5" />
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-gradient-to-br from-emerald-50/85 to-white border border-emerald-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-800">Hadir Hari Ini</span>
              <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </span>
            </div>
            <p className="font-display text-3xl font-bold text-emerald-700 tabular-nums">
              {dailyStats.hadir}
            </p>
            <p className="text-xs text-slate-600 tabular-nums">
              {dailyStats.attendancePercentage.toFixed(1)}% dari total siswa
            </p>
          </div>

          <div className="bg-gradient-to-br from-amber-50/90 to-white border border-amber-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-800">Izin</span>
              <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                <FileCheck2 className="w-4 h-4" />
              </span>
            </div>
            <p className="font-display text-3xl font-bold text-amber-700 tabular-nums">
              {dailyStats.izin}
            </p>
            <p className="text-xs text-slate-600">Izin orang tua/wali</p>
          </div>

          <div className="bg-gradient-to-br from-sky-50/90 to-white border border-sky-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-800">Sakit</span>
              <span className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
                <HeartPulse className="w-4 h-4" />
              </span>
            </div>
            <p className="font-display text-3xl font-bold text-sky-700 tabular-nums">
              {dailyStats.sakit}
            </p>
            <p className="text-xs text-slate-600">Keterangan sakit hari ini</p>
          </div>

          <div className="bg-gradient-to-br from-rose-50/90 to-white border border-rose-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-rose-800">Alpa</span>
              <span className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                <AlertCircle className="w-4 h-4" />
              </span>
            </div>
            <p className="font-display text-3xl font-bold text-rose-700 tabular-nums">
              {dailyStats.alpa}
            </p>
            <p className="text-xs text-slate-600">Tanpa keterangan</p>
          </div>
        </div>
      </section>

      {/* Class Breakdown Cards */}
      <section aria-label="Status per kelas hari ini" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">
            Status Kehadiran Per Kelas Hari Ini
          </h2>
          <span className="text-xs font-medium text-violet-700">{accessibleClassNames.length} kelas aktif</span>
        </div>

        {classCards.length === 0 ? (
          <div className="bg-white border border-violet-200/80 rounded-2xl p-6 text-sm text-slate-500">
            Belum ada kelas yang terdaftar untuk ditampilkan.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {classCards.map((card) => {
              const palette = getClassPalette(card.colorKey, card.index);
              return (
                <div
                  key={card.className}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs"
                >
                  <div className={`h-1.5 w-full ${palette.bar}`} />
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-bold text-slate-900 truncate">
                          {card.className}
                        </h3>
                        <p className="text-xs text-slate-500 truncate tabular-nums">
                          {card.totalStudents} siswa{card.teacherName ? ` · ${card.teacherName}` : ''}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums shrink-0 ${palette.bg} ${palette.text}`}
                      >
                        {card.attendancePercentage.toFixed(0)}%
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 text-center text-xs tabular-nums">
                      <div className="bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-lg py-1.5">
                        <div className="font-bold">{card.hadir}</div>
                        <div className="text-[10px]">Hadir</div>
                      </div>
                      <div className="bg-amber-50 border border-amber-100 text-amber-800 rounded-lg py-1.5">
                        <div className="font-bold">{card.izin}</div>
                        <div className="text-[10px]">Izin</div>
                      </div>
                      <div className="bg-sky-50 border border-sky-100 text-sky-800 rounded-lg py-1.5">
                        <div className="font-bold">{card.sakit}</div>
                        <div className="text-[10px]">Sakit</div>
                      </div>
                      <div className="bg-rose-50 border border-rose-100 text-rose-800 rounded-lg py-1.5">
                        <div className="font-bold">{card.alpa}</div>
                        <div className="text-[10px]">Alpa</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onGoToAttendance(card.className)}
                      className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50/60 text-xs font-semibold text-sky-800 hover:bg-sky-100 transition-colors cursor-pointer"
                    >
                      <span>{isPrincipal ? 'Lihat Absensi' : 'Kelola Absensi'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Monthly Charts Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-sky-200/80 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Grafik Kehadiran Bulanan ({getMonthNameIndonesia(chartMonth)} {chartYear})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {monthlyReport.effectiveInfo.effectiveCount} hari sekolah efektif ·{' '}
                {monthlyReport.effectiveInfo.holidayCount} hari libur dikecualikan
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Pilih bulan grafik"
                value={chartMonth}
                onChange={(e) => setChartMonth(Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl border border-sky-200 text-xs font-semibold text-slate-700 bg-sky-50/40 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {BULAN_INDONESIA.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Pilih tahun grafik"
                value={chartYear}
                onChange={(e) => setChartYear(Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl border border-sky-200 text-xs font-semibold text-slate-700 bg-sky-50/40 font-mono focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {[currentYear - 1, currentYear, currentYear + 1].map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <span className="w-3 h-3 rounded-sm bg-emerald-500" /> Hadir
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <span className="w-3 h-3 rounded-sm bg-amber-400" /> Izin
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <span className="w-3 h-3 rounded-sm bg-sky-500" /> Sakit
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <span className="w-3 h-3 rounded-sm bg-rose-500" /> Alpa
              </span>
            </div>
            {activeHoveredPoint ? (
              <span className="text-xs font-medium text-slate-700 tabular-nums">
                Tgl {activeHoveredPoint.dayNumber}: {activeHoveredPoint.hadir} Hadir ·{' '}
                {activeHoveredPoint.izin} Izin · {activeHoveredPoint.sakit} Sakit ·{' '}
                {activeHoveredPoint.alpa} Alpa
              </span>
            ) : (
              <span className="text-xs text-slate-400">Arahkan kursor atau ketuk batang tanggal</span>
            )}
          </div>

          {monthlyReport.dailyTrend.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
              Tidak ada hari sekolah efektif pada bulan ini.
            </div>
          ) : (
            <div className="pt-2 overflow-x-auto">
              <div className="min-w-[460px] h-52 flex items-end gap-1.5 border-b border-slate-200 pb-2 px-1">
                {monthlyReport.dailyTrend.map((point) => {
                  const hHadir = (point.hadir / maxDailyRecorded) * 100;
                  const hIzin = (point.izin / maxDailyRecorded) * 100;
                  const hSakit = (point.sakit / maxDailyRecorded) * 100;
                  const hAlpa = (point.alpa / maxDailyRecorded) * 100;
                  const isHovered = hoveredDay === point.dayNumber;

                  return (
                    <button
                      key={point.date}
                      type="button"
                      onMouseEnter={() => setHoveredDay(point.dayNumber)}
                      onMouseLeave={() => setHoveredDay(null)}
                      onClick={() => setHoveredDay(point.dayNumber)}
                      title={`Tanggal ${point.dayNumber}: ${point.hadir} Hadir, ${point.izin} Izin, ${point.sakit} Sakit, ${point.alpa} Alpa`}
                      className="flex-1 min-w-[14px] h-full flex flex-col justify-end items-center gap-1 group cursor-pointer focus:outline-none"
                    >
                      <div
                        className={`w-full max-w-[26px] h-40 bg-slate-100 rounded-t-md overflow-hidden flex flex-col-reverse transition-transform ${
                          isHovered ? 'ring-2 ring-sky-500 scale-x-105' : ''
                        }`}
                      >
                        {point.hadir > 0 && (
                          <div style={{ height: `${hHadir}%` }} className="w-full bg-emerald-500" />
                        )}
                        {point.izin > 0 && (
                          <div style={{ height: `${hIzin}%` }} className="w-full bg-amber-400" />
                        )}
                        {point.sakit > 0 && (
                          <div style={{ height: `${hSakit}%` }} className="w-full bg-sky-500" />
                        )}
                        {point.alpa > 0 && (
                          <div style={{ height: `${hAlpa}%` }} className="w-full bg-rose-500" />
                        )}
                      </div>
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 group-hover:text-slate-900">
                        {point.dayNumber}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-emerald-200/80 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                Proporsi Bulan Ini
              </h2>
              <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                {monthlyReport.totals.averagePercentage.toFixed(1)}%
              </span>
            </div>

            <div className="space-y-2">
              <div className="h-4 w-full rounded-lg bg-slate-100 overflow-hidden flex">
                {totalMonthlyRecords > 0 ? (
                  <>
                    <div style={{ width: `${statusShares.hadir}%` }} className="bg-emerald-500" />
                    <div style={{ width: `${statusShares.izin}%` }} className="bg-amber-400" />
                    <div style={{ width: `${statusShares.sakit}%` }} className="bg-sky-500" />
                    <div style={{ width: `${statusShares.alpa}%` }} className="bg-rose-500" />
                  </>
                ) : (
                  <div className="w-full bg-slate-200" />
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                <div className="flex items-center justify-between bg-emerald-50/70 border border-emerald-100 rounded-lg px-2.5 py-1.5">
                  <span className="text-emerald-900 font-medium">Hadir</span>
                  <span className="font-semibold text-emerald-700">
                    {monthlyReport.totals.hadir} ({statusShares.hadir}%)
                  </span>
                </div>
                <div className="flex items-center justify-between bg-amber-50/70 border border-amber-100 rounded-lg px-2.5 py-1.5">
                  <span className="text-amber-900 font-medium">Izin</span>
                  <span className="font-semibold text-amber-800">
                    {monthlyReport.totals.izin} ({statusShares.izin}%)
                  </span>
                </div>
                <div className="flex items-center justify-between bg-sky-50/70 border border-sky-100 rounded-lg px-2.5 py-1.5">
                  <span className="text-sky-900 font-medium">Sakit</span>
                  <span className="font-semibold text-sky-700">
                    {monthlyReport.totals.sakit} ({statusShares.sakit}%)
                  </span>
                </div>
                <div className="flex items-center justify-between bg-rose-50/70 border border-rose-100 rounded-lg px-2.5 py-1.5">
                  <span className="text-rose-900 font-medium">Alpa</span>
                  <span className="font-semibold text-rose-700">
                    {monthlyReport.totals.alpa} ({statusShares.alpa}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-700">
                Persentase Kehadiran Efektif per Kelas
              </p>
              {monthlyReport.classSummaries.map((cls, idx) => {
                const meta = classrooms.find((c) => c.name === cls.className);
                const palette = getClassPalette(meta?.colorKey, idx);
                return (
                  <div key={cls.className} className="space-y-1">
                    <div className="flex items-center justify-between text-xs tabular-nums">
                      <span className="font-medium text-slate-800 truncate">{cls.className}</span>
                      <span className="font-mono font-semibold text-slate-700 shrink-0">
                        {cls.attendancePercentage.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ width: `${cls.attendancePercentage}%` }}
                        className={`h-full rounded-full ${palette.bar}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onGoToReports}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>Buka Laporan &amp; Ekspor PDF/Excel</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
};
