import type {
  AttendanceRecord,
  ClassMonthlySummary,
  Classroom,
  DailyTrendPoint,
  EffectiveDaysResult,
  Holiday,
  Student,
  StudentMonthlySummary,
} from '../types';

export const BULAN_INDONESIA = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const HARI_INDONESIA = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export function getTodayLocalDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentYearMonth(): { year: number; month: number } {
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  };
}

export function getMonthNameIndonesia(month1to12: number): string {
  return BULAN_INDONESIA[Math.max(0, Math.min(11, month1to12 - 1))];
}

export function formatTanggalIndonesia(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayName = HARI_INDONESIA[dt.getDay()];
  const monthName = BULAN_INDONESIA[m - 1];
  return `${dayName}, ${d} ${monthName} ${y}`;
}

export function formatTanggalPendek(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${d} ${BULAN_INDONESIA[m - 1].slice(0, 3)} ${y}`;
}

export function getDaysInMonth(year: number, month1to12: number): number {
  return new Date(year, month1to12, 0).getDate();
}

export function toDateStr(year: number, month1to12: number, day: number): string {
  return `${year}-${String(month1to12).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getDateNonSchoolReason(
  dateStr: string,
  weekendDays: number[],
  holidays: Holiday[]
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const holiday = holidays.find((h) => h.date === dateStr);
  if (holiday) {
    return `${holiday.type}: ${holiday.name}`;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  if (weekendDays.includes(dow)) {
    return `Hari non-sekolah (${HARI_INDONESIA[dow]})`;
  }
  return null;
}

/**
 * Deterministic calculation of effective school days in a given month & year.
 * Excludes configured non-school weekend days and registered holidays.
 */
export function getEffectiveSchoolDays(
  year: number,
  month1to12: number,
  weekendDays: number[],
  holidays: Holiday[]
): EffectiveDaysResult {
  const totalCalendarDays = getDaysInMonth(year, month1to12);
  const monthPrefix = `${year}-${String(month1to12).padStart(2, '0')}-`;
  const holidaysInMonth = holidays
    .filter((h) => h.date.startsWith(monthPrefix))
    .sort((a, b) => a.date.localeCompare(b.date));
  const holidayMap = new Map(holidaysInMonth.map((h) => [h.date, h]));

  const effectiveDates: string[] = [];
  let weekendCount = 0;
  let holidayCount = 0;

  for (let day = 1; day <= totalCalendarDays; day++) {
    const dateStr = toDateStr(year, month1to12, day);
    const dow = new Date(year, month1to12 - 1, day).getDay();
    const isWeekend = weekendDays.includes(dow);
    const isHoliday = holidayMap.has(dateStr);

    if (isWeekend) {
      weekendCount++;
      continue;
    }
    if (isHoliday) {
      holidayCount++;
      continue;
    }
    effectiveDates.push(dateStr);
  }

  return {
    effectiveDates,
    effectiveCount: effectiveDates.length,
    totalCalendarDays,
    weekendCount,
    holidayCount,
    holidaysInMonth,
  };
}

function getRecordTimestampMillis(rec: AttendanceRecord): number {
  const ts = rec.updatedAt || rec.createdAt;
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') {
    return ts.toMillis();
  }
  if (typeof (ts as unknown as { seconds?: number }).seconds === 'number') {
    return (ts as unknown as { seconds: number }).seconds * 1000;
  }
  return 0;
}

function timestampToLocalDateStr(ts: Student['createdAt']): string {
  if (!ts) return '';
  let dt: Date | null = null;
  if (typeof ts.toDate === 'function') {
    dt = ts.toDate();
  } else if (typeof (ts as unknown as { seconds?: number }).seconds === 'number') {
    dt = new Date((ts as unknown as { seconds: number }).seconds * 1000);
  }
  if (!dt || Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Deduplicate attendance records by (studentId, date), always keeping the latest valid
 * corrected record based on updatedAt / createdAt timestamp.
 */
export function deduplicateAttendanceRecords(records: AttendanceRecord[]): AttendanceRecord[] {
  const validStatuses = new Set(['Hadir', 'Sakit', 'Izin', 'Alpa']);
  const latestMap = new Map<string, AttendanceRecord>();

  for (const rec of records) {
    if (!rec.studentId || !/^\d{4}-\d{2}-\d{2}$/.test(rec.date)) continue;
    if (!validStatuses.has(rec.status)) continue;

    const key = `${rec.studentId}__${rec.date}`;
    const existing = latestMap.get(key);
    if (!existing || getRecordTimestampMillis(rec) >= getRecordTimestampMillis(existing)) {
      latestMap.set(key, rec);
    }
  }

  return Array.from(latestMap.values());
}

function resolveStudentStartDate(
  student: Student,
  studentRecords: AttendanceRecord[]
): string {
  const createdDate = timestampToLocalDateStr(student.createdAt);
  let earliestRecordDate = '';
  for (const r of studentRecords) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
      if (!earliestRecordDate || r.date < earliestRecordDate) {
        earliestRecordDate = r.date;
      }
    }
  }

  if (createdDate && earliestRecordDate) {
    return createdDate < earliestRecordDate ? createdDate : earliestRecordDate;
  }
  return createdDate || earliestRecordDate || '';
}

function resolveStudentEndDate(
  student: Student,
  studentRecords: AttendanceRecord[]
): string {
  if (student.status !== 'inactive') return '';
  const updatedDate = timestampToLocalDateStr(student.updatedAt);
  let latestRecordDate = '';
  for (const r of studentRecords) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
      if (!latestRecordDate || r.date > latestRecordDate) {
        latestRecordDate = r.date;
      }
    }
  }
  if (updatedDate && latestRecordDate) {
    return updatedDate > latestRecordDate ? updatedDate : latestRecordDate;
  }
  return updatedDate || latestRecordDate || '';
}

function getStudentObligationDates(
  effectiveDates: string[],
  studentStartDate: string,
  todayStr: string,
  studentEndDate?: string
): string[] {
  return effectiveDates.filter((d) => {
    if (d > todayStr) return false;
    if (studentStartDate && d < studentStartDate) return false;
    if (studentEndDate && d > studentEndDate) return false;
    return true;
  });
}

export interface DailyStatsSummary {
  totalStudents: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  belumDiabsen: number;
  recordedCount: number;
  attendancePercentage: number;
}

export function calculateDailyStats(
  students: Student[],
  attendanceRecords: AttendanceRecord[],
  dateStr: string,
  allowedClassNames?: string[]
): DailyStatsSummary {
  const activeStudents = students.filter(
    (s) => s.status === 'active' && (!allowedClassNames || allowedClassNames.includes(s.className))
  );
  const activeIds = new Set(activeStudents.map((s) => s.id));
  const deduped = deduplicateAttendanceRecords(attendanceRecords);
  const recordsToday = deduped.filter(
    (r) => r.date === dateStr && activeIds.has(r.studentId)
  );

  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpa = 0;

  for (const rec of recordsToday) {
    if (rec.status === 'Hadir') hadir++;
    else if (rec.status === 'Sakit') sakit++;
    else if (rec.status === 'Izin') izin++;
    else if (rec.status === 'Alpa') alpa++;
  }

  const totalStudents = activeStudents.length;
  const recordedCount = hadir + sakit + izin + alpa;
  const belumDiabsen = Math.max(0, totalStudents - recordedCount);
  const attendancePercentage =
    totalStudents > 0 ? Math.round((hadir / totalStudents) * 1000) / 10 : 0;

  return {
    totalStudents,
    hadir,
    sakit,
    izin,
    alpa,
    belumDiabsen,
    recordedCount,
    attendancePercentage,
  };
}

export interface MonthlyReportResult {
  effectiveInfo: EffectiveDaysResult;
  studentSummaries: StudentMonthlySummary[];
  classSummaries: ClassMonthlySummary[];
  totals: {
    totalStudents: number;
    hadir: number;
    sakit: number;
    izin: number;
    alpa: number;
    effectiveDays: number;
    averagePercentage: number;
  };
  dailyTrend: DailyTrendPoint[];
}

export function calculateMonthlyReport(
  students: Student[],
  attendanceRecords: AttendanceRecord[],
  holidays: Holiday[],
  weekendDays: number[],
  year: number,
  month1to12: number,
  selectedClassName: string | 'ALL',
  accessibleClassrooms: Classroom[],
  fallbackClassNames: string[] = []
): MonthlyReportResult {
  const todayStr = getTodayLocalDateStr();
  const effectiveInfo = getEffectiveSchoolDays(year, month1to12, weekendDays, holidays);
  const effectiveSet = new Set(effectiveInfo.effectiveDates);

  const classTeacherLookup = new Map<string, { id: string; teacherName: string }>();
  const allKnownClassNames: string[] = [];

  for (const cls of accessibleClassrooms) {
    classTeacherLookup.set(cls.name, { id: cls.id, teacherName: cls.teacherName || '' });
    if (!allKnownClassNames.includes(cls.name)) {
      allKnownClassNames.push(cls.name);
    }
  }
  for (const name of fallbackClassNames) {
    if (!allKnownClassNames.includes(name)) {
      allKnownClassNames.push(name);
    }
  }

  const targetClassNames =
    selectedClassName === 'ALL'
      ? allKnownClassNames
      : [selectedClassName];

  const dedupedRecords = deduplicateAttendanceRecords(attendanceRecords);
  const allRecordsByStudent = new Map<string, AttendanceRecord[]>();
  for (const rec of dedupedRecords) {
    const list = allRecordsByStudent.get(rec.studentId) || [];
    list.push(rec);
    allRecordsByStudent.set(rec.studentId, list);
  }

  const candidateStudents = students
    .filter((s) => targetClassNames.includes(s.className))
    .sort((a, b) => {
      const classCmp = a.className.localeCompare(b.className, 'id');
      if (classCmp !== 0) return classCmp;
      return a.name.localeCompare(b.name, 'id');
    });

  const dailyBucket = new Map<
    string,
    { hadir: number; sakit: number; izin: number; alpa: number }
  >();
  for (const d of effectiveInfo.effectiveDates) {
    dailyBucket.set(d, { hadir: 0, sakit: 0, izin: 0, alpa: 0 });
  }

  const studentSummaries: StudentMonthlySummary[] = [];

  for (const stu of candidateStudents) {
    const allRecs = allRecordsByStudent.get(stu.id) || [];
    const registeredDate = resolveStudentStartDate(stu, allRecs);
    const exitDate = resolveStudentEndDate(stu, allRecs);
    const obligationDates = getStudentObligationDates(
      effectiveInfo.effectiveDates,
      registeredDate,
      todayStr,
      exitDate
    );
    const hasRecordInMonth = allRecs.some(
      (r) =>
        effectiveSet.has(r.date) &&
        (!registeredDate || r.date >= registeredDate) &&
        (!exitDate || r.date <= exitDate)
    );

    if (stu.status !== 'active' && obligationDates.length === 0 && !hasRecordInMonth) {
      continue;
    }

    const obligationSet = new Set(obligationDates);

    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpa = 0;

    for (const r of allRecs) {
      if (!effectiveSet.has(r.date)) continue;
      if (registeredDate && r.date < registeredDate) continue;
      if (exitDate && r.date > exitDate) continue;

      if (r.status === 'Hadir') hadir++;
      else if (r.status === 'Sakit') sakit++;
      else if (r.status === 'Izin') izin++;
      else if (r.status === 'Alpa') alpa++;

      const bucket = dailyBucket.get(r.date);
      if (bucket) {
        if (r.status === 'Hadir') bucket.hadir++;
        else if (r.status === 'Sakit') bucket.sakit++;
        else if (r.status === 'Izin') bucket.izin++;
        else if (r.status === 'Alpa') bucket.alpa++;
      }
    }

    const recordedInObligation = allRecs.filter((r) => obligationSet.has(r.date)).length;
    const studentEffCount = obligationDates.length;
    const unrecorded = Math.max(0, studentEffCount - recordedInObligation);
    const attendancePercentage =
      studentEffCount > 0
        ? Math.min(100, Math.round((hadir / studentEffCount) * 1000) / 10)
        : 0;

    studentSummaries.push({
      studentId: stu.id,
      studentNumber: stu.studentNumber,
      studentName: stu.name,
      classId: stu.classId || '',
      className: stu.className,
      academicYear: stu.academicYear,
      registeredDate,
      exitDate: exitDate || undefined,
      hadir,
      sakit,
      izin,
      alpa,
      unrecorded,
      effectiveDays: studentEffCount,
      attendancePercentage,
    });
  }

  const effCount = effectiveInfo.effectiveCount;

  const classSummaries: ClassMonthlySummary[] = targetClassNames.map((clsName) => {
    const classRows = studentSummaries.filter((s) => s.className === clsName);
    const totalStudents = classRows.length;
    const hadir = classRows.reduce((acc, r) => acc + r.hadir, 0);
    const sakit = classRows.reduce((acc, r) => acc + r.sakit, 0);
    const izin = classRows.reduce((acc, r) => acc + r.izin, 0);
    const alpa = classRows.reduce((acc, r) => acc + r.alpa, 0);
    const totalEffectiveStudentDays = classRows.reduce((acc, r) => acc + r.effectiveDays, 0);
    const attendancePercentage =
      totalEffectiveStudentDays > 0
        ? Math.min(100, Math.round((hadir / totalEffectiveStudentDays) * 1000) / 10)
        : 0;
    const meta = classTeacherLookup.get(clsName);

    return {
      classId: meta?.id || '',
      className: clsName,
      teacherName: meta?.teacherName || '-',
      totalStudents,
      hadir,
      sakit,
      izin,
      alpa,
      effectiveDays: effCount,
      totalEffectiveStudentDays,
      attendancePercentage,
    };
  });

  const totalStudents = studentSummaries.length;
  const totalHadir = studentSummaries.reduce((acc, r) => acc + r.hadir, 0);
  const totalSakit = studentSummaries.reduce((acc, r) => acc + r.sakit, 0);
  const totalIzin = studentSummaries.reduce((acc, r) => acc + r.izin, 0);
  const totalAlpa = studentSummaries.reduce((acc, r) => acc + r.alpa, 0);
  const maxTotalPossible = studentSummaries.reduce((acc, r) => acc + r.effectiveDays, 0);
  const averagePercentage =
    maxTotalPossible > 0
      ? Math.min(100, Math.round((totalHadir / maxTotalPossible) * 1000) / 10)
      : 0;

  const dailyTrend: DailyTrendPoint[] = effectiveInfo.effectiveDates.map((dateStr) => {
    const bucket = dailyBucket.get(dateStr) || { hadir: 0, sakit: 0, izin: 0, alpa: 0 };
    const dayNumber = Number(dateStr.split('-')[2]);
    return {
      date: dateStr,
      dayNumber,
      hadir: bucket.hadir,
      sakit: bucket.sakit,
      izin: bucket.izin,
      alpa: bucket.alpa,
      totalRecorded: bucket.hadir + bucket.sakit + bucket.izin + bucket.alpa,
    };
  });

  return {
    effectiveInfo,
    studentSummaries,
    classSummaries,
    totals: {
      totalStudents,
      hadir: totalHadir,
      sakit: totalSakit,
      izin: totalIzin,
      alpa: totalAlpa,
      effectiveDays: effCount,
      averagePercentage,
    },
    dailyTrend,
  };
}

export interface MonthlyBreakdownRow {
  month: number;
  monthName: string;
  effectiveDays: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  attendancePercentage: number;
}

export interface YearlyReportResult {
  year: number;
  totalEffectiveDays: number;
  totalHolidays: number;
  studentSummaries: StudentMonthlySummary[];
  classSummaries: ClassMonthlySummary[];
  monthlyBreakdown: MonthlyBreakdownRow[];
  totals: {
    totalStudents: number;
    hadir: number;
    sakit: number;
    izin: number;
    alpa: number;
    effectiveDays: number;
    averagePercentage: number;
  };
}

export function calculateYearlyReport(
  students: Student[],
  attendanceRecords: AttendanceRecord[],
  holidays: Holiday[],
  weekendDays: number[],
  year: number,
  selectedClassName: string | 'ALL',
  accessibleClassrooms: Classroom[],
  fallbackClassNames: string[] = []
): YearlyReportResult {
  const todayStr = getTodayLocalDateStr();
  const effectiveDatesAllList: string[] = [];
  let totalEffectiveDays = 0;
  let totalHolidays = 0;

  const monthEffectiveDates: Array<{
    month: number;
    datesList: string[];
    dates: Set<string>;
    count: number;
  }> = [];
  for (let m = 1; m <= 12; m++) {
    const info = getEffectiveSchoolDays(year, m, weekendDays, holidays);
    totalEffectiveDays += info.effectiveCount;
    totalHolidays += info.holidayCount;
    const set = new Set(info.effectiveDates);
    for (const d of info.effectiveDates) effectiveDatesAllList.push(d);
    monthEffectiveDates.push({
      month: m,
      datesList: info.effectiveDates,
      dates: set,
      count: info.effectiveCount,
    });
  }
  const effectiveDatesAll = new Set(effectiveDatesAllList);

  const classTeacherLookup = new Map<string, { id: string; teacherName: string }>();
  const allKnownClassNames: string[] = [];
  for (const cls of accessibleClassrooms) {
    classTeacherLookup.set(cls.name, { id: cls.id, teacherName: cls.teacherName || '' });
    if (!allKnownClassNames.includes(cls.name)) allKnownClassNames.push(cls.name);
  }
  for (const name of fallbackClassNames) {
    if (!allKnownClassNames.includes(name)) allKnownClassNames.push(name);
  }

  const targetClassNames =
    selectedClassName === 'ALL'
      ? allKnownClassNames
      : [selectedClassName];

  const dedupedRecords = deduplicateAttendanceRecords(attendanceRecords);
  const recordByStudent = new Map<string, AttendanceRecord[]>();
  for (const rec of dedupedRecords) {
    const list = recordByStudent.get(rec.studentId) || [];
    list.push(rec);
    recordByStudent.set(rec.studentId, list);
  }

  const candidateStudents = students
    .filter((s) => targetClassNames.includes(s.className))
    .sort((a, b) => {
      const classCmp = a.className.localeCompare(b.className, 'id');
      if (classCmp !== 0) return classCmp;
      return a.name.localeCompare(b.name, 'id');
    });

  const includedStudents: Student[] = [];
  const studentStartDates = new Map<string, string>();
  const studentEndDates = new Map<string, string>();
  const studentSummaries: StudentMonthlySummary[] = [];

  for (const stu of candidateStudents) {
    const allRecs = recordByStudent.get(stu.id) || [];
    const registeredDate = resolveStudentStartDate(stu, allRecs);
    const exitDate = resolveStudentEndDate(stu, allRecs);

    const obligationDates = getStudentObligationDates(
      effectiveDatesAllList,
      registeredDate,
      todayStr,
      exitDate
    );
    const hasRecordInYear = allRecs.some(
      (r) =>
        effectiveDatesAll.has(r.date) &&
        (!registeredDate || r.date >= registeredDate) &&
        (!exitDate || r.date <= exitDate)
    );

    if (stu.status !== 'active' && obligationDates.length === 0 && !hasRecordInYear) {
      continue;
    }

    includedStudents.push(stu);
    studentStartDates.set(stu.id, registeredDate);
    studentEndDates.set(stu.id, exitDate);

    const obligationSet = new Set(obligationDates);

    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpa = 0;
    for (const r of allRecs) {
      if (!effectiveDatesAll.has(r.date)) continue;
      if (registeredDate && r.date < registeredDate) continue;
      if (exitDate && r.date > exitDate) continue;
      if (r.status === 'Hadir') hadir++;
      else if (r.status === 'Sakit') sakit++;
      else if (r.status === 'Izin') izin++;
      else if (r.status === 'Alpa') alpa++;
    }
    const recordedInObligation = allRecs.filter((r) => obligationSet.has(r.date)).length;
    const studentEffCount = obligationDates.length;
    const unrecorded = Math.max(0, studentEffCount - recordedInObligation);
    const attendancePercentage =
      studentEffCount > 0
        ? Math.min(100, Math.round((hadir / studentEffCount) * 1000) / 10)
        : 0;
    studentSummaries.push({
      studentId: stu.id,
      studentNumber: stu.studentNumber,
      studentName: stu.name,
      classId: stu.classId || '',
      className: stu.className,
      academicYear: stu.academicYear,
      registeredDate,
      exitDate: exitDate || undefined,
      hadir,
      sakit,
      izin,
      alpa,
      unrecorded,
      effectiveDays: studentEffCount,
      attendancePercentage,
    });
  }

  const studentIdSet = new Set(includedStudents.map((s) => s.id));

  const classSummaries: ClassMonthlySummary[] = targetClassNames.map((clsName) => {
    const classRows = studentSummaries.filter((s) => s.className === clsName);
    const totalStudents = classRows.length;
    const hadir = classRows.reduce((acc, r) => acc + r.hadir, 0);
    const sakit = classRows.reduce((acc, r) => acc + r.sakit, 0);
    const izin = classRows.reduce((acc, r) => acc + r.izin, 0);
    const alpa = classRows.reduce((acc, r) => acc + r.alpa, 0);
    const totalEffectiveStudentDays = classRows.reduce((acc, r) => acc + r.effectiveDays, 0);
    const attendancePercentage =
      totalEffectiveStudentDays > 0
        ? Math.min(100, Math.round((hadir / totalEffectiveStudentDays) * 1000) / 10)
        : 0;
    const meta = classTeacherLookup.get(clsName);
    return {
      classId: meta?.id || '',
      className: clsName,
      teacherName: meta?.teacherName || '-',
      totalStudents,
      hadir,
      sakit,
      izin,
      alpa,
      effectiveDays: totalEffectiveDays,
      totalEffectiveStudentDays,
      attendancePercentage,
    };
  });

  const monthlyBreakdown: MonthlyBreakdownRow[] = monthEffectiveDates.map((mInfo) => {
    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpa = 0;
    for (const rec of dedupedRecords) {
      if (!mInfo.dates.has(rec.date) || !studentIdSet.has(rec.studentId)) continue;
      const startDate = studentStartDates.get(rec.studentId) || '';
      const endDate = studentEndDates.get(rec.studentId) || '';
      if (startDate && rec.date < startDate) continue;
      if (endDate && rec.date > endDate) continue;
      if (rec.status === 'Hadir') hadir++;
      else if (rec.status === 'Sakit') sakit++;
      else if (rec.status === 'Izin') izin++;
      else if (rec.status === 'Alpa') alpa++;
    }
    let maxPossible = 0;
    for (const stu of includedStudents) {
      const startDate = studentStartDates.get(stu.id) || '';
      const endDate = studentEndDates.get(stu.id) || '';
      maxPossible += getStudentObligationDates(
        mInfo.datesList,
        startDate,
        todayStr,
        endDate
      ).length;
    }
    const attendancePercentage =
      maxPossible > 0 ? Math.min(100, Math.round((hadir / maxPossible) * 1000) / 10) : 0;
    return {
      month: mInfo.month,
      monthName: getMonthNameIndonesia(mInfo.month),
      effectiveDays: mInfo.count,
      hadir,
      sakit,
      izin,
      alpa,
      attendancePercentage,
    };
  });

  const totalStudents = studentSummaries.length;
  const totalHadir = studentSummaries.reduce((acc, r) => acc + r.hadir, 0);
  const totalSakit = studentSummaries.reduce((acc, r) => acc + r.sakit, 0);
  const totalIzin = studentSummaries.reduce((acc, r) => acc + r.izin, 0);
  const totalAlpa = studentSummaries.reduce((acc, r) => acc + r.alpa, 0);
  const maxTotalPossible = studentSummaries.reduce((acc, r) => acc + r.effectiveDays, 0);
  const averagePercentage =
    maxTotalPossible > 0
      ? Math.min(100, Math.round((totalHadir / maxTotalPossible) * 1000) / 10)
      : 0;

  return {
    year,
    totalEffectiveDays,
    totalHolidays,
    studentSummaries,
    classSummaries,
    monthlyBreakdown,
    totals: {
      totalStudents,
      hadir: totalHadir,
      sakit: totalSakit,
      izin: totalIzin,
      alpa: totalAlpa,
      effectiveDays: totalEffectiveDays,
      averagePercentage,
    },
  };
}
