import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarDays,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Printer,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  getClassPalette,
  type AttendanceRecord,
  type Classroom,
  type Holiday,
  type School,
  type Student,
  type StudentMonthlySummary,
  type TeacherRecord,
  type UserProfile,
} from '../types';
import {
  BULAN_INDONESIA,
  calculateMonthlyReport,
  calculateYearlyReport,
  formatTanggalPendek,
  getCurrentYearMonth,
  getMonthNameIndonesia,
  type MonthlyReportResult,
  type YearlyReportResult,
} from '../utils/attendanceLogic';

interface MonthlyReportViewProps {
  school: School;
  currentUser: UserProfile;
  classrooms: Classroom[];
  accessibleClassNames: string[];
  teachers: TeacherRecord[];
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  holidays: Holiday[];
  onGoToCalendar?: () => void;
  onGoToSettings?: () => void;
}

type RecapTab = 'school' | 'class' | 'student';

const DAY_SHORT_LABELS: Record<number, string> = {
  0: 'Min',
  1: 'Sen',
  2: 'Sel',
  3: 'Rab',
  4: 'Kam',
  5: 'Jum',
  6: 'Sab',
};

function filterMonthlyResultByStudent(
  report: MonthlyReportResult,
  query: string,
  classrooms: Classroom[]
): MonthlyReportResult {
  const q = query.trim().toLowerCase();
  if (!q) return report;

  const matchedStudents = report.studentSummaries.filter(
    (s) =>
      s.studentName.toLowerCase().includes(q) ||
      s.studentNumber.toLowerCase().includes(q) ||
      s.className.toLowerCase().includes(q)
  );

  const classTeacherLookup = new Map(classrooms.map((c) => [c.name, c.teacherName || '-']));
  const classNamesInResult = Array.from(new Set(matchedStudents.map((s) => s.className)));

  const classSummaries = classNamesInResult.map((clsName) => {
    const rows = matchedStudents.filter((s) => s.className === clsName);
    const hadir = rows.reduce((acc, r) => acc + r.hadir, 0);
    const sakit = rows.reduce((acc, r) => acc + r.sakit, 0);
    const izin = rows.reduce((acc, r) => acc + r.izin, 0);
    const alpa = rows.reduce((acc, r) => acc + r.alpa, 0);
    const totalEffectiveStudentDays = rows.reduce((acc, r) => acc + r.effectiveDays, 0);
    const attendancePercentage =
      totalEffectiveStudentDays > 0
        ? Math.min(100, Math.round((hadir / totalEffectiveStudentDays) * 1000) / 10)
        : 0;
    const orig = report.classSummaries.find((c) => c.className === clsName);
    return {
      classId: orig?.classId || '',
      className: clsName,
      teacherName: orig?.teacherName || classTeacherLookup.get(clsName) || '-',
      totalStudents: rows.length,
      hadir,
      sakit,
      izin,
      alpa,
      effectiveDays: report.effectiveInfo.effectiveCount,
      totalEffectiveStudentDays,
      attendancePercentage,
    };
  });

  const totalHadir = matchedStudents.reduce((acc, r) => acc + r.hadir, 0);
  const totalSakit = matchedStudents.reduce((acc, r) => acc + r.sakit, 0);
  const totalIzin = matchedStudents.reduce((acc, r) => acc + r.izin, 0);
  const totalAlpa = matchedStudents.reduce((acc, r) => acc + r.alpa, 0);
  const totalEff = matchedStudents.reduce((acc, r) => acc + r.effectiveDays, 0);

  return {
    ...report,
    studentSummaries: matchedStudents,
    classSummaries,
    totals: {
      totalStudents: matchedStudents.length,
      hadir: totalHadir,
      sakit: totalSakit,
      izin: totalIzin,
      alpa: totalAlpa,
      effectiveDays: report.effectiveInfo.effectiveCount,
      averagePercentage:
        totalEff > 0 ? Math.min(100, Math.round((totalHadir / totalEff) * 1000) / 10) : 0,
    },
  };
}

function filterYearlyResultByStudent(
  report: YearlyReportResult,
  query: string,
  classrooms: Classroom[]
): YearlyReportResult {
  const q = query.trim().toLowerCase();
  if (!q) return report;

  const matchedStudents = report.studentSummaries.filter(
    (s) =>
      s.studentName.toLowerCase().includes(q) ||
      s.studentNumber.toLowerCase().includes(q) ||
      s.className.toLowerCase().includes(q)
  );

  const classTeacherLookup = new Map(classrooms.map((c) => [c.name, c.teacherName || '-']));
  const classNamesInResult = Array.from(new Set(matchedStudents.map((s) => s.className)));

  const classSummaries = classNamesInResult.map((clsName) => {
    const rows = matchedStudents.filter((s) => s.className === clsName);
    const hadir = rows.reduce((acc, r) => acc + r.hadir, 0);
    const sakit = rows.reduce((acc, r) => acc + r.sakit, 0);
    const izin = rows.reduce((acc, r) => acc + r.izin, 0);
    const alpa = rows.reduce((acc, r) => acc + r.alpa, 0);
    const totalEffectiveStudentDays = rows.reduce((acc, r) => acc + r.effectiveDays, 0);
    const attendancePercentage =
      totalEffectiveStudentDays > 0
        ? Math.min(100, Math.round((hadir / totalEffectiveStudentDays) * 1000) / 10)
        : 0;
    const orig = report.classSummaries.find((c) => c.className === clsName);
    return {
      classId: orig?.classId || '',
      className: clsName,
      teacherName: orig?.teacherName || classTeacherLookup.get(clsName) || '-',
      totalStudents: rows.length,
      hadir,
      sakit,
      izin,
      alpa,
      effectiveDays: report.totalEffectiveDays,
      totalEffectiveStudentDays,
      attendancePercentage,
    };
  });

  const totalHadir = matchedStudents.reduce((acc, r) => acc + r.hadir, 0);
  const totalSakit = matchedStudents.reduce((acc, r) => acc + r.sakit, 0);
  const totalIzin = matchedStudents.reduce((acc, r) => acc + r.izin, 0);
  const totalAlpa = matchedStudents.reduce((acc, r) => acc + r.alpa, 0);
  const totalEff = matchedStudents.reduce((acc, r) => acc + r.effectiveDays, 0);

  return {
    ...report,
    studentSummaries: matchedStudents,
    classSummaries,
    totals: {
      totalStudents: matchedStudents.length,
      hadir: totalHadir,
      sakit: totalSakit,
      izin: totalIzin,
      alpa: totalAlpa,
      effectiveDays: report.totalEffectiveDays,
      averagePercentage:
        totalEff > 0 ? Math.min(100, Math.round((totalHadir / totalEff) * 1000) / 10) : 0,
    },
  };
}

export const MonthlyReportView: React.FC<MonthlyReportViewProps> = ({
  school,
  currentUser,
  classrooms,
  accessibleClassNames,
  teachers,
  students,
  attendanceRecords,
  holidays,
  onGoToCalendar,
  onGoToSettings,
}) => {
  const { year: currentYear, month: currentMonth } = getCurrentYearMonth();
  const isManager =
    currentUser.role === 'super_admin' ||
    currentUser.role === 'school_admin' ||
    currentUser.role === 'principal';

  const [reportMode, setReportMode] = useState<'monthly' | 'yearly'>('monthly');
  const [activeTab, setActiveTab] = useState<RecapTab>(isManager ? 'school' : 'class');
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedClass, setSelectedClass] = useState<string>(
    accessibleClassNames.length === 1 ? accessibleClassNames[0] : 'ALL'
  );
  const [studentQuery, setStudentQuery] = useState('');
  const [pickerModal, setPickerModal] = useState<'student' | 'class' | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');

  useEffect(() => {
    if (!isManager && activeTab === 'school') {
      setActiveTab('class');
    }
  }, [isManager, activeTab]);

  useEffect(() => {
    if (accessibleClassNames.length === 1) {
      setSelectedClass(accessibleClassNames[0]);
    } else if (selectedClass !== 'ALL' && !accessibleClassNames.includes(selectedClass)) {
      setSelectedClass('ALL');
    }
  }, [accessibleClassNames, selectedClass]);

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([
      currentYear - 2,
      currentYear - 1,
      currentYear,
      currentYear + 1,
    ]);
    for (const rec of attendanceRecords) {
      if (/^\d{4}-/.test(rec.date)) {
        const y = Number(rec.date.slice(0, 4));
        if (!Number.isNaN(y)) yearSet.add(y);
      }
    }
    return Array.from(yearSet).sort((a, b) => a - b);
  }, [attendanceRecords, currentYear]);

  // Scoped base reports (for selected class & accessible classes)
  const rawMonthlyReport = useMemo(
    () =>
      calculateMonthlyReport(
        students,
        attendanceRecords,
        holidays,
        school.weekendDays,
        selectedYear,
        selectedMonth,
        selectedClass,
        classrooms,
        accessibleClassNames
      ),
    [
      students,
      attendanceRecords,
      holidays,
      school.weekendDays,
      selectedYear,
      selectedMonth,
      selectedClass,
      classrooms,
      accessibleClassNames,
    ]
  );

  const rawYearlyReport = useMemo(
    () =>
      calculateYearlyReport(
        students,
        attendanceRecords,
        holidays,
        school.weekendDays,
        selectedYear,
        selectedClass,
        classrooms,
        accessibleClassNames
      ),
    [
      students,
      attendanceRecords,
      holidays,
      school.weekendDays,
      selectedYear,
      selectedClass,
      classrooms,
      accessibleClassNames,
    ]
  );

  // Full-school unfiltered reports (used for Rekap Sekolah & Cetak Seluruh Sekolah when isManager)
  const schoolWideMonthlyReport = useMemo(() => {
    if (!isManager) return rawMonthlyReport;
    return calculateMonthlyReport(
      students,
      attendanceRecords,
      holidays,
      school.weekendDays,
      selectedYear,
      selectedMonth,
      'ALL',
      classrooms,
      accessibleClassNames
    );
  }, [
    isManager,
    rawMonthlyReport,
    students,
    attendanceRecords,
    holidays,
    school.weekendDays,
    selectedYear,
    selectedMonth,
    classrooms,
    accessibleClassNames,
  ]);

  const schoolWideYearlyReport = useMemo(() => {
    if (!isManager) return rawYearlyReport;
    return calculateYearlyReport(
      students,
      attendanceRecords,
      holidays,
      school.weekendDays,
      selectedYear,
      'ALL',
      classrooms,
      accessibleClassNames
    );
  }, [
    isManager,
    rawYearlyReport,
    students,
    attendanceRecords,
    holidays,
    school.weekendDays,
    selectedYear,
    classrooms,
    accessibleClassNames,
  ]);

  // Apply Nama Siswa filter for active views & standard exports
  const filteredMonthlyReport = useMemo(
    () => filterMonthlyResultByStudent(rawMonthlyReport, studentQuery, classrooms),
    [rawMonthlyReport, studentQuery, classrooms]
  );

  const filteredYearlyReport = useMemo(
    () => filterYearlyResultByStudent(rawYearlyReport, studentQuery, classrooms),
    [rawYearlyReport, studentQuery, classrooms]
  );

  const activeData = reportMode === 'yearly' ? filteredYearlyReport : filteredMonthlyReport;
  const schoolWideData = reportMode === 'yearly' ? schoolWideYearlyReport : schoolWideMonthlyReport;

  const selectedClassTeacher = useMemo(() => {
    if (selectedClass === 'ALL') return '';
    return classrooms.find((c) => c.name === selectedClass)?.teacherName || '';
  }, [classrooms, selectedClass]);

  const activeSchoolDaysLabel = useMemo(() => {
    const activeDays = [1, 2, 3, 4, 5, 6, 0]
      .filter((d) => !school.weekendDays.includes(d))
      .map((d) => DAY_SHORT_LABELS[d]);
    return activeDays.length > 0 ? activeDays.join(', ') : 'Tidak ada';
  }, [school.weekendDays]);

  const teacherReportRows = useMemo(() => {
    if (!isManager) return [];
    return teachers
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'id'))
      .map((t) => {
        const ownedClassNames = new Set(t.assignedClassNames);
        for (const cls of classrooms) {
          if (
            cls.teacherId === t.id ||
            (t.email && cls.teacherEmail.toLowerCase() === t.email.toLowerCase()) ||
            (t.email && cls.teacherEmails.includes(t.email.toLowerCase()))
          ) {
            ownedClassNames.add(cls.name);
          }
        }
        const classList = Array.from(ownedClassNames);
        const classStats = schoolWideData.classSummaries.filter((c) =>
          classList.includes(c.className)
        );
        const totalStudents = classStats.reduce((acc, c) => acc + c.totalStudents, 0);
        const totalHadir = classStats.reduce((acc, c) => acc + c.hadir, 0);
        const totalEffDays = classStats.reduce(
          (acc, c) => acc + (c.totalEffectiveStudentDays ?? c.totalStudents * c.effectiveDays),
          0
        );
        const pct =
          totalEffDays > 0
            ? Math.min(100, Math.round((totalHadir / totalEffDays) * 1000) / 10)
            : 0;
        return {
          teacher: t,
          classList,
          totalStudents,
          totalHadir,
          attendancePercentage: pct,
        };
      });
  }, [isManager, teachers, classrooms, schoolWideData.classSummaries]);

  const classRosterGroups = useMemo(() => {
    const summaryMap = new Map<string, StudentMonthlySummary[]>();
    for (const s of activeData.studentSummaries) {
      const list = summaryMap.get(s.className) || [];
      list.push(s);
      summaryMap.set(s.className, list);
    }
    return activeData.classSummaries.map((clsSummary) => ({
      summary: clsSummary,
      students: summaryMap.get(clsSummary.className) || [],
    }));
  }, [activeData]);

  const [exporting, setExporting] = useState(false);

  // Export handlers (Section F)
  const handleExportActivePDF = async () => {
    setExporting(true);
    try {
      const { exportYearlyReportToPDF, exportMonthlyReportToPDF } = await import(
        '../utils/exportReports'
      );
      if (reportMode === 'yearly') {
        await exportYearlyReportToPDF({
          school,
          report: filteredYearlyReport,
          selectedClass,
          classTeacherName: selectedClassTeacher,
          exportedBy: currentUser.displayName,
          teachers: isManager && selectedClass === 'ALL' ? teachers : undefined,
        });
        return;
      }
      await exportMonthlyReportToPDF({
        school,
        report: filteredMonthlyReport,
        attendanceRecords,
        year: selectedYear,
        month: selectedMonth,
        selectedClass,
        classTeacherName: selectedClassTeacher,
        exportedBy: currentUser.displayName,
        teachers: isManager && selectedClass === 'ALL' ? teachers : undefined,
      });
    } finally {
      setExporting(false);
    }
  };

  const handleExportActiveExcel = async () => {
    setExporting(true);
    try {
      const { exportYearlyReportToExcel, exportMonthlyReportToExcel } = await import(
        '../utils/exportReports'
      );
      if (reportMode === 'yearly') {
        await exportYearlyReportToExcel({
          school,
          report: filteredYearlyReport,
          selectedClass,
          classTeacherName: selectedClassTeacher,
          exportedBy: currentUser.displayName,
          teachers: isManager && selectedClass === 'ALL' ? teachers : undefined,
        });
        return;
      }
      await exportMonthlyReportToExcel({
        school,
        report: filteredMonthlyReport,
        attendanceRecords,
        year: selectedYear,
        month: selectedMonth,
        selectedClass,
        classTeacherName: selectedClassTeacher,
        exportedBy: currentUser.displayName,
        teachers: isManager && selectedClass === 'ALL' ? teachers : undefined,
      });
    } finally {
      setExporting(false);
    }
  };

  const handleExportSingleStudentPDF = async (student: StudentMonthlySummary) => {
    setExporting(true);
    try {
      const { exportStudentReportToPDF } = await import('../utils/exportReports');
      const teacherName =
        classrooms.find((c) => c.name === student.className)?.teacherName || '';
      await exportStudentReportToPDF({
        school,
        student,
        attendanceRecords,
        holidays,
        reportMode,
        year: selectedYear,
        month: selectedMonth,
        classTeacherName: teacherName,
        exportedBy: currentUser.displayName,
      });
    } finally {
      setExporting(false);
    }
  };

  const handleTriggerPrintStudent = () => {
    if (activeData.studentSummaries.length === 1) {
      void handleExportSingleStudentPDF(activeData.studentSummaries[0]);
      return;
    }
    setPickerSearch('');
    setPickerModal('student');
  };

  const handleExportSpecificClassPDF = async (className: string) => {
    setExporting(true);
    try {
      const { exportYearlyReportToPDF, exportMonthlyReportToPDF } = await import(
        '../utils/exportReports'
      );
      const teacherName = classrooms.find((c) => c.name === className)?.teacherName || '';
      if (reportMode === 'yearly') {
        const clsYearly = calculateYearlyReport(
          students,
          attendanceRecords,
          holidays,
          school.weekendDays,
          selectedYear,
          className,
          classrooms,
          accessibleClassNames
        );
        await exportYearlyReportToPDF({
          school,
          report: clsYearly,
          selectedClass: className,
          classTeacherName: teacherName,
          exportedBy: currentUser.displayName,
        });
        return;
      }
      const clsMonthly = calculateMonthlyReport(
        students,
        attendanceRecords,
        holidays,
        school.weekendDays,
        selectedYear,
        selectedMonth,
        className,
        classrooms,
        accessibleClassNames
      );
      await exportMonthlyReportToPDF({
        school,
        report: clsMonthly,
        attendanceRecords,
        year: selectedYear,
        month: selectedMonth,
        selectedClass: className,
        classTeacherName: teacherName,
        exportedBy: currentUser.displayName,
      });
    } finally {
      setExporting(false);
    }
  };

  const handleTriggerPrintClass = () => {
    if (selectedClass !== 'ALL') {
      void handleExportSpecificClassPDF(selectedClass);
      return;
    }
    if (accessibleClassNames.length === 1) {
      void handleExportSpecificClassPDF(accessibleClassNames[0]);
      return;
    }
    setPickerSearch('');
    setPickerModal('class');
  };

  const handleExportWholeSchoolPDF = async () => {
    if (!isManager) return;
    setExporting(true);
    try {
      const { exportYearlyReportToPDF, exportMonthlyReportToPDF } = await import(
        '../utils/exportReports'
      );
      if (reportMode === 'yearly') {
        await exportYearlyReportToPDF({
          school,
          report: schoolWideYearlyReport,
          selectedClass: 'ALL',
          exportedBy: currentUser.displayName,
          teachers,
          reportScopeTitle: `REKAP ABSENSI SELURUH SEKOLAH — TAHUN ${selectedYear}`,
          filePrefix: 'Seluruh_Sekolah',
        });
        return;
      }
      await exportMonthlyReportToPDF({
        school,
        report: schoolWideMonthlyReport,
        attendanceRecords,
        year: selectedYear,
        month: selectedMonth,
        selectedClass: 'ALL',
        exportedBy: currentUser.displayName,
        teachers,
        reportScopeTitle: `REKAP ABSENSI SELURUH SEKOLAH — ${getMonthNameIndonesia(
          selectedMonth
        ).toUpperCase()} ${selectedYear}`,
        filePrefix: 'Seluruh_Sekolah',
      });
    } finally {
      setExporting(false);
    }
  };

  const pickerStudents = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const list = activeData.studentSummaries;
    if (!q) return list;
    return list.filter(
      (s) =>
        s.studentName.toLowerCase().includes(q) ||
        s.studentNumber.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q)
    );
  }, [activeData.studentSummaries, pickerSearch]);

  const pickerClasses = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return accessibleClassNames;
    return accessibleClassNames.filter((c) => c.toLowerCase().includes(q));
  }, [accessibleClassNames, pickerSearch]);

  const hasAnyActiveStudents = activeData.studentSummaries.length > 0;
  const hasSchoolStudents = schoolWideData.studentSummaries.length > 0;

  return (
    <div className="space-y-5">
      {/* Header & Period Toggle */}
      <div className="bg-gradient-to-r from-teal-50/90 via-white to-sky-50/80 border border-teal-200/80 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-teal-700">
            SADIP · Rekap Absensi Otomatis Berdasarkan Data Kehadiran &amp; Kalender Sekolah
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
            {reportMode === 'yearly' ? 'Rekap Absensi Tahunan' : 'Rekap Absensi Bulanan'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex p-1 bg-teal-100/70 border border-teal-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setReportMode('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                reportMode === 'monthly'
                  ? 'bg-white text-teal-900 shadow-sm'
                  : 'text-teal-800 hover:text-teal-950'
              }`}
            >
              Bulanan
            </button>
            <button
              type="button"
              onClick={() => setReportMode('yearly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                reportMode === 'yearly'
                  ? 'bg-white text-teal-900 shadow-sm'
                  : 'text-teal-800 hover:text-teal-950'
              }`}
            >
              Tahunan
            </button>
          </div>
        </div>
      </div>

      {/* Action Toolbar: Cetak & Download (Section F) */}
      <div className="bg-white border border-violet-200/70 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
        <div className="text-xs text-slate-600">
          <span className="font-semibold text-slate-900">Cetak & Ekspor Laporan:</span>{' '}
          <span className="hidden sm:inline">
            Gunakan filter di bawah untuk mencetak laporan aktif atau pilih cetak spesifik.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasAnyActiveStudents || exporting}
            onClick={() => void handleExportActivePDF()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shadow-xs"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{exporting ? 'Menyiapkan...' : 'Cetak PDF'}</span>
          </button>
          <button
            type="button"
            disabled={!hasAnyActiveStudents || exporting}
            onClick={() => void handleExportActiveExcel()}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shadow-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{exporting ? 'Menyiapkan...' : 'Download Excel'}</span>
          </button>
          <button
            type="button"
            disabled={!hasAnyActiveStudents || exporting}
            onClick={handleTriggerPrintStudent}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-violet-600" />
            <span>Cetak per siswa</span>
          </button>
          <button
            type="button"
            disabled={accessibleClassNames.length === 0 || exporting}
            onClick={handleTriggerPrintClass}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-violet-600" />
            <span>Cetak per kelas</span>
          </button>
          {isManager && (
            <button
              type="button"
              disabled={!hasSchoolStudents || exporting}
              onClick={() => void handleExportWholeSchoolPDF()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Cetak seluruh sekolah</span>
            </button>
          )}
        </div>
      </div>

      {/* School Official Header Preview */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {school.logoDataUrl && (
            <img
              src={school.logoDataUrl}
              alt={`Logo ${school.name}`}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-contain border border-slate-200 bg-white p-1 shrink-0"
            />
          )}
          <div className="space-y-0.5">
            <h2 className="font-display text-base font-bold text-slate-900">{school.name}</h2>
            <p className="text-xs text-slate-600">
              {school.npsn ? `NPSN ${school.npsn} · ` : ''}
              {school.address || 'Alamat belum diatur'}
            </p>
            <p className="text-xs text-slate-500">
              Kepala Sekolah:{' '}
              <span className="font-semibold text-slate-800">{school.principalName || '-'}</span>
              {selectedClass !== 'ALL' && (
                <>
                  {' '}
                  · Guru Kelas {selectedClass}:{' '}
                  <span className="font-semibold text-slate-800">{selectedClassTeacher || '-'}</span>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="text-xs text-slate-500 sm:text-right shrink-0">
          <p className="font-semibold text-slate-900">
            {reportMode === 'yearly'
              ? `Periode Tahun ${selectedYear}`
              : `Periode ${getMonthNameIndonesia(selectedMonth)} ${selectedYear}`}
          </p>
          <p>Tahun Ajaran {school.academicYear}</p>
        </div>
      </div>

      {/* Filter Laporan (Section D) & Calendar Metrics (Section E) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            reportMode === 'monthly' ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
          } gap-3`}
        >
          {reportMode === 'monthly' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bulan</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {BULAN_INDONESIA.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              {(accessibleClassNames.length > 1 || isManager) && (
                <option value="ALL">
                  {isManager ? 'Semua Kelas Sekolah' : 'Semua Kelas Diampu'}
                </option>
              )}
              {accessibleClassNames.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Siswa</label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Cari nama atau NIS..."
                className="w-full min-h-[42px] pl-9 pr-8 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              {studentQuery && (
                <button
                  type="button"
                  onClick={() => setStudentQuery('')}
                  aria-label="Hapus pencarian siswa"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Effective School Days Breakdown */}
        {reportMode === 'monthly' ? (
          <div className="space-y-2.5 pt-3 border-t border-slate-200">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
              <div className="bg-slate-50 rounded-xl p-3">
                <p className="text-xs text-slate-500">Hari Kalender</p>
                <p className="font-display text-lg font-bold text-slate-900 mt-0.5">
                  {filteredMonthlyReport.effectiveInfo.totalCalendarDays} hari
                </p>
              </div>
              <div className="bg-slate-50 rounded-xl p-3">
                <p className="text-xs text-slate-500">Hari Non-Belajar</p>
                <p className="font-display text-lg font-bold text-slate-700 mt-0.5">
                  {filteredMonthlyReport.effectiveInfo.weekendCount} hari
                </p>
              </div>
              <div className="bg-amber-50 rounded-xl p-3">
                <p className="text-xs text-amber-800">Hari Libur Terdaftar</p>
                <p className="font-display text-lg font-bold text-amber-900 mt-0.5">
                  {filteredMonthlyReport.effectiveInfo.holidayCount} hari
                </p>
              </div>
              <div className="bg-emerald-50 rounded-xl p-3">
                <p className="text-xs text-emerald-800">Hari Sekolah Efektif</p>
                <p className="font-display text-lg font-bold text-emerald-900 mt-0.5">
                  {filteredMonthlyReport.effectiveInfo.effectiveCount} hari
                </p>
              </div>
            </div>

            {filteredMonthlyReport.effectiveInfo.holidaysInMonth.length > 0 && (
              <div className="text-xs text-slate-600 flex items-start gap-2">
                <CalendarDays className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <span className="font-semibold text-slate-800">Libur bulan ini:</span>{' '}
                  {filteredMonthlyReport.effectiveInfo.holidaysInMonth
                    .map((h) => `${formatTanggalPendek(h.date)} (${h.name})`)
                    .join(' · ')}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-200 tabular-nums">
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-xs text-slate-500">Siswa Ditampilkan</p>
              <p className="font-display text-lg font-bold text-slate-900 mt-0.5">
                {filteredYearlyReport.totals.totalStudents} siswa
              </p>
            </div>
            <div className="bg-amber-50 rounded-xl p-3">
              <p className="text-xs text-amber-800">Libur Terdaftar ({selectedYear})</p>
              <p className="font-display text-lg font-bold text-amber-900 mt-0.5">
                {filteredYearlyReport.totalHolidays} hari
              </p>
            </div>
            <div className="bg-emerald-50 rounded-xl p-3">
              <p className="text-xs text-emerald-800">Hari Efektif Setahun</p>
              <p className="font-display text-lg font-bold text-emerald-900 mt-0.5">
                {filteredYearlyReport.totalEffectiveDays} hari
              </p>
            </div>
            <div className="bg-sky-50 rounded-xl p-3">
              <p className="text-xs text-sky-800">Persentase Kehadiran</p>
              <p className="font-display text-lg font-bold text-sky-900 mt-0.5">
                {filteredYearlyReport.totals.averagePercentage.toFixed(1)}%
              </p>
            </div>
          </div>
        )}

        {/* Transparent Calculation & School Calendar Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs text-slate-500">
          <span>
            Hari aktif: <strong className="text-slate-700">{activeSchoolDaysLabel}</strong> · Rumus:{' '}
            <strong className="text-slate-700">Hadir / Hari Efektif Tanggungan × 100%</strong>{' '}
            (memperhatikan tanggal terdaftar &amp; keluar; data kosong tidak dihitung Alpa).
          </span>
          {(onGoToCalendar || (isManager && onGoToSettings)) && (
            <button
              type="button"
              onClick={onGoToCalendar || onGoToSettings}
              className="inline-flex items-center gap-1.5 text-sky-700 hover:text-sky-800 font-semibold shrink-0 cursor-pointer"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>{onGoToCalendar ? 'Lihat Kalender Akademik' : 'Atur Kalender & Hari Libur'}</span>
            </button>
          )}
        </div>
      </div>

      {/* View Mode Tabs: Rekap Sekolah / Rekap Per Kelas / Rekap Per Siswa */}
      <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
        {isManager && (
          <button
            type="button"
            onClick={() => setActiveTab('school')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'school'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4 text-sky-600" />
            <span>Rekap Sekolah</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('class')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'class'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <GraduationCap className="w-4 h-4 text-emerald-600" />
          <span>Rekap Per Kelas</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('student')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'student'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4 text-amber-600" />
          <span>Rekap Per Siswa</span>
        </button>
      </div>

      {/* Yearly Monthly Breakdown (Only in Yearly mode) */}
      {reportMode === 'yearly' && (
        <section className="space-y-2.5">
          <h2 className="font-display text-base font-bold text-slate-900">
            Ringkasan Bulanan Tahun {selectedYear}
          </h2>
          <div className="bg-white border border-teal-200/80 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-teal-700 text-white text-xs font-semibold">
                    <th className="py-3.5 px-4">Bulan</th>
                    <th className="py-3.5 px-4 text-right">Efektif</th>
                    <th className="py-3.5 px-4 text-right text-emerald-100">Hadir</th>
                    <th className="py-3.5 px-4 text-right text-sky-100">Sakit</th>
                    <th className="py-3.5 px-4 text-right text-amber-200">Izin</th>
                    <th className="py-3.5 px-4 text-right text-rose-200">Alpa</th>
                    <th className="py-3.5 px-4 text-right">Persentase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-teal-100 text-sm tabular-nums">
                  {filteredYearlyReport.monthlyBreakdown.map((m) => (
                    <tr key={m.month} className="odd:bg-white even:bg-teal-50/40 hover:bg-teal-100/50 transition-colors">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{m.monthName}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-600">
                        {m.effectiveDays} hr
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-700">
                        {m.hadir}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-sky-700">
                        {m.sakit}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-amber-700">
                        {m.izin}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-rose-700">
                        {m.alpa}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                        {m.attendancePercentage.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* SECTION C: REKAP SEKOLAH (Only for Kepala Sekolah / Admin Sekolah / Super Admin) */}
      {isManager && activeTab === 'school' && (
        <div className="space-y-5">
          {/* School-wide KPI Totals */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
            <div className="bg-gradient-to-br from-blue-50/90 to-white border border-blue-200/80 rounded-2xl p-4">
              <p className="text-xs font-semibold text-blue-700">Jumlah Siswa Aktif</p>
              <p className="font-display text-2xl font-bold text-blue-950 mt-1">
                {schoolWideData.totals.totalStudents}
              </p>
              <p className="text-xs text-blue-700/80 mt-1">
                {schoolWideData.classSummaries.length} kelas · {teachers.length} guru/staf
              </p>
            </div>
            <div className="bg-gradient-to-br from-emerald-50/90 to-white border border-emerald-200/80 rounded-2xl p-4">
              <p className="text-xs font-semibold text-emerald-700">Total Kehadiran (H)</p>
              <p className="font-display text-2xl font-bold text-emerald-700 mt-1">
                {schoolWideData.totals.hadir}
              </p>
              <p className="text-xs text-emerald-700/80 mt-1">Kehadiran tercatat valid</p>
            </div>
            <div className="bg-gradient-to-br from-sky-50/80 via-white to-rose-50/60 border border-slate-200 rounded-2xl p-4">
              <p className="text-xs font-semibold text-slate-600">Sakit · Izin · Alpa</p>
              <p className="font-display text-xl font-bold text-slate-900 mt-1 font-mono">
                <span className="text-sky-700">{schoolWideData.totals.sakit}</span>
                {' · '}
                <span className="text-amber-700">{schoolWideData.totals.izin}</span>
                {' · '}
                <span className="text-rose-700">{schoolWideData.totals.alpa}</span>
              </p>
              <p className="text-xs text-slate-500 mt-1">Akumulasi ketidakhadiran</p>
            </div>
            <div className="bg-gradient-to-br from-violet-50/90 to-white border border-violet-200/80 rounded-2xl p-4">
              <p className="text-xs font-semibold text-violet-700">Persentase Kehadiran Sekolah</p>
              <p className="font-display text-2xl font-bold text-violet-800 mt-1">
                {schoolWideData.totals.averagePercentage.toFixed(1)}%
              </p>
              <p className="text-xs text-violet-700/80 mt-1">Seluruh kelas & siswa</p>
            </div>
          </div>

          {/* All Classes Table */}
          <section className="space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                Semua Kelas —{' '}
                {reportMode === 'yearly'
                  ? `Tahun ${selectedYear}`
                  : `${getMonthNameIndonesia(selectedMonth)} ${selectedYear}`}
              </h2>
              <span className="text-xs text-slate-500">
                Klik nama kelas untuk membuka tabel siswa per kelas
              </span>
            </div>
            <div className="bg-white border border-sky-200/80 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-sky-800 text-white text-xs font-semibold">
                      <th className="py-3.5 px-4">Kelas</th>
                      <th className="py-3.5 px-4">Guru Kelas</th>
                      <th className="py-3.5 px-4 text-right">Siswa</th>
                      <th className="py-3.5 px-4 text-right text-emerald-200">Hadir</th>
                      <th className="py-3.5 px-4 text-right text-sky-200">Sakit</th>
                      <th className="py-3.5 px-4 text-right text-amber-200">Izin</th>
                      <th className="py-3.5 px-4 text-right text-rose-200">Alpa</th>
                      <th className="py-3.5 px-4 text-right">Efektif</th>
                      <th className="py-3.5 px-4 text-right">Kehadiran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100 text-sm tabular-nums">
                    {schoolWideData.classSummaries.map((c, idx) => {
                      const meta = classrooms.find((cls) => cls.name === c.className);
                      const palette = getClassPalette(meta?.colorKey, idx);
                      return (
                        <tr key={c.className} className="odd:bg-white even:bg-sky-50/45 hover:bg-sky-100/55 transition-colors">
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClass(c.className);
                                setActiveTab('class');
                              }}
                              className={`inline-block px-2 py-0.5 rounded-md text-xs font-semibold cursor-pointer hover:opacity-80 ${palette.bg} ${palette.text}`}
                            >
                              {c.className}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {c.teacherName || '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono">{c.totalStudents}</td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700">
                            {c.hadir}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-sky-700">
                            {c.sakit}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-amber-700">
                            {c.izin}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-rose-700">
                            {c.alpa}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-slate-600">
                            {c.effectiveDays} hr
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                            {c.attendancePercentage.toFixed(1)}%
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-sky-100/70 font-semibold border-t border-sky-200">
                      <td className="py-3 px-4 text-slate-900">Total Sekolah</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {schoolWideData.classSummaries.length} kelas
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        {schoolWideData.totals.totalStudents}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-700">
                        {schoolWideData.totals.hadir}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sky-700">
                        {schoolWideData.totals.sakit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-amber-700">
                        {schoolWideData.totals.izin}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-rose-700">
                        {schoolWideData.totals.alpa}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600">
                        {schoolWideData.totals.effectiveDays} hr
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                        {schoolWideData.totals.averagePercentage.toFixed(1)}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* All Teachers Table */}
          <section className="space-y-2.5">
            <h2 className="font-display text-base font-bold text-slate-900">
              Semua Guru & Wali Kelas ({teacherReportRows.length})
            </h2>
            {teacherReportRows.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">
                Belum ada data guru yang terdaftar di sekolah ini.
              </div>
            ) : (
              <div className="bg-white border border-emerald-200/80 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-emerald-700 text-white text-xs font-semibold">
                        <th className="py-3.5 px-4">No</th>
                        <th className="py-3.5 px-4">Nama Guru</th>
                        <th className="py-3.5 px-4">Peran</th>
                        <th className="py-3.5 px-4">Kelas Diampu</th>
                        <th className="py-3.5 px-4 text-right">Siswa Binaan</th>
                        <th className="py-3.5 px-4 text-right text-emerald-100">Total Hadir</th>
                        <th className="py-3.5 px-4 text-right">Kehadiran Kelas</th>
                        <th className="py-3.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-100 text-sm tabular-nums">
                      {teacherReportRows.map(
                        ({ teacher, classList, totalStudents, totalHadir, attendancePercentage }, idx) => (
                          <tr key={teacher.id} className="odd:bg-white even:bg-emerald-50/45 hover:bg-emerald-100/50 transition-colors">
                            <td className="py-2.5 px-4 text-xs font-mono text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-4">
                              <p className="font-semibold text-slate-900">{teacher.name}</p>
                              <p className="text-xs text-slate-500">
                                {teacher.nip ? `NIP ${teacher.nip}` : teacher.email || '-'}
                              </p>
                            </td>
                            <td className="py-2.5 px-4 text-xs text-slate-700">
                              {teacher.role === 'principal' ? 'Kepala Sekolah' : 'Guru'}
                            </td>
                            <td className="py-2.5 px-4 text-xs text-slate-700">
                              {classList.length > 0 ? classList.join(', ') : '-'}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono">{totalStudents}</td>
                            <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-700">
                              {totalHadir}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                              {classList.length > 0 ? `${attendancePercentage.toFixed(1)}%` : '-'}
                            </td>
                            <td className="py-2.5 px-4">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-md border text-xs font-semibold ${
                                  teacher.active
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                    : 'bg-slate-100 border-slate-200 text-slate-600'
                                }`}
                              >
                                {teacher.active ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION B: REKAP PER KELAS */}
      {activeTab === 'class' && (
        <div className="space-y-5">
          {classRosterGroups.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Tidak ada data kelas atau siswa yang cocok dengan filter saat ini.
            </div>
          ) : (
            classRosterGroups.map(({ summary: clsSummary, students: clsStudents }, idx) => {
              const meta = classrooms.find((cls) => cls.name === clsSummary.className);
              const palette = getClassPalette(meta?.colorKey, idx);
              return (
                <section
                  key={clsSummary.className}
                  className="bg-white border border-teal-200/80 rounded-2xl overflow-hidden shadow-xs"
                >
                  {/* Class Card Header */}
                  <div className="p-4 border-b border-teal-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-violet-50/50 via-white to-teal-50/70">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-lg text-xs font-bold ${palette.bg} ${palette.text}`}
                      >
                        {clsSummary.className}
                      </span>
                      <div>
                        <p className="text-xs text-slate-600">
                          Guru Kelas:{' '}
                          <span className="font-semibold text-slate-900">
                            {clsSummary.teacherName || '-'}
                          </span>
                          {' · '}
                          <span className="font-mono">{clsStudents.length}</span> siswa
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={clsStudents.length === 0}
                      onClick={() => handleExportSpecificClassPDF(clsSummary.className)}
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-xs font-semibold text-violet-800 transition-colors disabled:opacity-50 cursor-pointer self-start sm:self-auto whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5 text-violet-600" />
                      <span>Cetak Kelas {clsSummary.className}</span>
                    </button>
                  </div>

                  {/* Exact Required Table Columns: No | Nama Siswa | H | S | I | A | Persentase Kehadiran */}
                  {clsStudents.length === 0 ? (
                    <div className="p-6 text-center text-sm text-slate-500">
                      Belum ada siswa aktif pada kelas {clsSummary.className}.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-teal-700 text-white text-xs font-semibold">
                            <th className="py-3.5 px-4 w-12">No</th>
                            <th className="py-3.5 px-4">Nama Siswa</th>
                            <th className="py-3.5 px-4 text-right text-emerald-100">H</th>
                            <th className="py-3.5 px-4 text-right text-sky-100">S</th>
                            <th className="py-3.5 px-4 text-right text-amber-200">I</th>
                            <th className="py-3.5 px-4 text-right text-rose-200">A</th>
                            <th className="py-3.5 px-4 text-right">Persentase Kehadiran</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-teal-100 text-sm tabular-nums">
                          {clsStudents.map((stu, stuIdx) => (
                            <tr key={stu.studentId} className="odd:bg-white even:bg-teal-50/40 hover:bg-teal-100/50 transition-colors">
                              <td className="py-2.5 px-4 text-xs font-mono text-slate-500">
                                {stuIdx + 1}
                              </td>
                              <td className="py-2.5 px-4">
                                <p className="font-semibold text-slate-900">{stu.studentName}</p>
                                <p className="text-[11px] text-slate-500">
                                  NIS {stu.studentNumber || '-'} · Efektif {stu.effectiveDays} hr
                                </p>
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-700">
                                {stu.hadir}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold text-sky-700">
                                {stu.sakit}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold text-amber-700">
                                {stu.izin}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold text-rose-700">
                                {stu.alpa}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                                {stu.attendancePercentage.toFixed(1)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-teal-50/90 font-semibold border-t border-teal-200 text-sm tabular-nums">
                            <td className="py-3 px-4 text-slate-500 text-xs font-mono">—</td>
                            <td className="py-3 px-4 text-slate-900">
                              Total Kehadiran Seluruh Kelas ({clsSummary.className})
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-emerald-700">
                              {clsSummary.hadir}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-sky-700">
                              {clsSummary.sakit}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-amber-700">
                              {clsSummary.izin}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-rose-700">
                              {clsSummary.alpa}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                              {clsSummary.attendancePercentage.toFixed(1)}%
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {/* SECTION A: REKAP PER SISWA */}
      {activeTab === 'student' && (
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              Rekap Kehadiran Per Siswa ({activeData.studentSummaries.length} siswa)
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              Hari efektif dihitung sesuai tanggal terdaftar & kalender sekolah
            </span>
          </div>

          {activeData.studentSummaries.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Tidak ada siswa yang sesuai dengan filter kelas atau pencarian nama siswa.
            </div>
          ) : (
            <div className="bg-white border border-sky-200/80 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-sky-800 text-white text-xs font-semibold">
                      <th className="py-3.5 px-4">No</th>
                      <th className="py-3.5 px-4">Nama Siswa</th>
                      <th className="py-3.5 px-4">Kelas</th>
                      <th className="py-3.5 px-4 text-right text-emerald-200">Hadir (H)</th>
                      <th className="py-3.5 px-4 text-right text-sky-200">Sakit (S)</th>
                      <th className="py-3.5 px-4 text-right text-amber-200">Izin (I)</th>
                      <th className="py-3.5 px-4 text-right text-rose-200">Alpa (A)</th>
                      <th className="py-3.5 px-4 text-right">Belum Diisi</th>
                      <th className="py-3.5 px-4 text-right">Hari Efektif</th>
                      <th className="py-3.5 px-4 text-right">Persentase</th>
                      <th className="py-3.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100 text-sm tabular-nums">
                    {activeData.studentSummaries.map((stu, idx) => (
                      <tr key={stu.studentId} className="odd:bg-white even:bg-sky-50/45 hover:bg-sky-100/55 transition-colors">
                        <td className="py-2.5 px-4 text-xs font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-2.5 px-4">
                          <p className="font-semibold text-slate-900">{stu.studentName}</p>
                          <p className="text-[11px] text-slate-500">
                            NIS {stu.studentNumber || '-'}
                            {stu.registeredDate
                              ? ` · Terdaftar ${formatTanggalPendek(stu.registeredDate)}`
                              : ''}
                            {stu.exitDate
                              ? ` · Keluar ${formatTanggalPendek(stu.exitDate)}`
                              : ''}
                          </p>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-700">{stu.className}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-700">
                          {stu.hadir}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-sky-700">
                          {stu.sakit}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-amber-700">
                          {stu.izin}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-rose-700">
                          {stu.alpa}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-400">
                          {stu.unrecorded}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                          {stu.effectiveDays} hr
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                          {stu.attendancePercentage.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleExportSingleStudentPDF(stu)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-violet-200 bg-violet-50 hover:bg-violet-100 text-xs font-semibold text-violet-800 cursor-pointer whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5 text-violet-600" />
                            <span>Cetak</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Official Approval Preview */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
        <div className="space-y-8">
          <div>
            <p className="text-slate-500">Mengetahui,</p>
            <p className="font-semibold text-slate-900">Kepala {school.name}</p>
          </div>
          <p className="font-bold text-slate-900 border-t border-slate-200 pt-2 w-60">
            {school.principalName || 'Nama Kepala Sekolah Belum Diisi'}
          </p>
        </div>

        <div className="space-y-8 sm:text-right flex flex-col sm:items-end">
          <div>
            <p className="text-slate-500">
              {selectedClass !== 'ALL' ? `Guru Kelas ${selectedClass}` : 'Guru Pengelola / Petugas'}
            </p>
            <p className="font-semibold text-slate-900">
              {reportMode === 'yearly'
                ? `Tahun ${selectedYear}`
                : `${getMonthNameIndonesia(selectedMonth)} ${selectedYear}`}
            </p>
          </div>
          <p className="font-bold text-slate-900 border-t border-slate-200 pt-2 w-60">
            {selectedClass !== 'ALL' && selectedClassTeacher
              ? selectedClassTeacher
              : currentUser.displayName}
          </p>
        </div>
      </section>

      {/* Picker Modal for "Cetak per siswa" or "Cetak per kelas" */}
      {pickerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {pickerModal === 'student'
                  ? 'Pilih Siswa untuk Dicetak (PDF)'
                  : 'Pilih Kelas untuk Dicetak (PDF)'}
              </h3>
              <button
                type="button"
                onClick={() => setPickerModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder={
                    pickerModal === 'student' ? 'Cari nama atau NIS siswa...' : 'Cari nama kelas...'
                  }
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {pickerModal === 'student' ? (
                  pickerStudents.length === 0 ? (
                    <p className="p-4 text-xs text-slate-500 text-center">
                      Tidak ada siswa yang cocok.
                    </p>
                  ) : (
                    pickerStudents.map((stu) => (
                      <button
                        key={stu.studentId}
                        type="button"
                        onClick={() => {
                          handleExportSingleStudentPDF(stu);
                          setPickerModal(null);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{stu.studentName}</p>
                          <p className="text-xs text-slate-500">
                            {stu.className} · NIS {stu.studentNumber || '-'} · Kehadiran{' '}
                            {stu.attendancePercentage.toFixed(1)}%
                          </p>
                        </div>
                        <Printer className="w-4 h-4 text-sky-600 shrink-0" />
                      </button>
                    ))
                  )
                ) : pickerClasses.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500 text-center">
                    Tidak ada kelas yang cocok.
                  </p>
                ) : (
                  pickerClasses.map((clsName) => {
                    const clsInfo = activeData.classSummaries.find(
                      (c) => c.className === clsName
                    );
                    return (
                      <button
                        key={clsName}
                        type="button"
                        onClick={() => {
                          handleExportSpecificClassPDF(clsName);
                          setPickerModal(null);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{clsName}</p>
                          <p className="text-xs text-slate-500">
                            Guru: {clsInfo?.teacherName || '-'} · {clsInfo?.totalStudents ?? 0} siswa
                          </p>
                        </div>
                        <Printer className="w-4 h-4 text-emerald-600 shrink-0" />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
