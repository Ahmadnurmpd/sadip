import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  FilterX,
  Lock,
  QrCode,
  Search,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { subscribeAttendanceByDate } from '../services/firestoreService';
import { SadipLogo } from './SadipLogo';
import {
  ALL_STATUSES,
  STATUS_META,
  type AttendanceRecord,
  type AttendanceStatus,
  type Classroom,
  type Holiday,
  type School,
  type Student,
  type TeacherRecord,
  type UserProfile,
} from '../types';
import {
  deduplicateAttendanceRecords,
  formatTanggalIndonesia,
  getDateNonSchoolReason,
  getTodayLocalDateStr,
} from '../utils/attendanceLogic';

interface MonitoringViewProps {
  school: School;
  currentUser: UserProfile;
  classrooms: Classroom[];
  accessibleClassNames: string[];
  teachers: TeacherRecord[];
  students: Student[];
  holidays: Holiday[];
}

type StatusFilter = 'ALL' | AttendanceStatus | 'BELUM';
type ClassProgressStatus = 'Belum mulai' | 'Sedang berlangsung' | 'Sudah lengkap';

interface ClassMonitoringRow {
  classId: string;
  className: string;
  teacherName: string;
  totalStudents: number;
  recordedCount: number;
  unrecordedCount: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  attendancePercentage: number;
  progressStatus: ClassProgressStatus;
  studentRows: StudentMonitoringRow[];
}

interface StudentMonitoringRow {
  student: Student;
  className: string;
  teacherName: string;
  record?: AttendanceRecord;
  statusLabel: AttendanceStatus | 'Belum Diabsen';
  recordedTimeStr: string;
  methodLabel: 'QR Code' | 'Manual' | '-';
  recordedByName: string;
  notes: string;
}

function getAttendanceMethodLabel(rec: AttendanceRecord): 'QR Code' | 'Manual' {
  if (rec.method === 'qr') return 'QR Code';
  if (rec.method === 'manual') return 'Manual';
  return /^Scan QR\b/i.test(rec.notes || '') ? 'QR Code' : 'Manual';
}

function formatRecordTime(rec: AttendanceRecord): string {
  const ts = rec.updatedAt || rec.createdAt;
  if (!ts || typeof ts.toDate !== 'function') return '-';
  try {
    return ts.toDate().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '-';
  }
}

export const MonitoringView: React.FC<MonitoringViewProps> = ({
  school,
  currentUser,
  classrooms,
  accessibleClassNames,
  teachers,
  students,
  holidays,
}) => {
  const todayStr = getTodayLocalDateStr();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedClass, setSelectedClass] = useState<string>('ALL');
  const [selectedTeacher, setSelectedTeacher] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [liveRecords, setLiveRecords] = useState<AttendanceRecord[]>([]);
  const [loadingLive, setLoadingLive] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const [detailClassName, setDetailClassName] = useState<string | null>(null);
  const [detailSearch, setDetailSearch] = useState('');

  const hasStudentMonitoringAuthority =
    currentUser.role === 'principal' ||
    currentUser.role === 'school_admin' ||
    currentUser.role === 'teacher';

  const assignedClassIdsKey = (currentUser.assignedClassIds || []).join(',');

  // Real-time Firestore listener scoped strictly to MonitoringView lifecycle & selected date
  useEffect(() => {
    if (!hasStudentMonitoringAuthority || !school.id || !selectedDate) {
      setLiveRecords([]);
      setLoadingLive(false);
      return;
    }

    setLoadingLive(true);
    setSyncError(null);

    const unsubscribe = subscribeAttendanceByDate(
      school.id,
      selectedDate,
      currentUser.role,
      school.adminUid,
      currentUser.email,
      (records) => {
        setLiveRecords(records);
        setLastSyncedAt(new Date());
        setLoadingLive(false);
        setSyncError(null);
      },
      (err) => {
        setSyncError(err.message);
        setLoadingLive(false);
      },
      currentUser.assignedClassIds || []
    );

    return () => {
      unsubscribe();
    };
  }, [
    hasStudentMonitoringAuthority,
    school.id,
    school.adminUid,
    selectedDate,
    currentUser.role,
    currentUser.email,
    assignedClassIdsKey,
  ]);

  const nonSchoolReason = useMemo(
    () => getDateNonSchoolReason(selectedDate, school.weekendDays, holidays),
    [selectedDate, school.weekendDays, holidays]
  );

  const classMetaByName = useMemo(() => {
    const map = new Map<string, Classroom>();
    for (const c of classrooms) {
      map.set(c.name, c);
    }
    return map;
  }, [classrooms]);

  const dedupedRecordsMap = useMemo(() => {
    const deduped = deduplicateAttendanceRecords(liveRecords);
    const map = new Map<string, AttendanceRecord>();
    for (const r of deduped) {
      if (r.date === selectedDate) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [liveRecords, selectedDate]);

  const teacherOptions = useMemo(() => {
    const names = new Set<string>();
    for (const c of classrooms) {
      if (accessibleClassNames.includes(c.name) && c.teacherName?.trim()) {
        names.add(c.teacherName.trim());
      }
    }
    for (const t of teachers) {
      if (t.active && t.role === 'teacher' && t.name.trim()) {
        const hasAccessibleClass =
          t.assignedClassNames.length === 0 ||
          t.assignedClassNames.some((cn) => accessibleClassNames.includes(cn));
        if (hasAccessibleClass) names.add(t.name.trim());
      }
    }
    for (const rec of dedupedRecordsMap.values()) {
      if (rec.recordedByName?.trim()) {
        names.add(rec.recordedByName.trim());
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
  }, [classrooms, teachers, accessibleClassNames, dedupedRecordsMap]);

  const allClassMonitoringRows = useMemo<ClassMonitoringRow[]>(() => {
    const activeStudents = students.filter(
      (s) => s.status === 'active' && accessibleClassNames.includes(s.className)
    );

    return accessibleClassNames.map((clsName) => {
      const meta = classMetaByName.get(clsName);
      const classTeacherName = meta?.teacherName?.trim() || 'Belum ditugaskan';
      const classStudents = activeStudents
        .filter((s) => s.className === clsName)
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));

      let hadir = 0;
      let sakit = 0;
      let izin = 0;
      let alpa = 0;

      const studentRows: StudentMonitoringRow[] = classStudents.map((stu) => {
        const rec = dedupedRecordsMap.get(stu.id);
        if (rec) {
          if (rec.status === 'Hadir') hadir++;
          else if (rec.status === 'Sakit') sakit++;
          else if (rec.status === 'Izin') izin++;
          else if (rec.status === 'Alpa') alpa++;
        }
        return {
          student: stu,
          className: clsName,
          teacherName: classTeacherName,
          record: rec,
          statusLabel: rec ? rec.status : 'Belum Diabsen',
          recordedTimeStr: rec ? formatRecordTime(rec) : '-',
          methodLabel: rec ? getAttendanceMethodLabel(rec) : '-',
          recordedByName: rec ? rec.recordedByName || '-' : '-',
          notes: rec?.notes || '',
        };
      });

      const totalStudents = classStudents.length;
      const recordedCount = hadir + sakit + izin + alpa;
      const unrecordedCount = Math.max(0, totalStudents - recordedCount);
      const attendancePercentage =
        totalStudents > 0 ? Math.round((hadir / totalStudents) * 1000) / 10 : 0;

      let progressStatus: ClassProgressStatus = 'Belum mulai';
      if (totalStudents > 0 && unrecordedCount === 0) {
        progressStatus = 'Sudah lengkap';
      } else if (recordedCount > 0) {
        progressStatus = 'Sedang berlangsung';
      }

      return {
        classId: meta?.id || '',
        className: clsName,
        teacherName: classTeacherName,
        totalStudents,
        recordedCount,
        unrecordedCount,
        hadir,
        sakit,
        izin,
        alpa,
        attendancePercentage,
        progressStatus,
        studentRows,
      };
    });
  }, [students, accessibleClassNames, classMetaByName, dedupedRecordsMap]);

  const filteredClassRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allClassMonitoringRows.filter((row) => {
      if (selectedClass !== 'ALL' && row.className !== selectedClass) {
        return false;
      }
      if (selectedTeacher !== 'ALL') {
        const matchesClassTeacher =
          row.teacherName.toLowerCase() === selectedTeacher.toLowerCase();
        const matchesRecorder = row.studentRows.some(
          (sr) => sr.recordedByName.toLowerCase() === selectedTeacher.toLowerCase()
        );
        if (!matchesClassTeacher && !matchesRecorder) return false;
      }
      if (selectedStatus !== 'ALL') {
        const hasMatchingStatus = row.studentRows.some((sr) =>
          selectedStatus === 'BELUM'
            ? sr.statusLabel === 'Belum Diabsen'
            : sr.statusLabel === selectedStatus
        );
        if (!hasMatchingStatus) return false;
      }
      if (q) {
        const matchesClass =
          row.className.toLowerCase().includes(q) || row.teacherName.toLowerCase().includes(q);
        const matchesStudent = row.studentRows.some(
          (sr) =>
            sr.student.name.toLowerCase().includes(q) ||
            sr.student.studentNumber.toLowerCase().includes(q)
        );
        if (!matchesClass && !matchesStudent) return false;
      }
      return true;
    });
  }, [allClassMonitoringRows, selectedClass, selectedTeacher, selectedStatus, searchQuery]);

  // Overall KPI metrics (reflects class & teacher scope; always shows complete picture of monitored scope)
  const kpiScopeRows = useMemo(() => {
    return allClassMonitoringRows.filter((row) => {
      if (selectedClass !== 'ALL' && row.className !== selectedClass) return false;
      if (selectedTeacher !== 'ALL') {
        const matchesClassTeacher =
          row.teacherName.toLowerCase() === selectedTeacher.toLowerCase();
        const matchesRecorder = row.studentRows.some(
          (sr) => sr.recordedByName.toLowerCase() === selectedTeacher.toLowerCase()
        );
        if (!matchesClassTeacher && !matchesRecorder) return false;
      }
      return true;
    });
  }, [allClassMonitoringRows, selectedClass, selectedTeacher]);

  const schoolSummary = useMemo(() => {
    const totalStudents = kpiScopeRows.reduce((acc, r) => acc + r.totalStudents, 0);
    const hadir = kpiScopeRows.reduce((acc, r) => acc + r.hadir, 0);
    const sakit = kpiScopeRows.reduce((acc, r) => acc + r.sakit, 0);
    const izin = kpiScopeRows.reduce((acc, r) => acc + r.izin, 0);
    const alpa = kpiScopeRows.reduce((acc, r) => acc + r.alpa, 0);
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
      recordedCount,
      belumDiabsen,
      attendancePercentage,
    };
  }, [kpiScopeRows]);

  // Real-time class notification groups
  const notificationAlerts = useMemo(() => {
    const notStarted = allClassMonitoringRows.filter(
      (r) => r.totalStudents > 0 && r.progressStatus === 'Belum mulai'
    );
    const inProgress = allClassMonitoringRows.filter(
      (r) => r.progressStatus === 'Sedang berlangsung'
    );
    const completed = allClassMonitoringRows.filter(
      (r) => r.totalStudents > 0 && r.progressStatus === 'Sudah lengkap'
    );
    return { notStarted, inProgress, completed };
  }, [allClassMonitoringRows]);

  const unrecordedStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: StudentMonitoringRow[] = [];
    for (const row of kpiScopeRows) {
      for (const sr of row.studentRows) {
        if (sr.statusLabel !== 'Belum Diabsen') continue;
        if (
          q &&
          !sr.student.name.toLowerCase().includes(q) &&
          !sr.student.studentNumber.toLowerCase().includes(q) &&
          !sr.className.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push(sr);
      }
    }
    return list;
  }, [kpiScopeRows, searchQuery]);

  const statusFilteredStudents = useMemo(() => {
    if (selectedStatus === 'ALL') return [];
    const q = searchQuery.trim().toLowerCase();
    const list: StudentMonitoringRow[] = [];
    for (const row of kpiScopeRows) {
      for (const sr of row.studentRows) {
        const matchStatus =
          selectedStatus === 'BELUM'
            ? sr.statusLabel === 'Belum Diabsen'
            : sr.statusLabel === selectedStatus;
        if (!matchStatus) continue;
        if (
          selectedTeacher !== 'ALL' &&
          sr.teacherName.toLowerCase() !== selectedTeacher.toLowerCase() &&
          sr.recordedByName.toLowerCase() !== selectedTeacher.toLowerCase()
        ) {
          continue;
        }
        if (
          q &&
          !sr.student.name.toLowerCase().includes(q) &&
          !sr.student.studentNumber.toLowerCase().includes(q) &&
          !sr.className.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push(sr);
      }
    }
    return list;
  }, [kpiScopeRows, selectedStatus, selectedTeacher, searchQuery]);

  const activeDetailClass = useMemo(() => {
    if (!detailClassName) return null;
    return allClassMonitoringRows.find((r) => r.className === detailClassName) || null;
  }, [detailClassName, allClassMonitoringRows]);

  const activeDetailStudents = useMemo(() => {
    if (!activeDetailClass) return [];
    const q = detailSearch.trim().toLowerCase();
    return activeDetailClass.studentRows.filter((sr) => {
      if (selectedStatus !== 'ALL') {
        const matchStatus =
          selectedStatus === 'BELUM'
            ? sr.statusLabel === 'Belum Diabsen'
            : sr.statusLabel === selectedStatus;
        if (!matchStatus) return false;
      }
      if (!q) return true;
      return (
        sr.student.name.toLowerCase().includes(q) ||
        sr.student.studentNumber.toLowerCase().includes(q) ||
        sr.recordedByName.toLowerCase().includes(q)
      );
    });
  }, [activeDetailClass, detailSearch, selectedStatus]);

  const hasActiveFilters =
    selectedClass !== 'ALL' ||
    selectedTeacher !== 'ALL' ||
    selectedStatus !== 'ALL' ||
    searchQuery.trim() !== '' ||
    selectedDate !== todayStr;

  const resetFilters = () => {
    setSelectedDate(todayStr);
    setSelectedClass('ALL');
    setSelectedTeacher('ALL');
    setSelectedStatus('ALL');
    setSearchQuery('');
  };

  if (!hasStudentMonitoringAuthority) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-2xl mx-auto text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Akses Data Pribadi Siswa Dibatasi
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Akun Super Admin platform tidak otomatis memperoleh akses ke data pribadi dan absensi harian siswa di sekolah tanpa kewenangan resmi dari sekolah terkait. Data pribadi siswa hanya dapat diakses oleh Kepala Sekolah, Admin Sekolah, atau Guru kelas yang bersangkutan.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-sky-50/90 via-white to-emerald-50/85 border border-sky-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <SadipLogo className="w-11 h-11 sm:w-12 sm:h-12" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-700 truncate">
              SADIP · Sistem Absensi Digital Praktis · {school.name} · {formatTanggalIndonesia(selectedDate)}
              {currentUser.role === 'teacher' ? ' · Kelas yang Diampu' : ' · Seluruh Kelas Sekolah'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-0.5">
              Monitoring Absensi Real-Time
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50/80 border border-emerald-200 rounded-xl px-3.5 py-2 shrink-0 self-start sm:self-auto tabular-nums">
          <Activity className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            {loadingLive
              ? 'Menyinkronkan...'
              : lastSyncedAt
                ? `Sinkron langsung · ${lastSyncedAt.toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}`
                : 'Listener real-time aktif'}
          </span>
        </div>
      </div>

      {syncError && (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl px-4 py-3 flex items-start gap-2.5 text-sm text-orange-900">
          <AlertTriangle className="w-4.5 h-4.5 text-orange-600 shrink-0 mt-0.5" />
          <span>{syncError}</span>
        </div>
      )}

      {nonSchoolReason && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-start gap-2.5 text-sm text-amber-900">
          <CalendarDays className="w-4.5 h-4.5 text-amber-600 shrink-0 mt-0.5" />
          <span>
            <span className="font-semibold">Hari Non-Efektif:</span> {nonSchoolReason}. Guru tidak diwajibkan mengisi absensi pada tanggal libur.
          </span>
        </div>
      )}

      {/* Real-time Notification Indicators (Requirement 6) */}
      <section aria-label="Notifikasi status absensi kelas" className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div
          className={`rounded-2xl border p-4 space-y-2 ${
            notificationAlerts.notStarted.length > 0
              ? 'bg-orange-50 border-orange-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                notificationAlerts.notStarted.length > 0 ? 'text-orange-800' : 'text-slate-600'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Guru Belum Mulai Absensi</span>
            </span>
            <span className="font-display text-lg font-bold text-slate-900 tabular-nums">
              {notificationAlerts.notStarted.length} kelas
            </span>
          </div>
          {notificationAlerts.notStarted.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {notificationAlerts.notStarted.map((c) => (
                <button
                  key={c.className}
                  type="button"
                  onClick={() => {
                    setDetailSearch('');
                    setDetailClassName(c.className);
                  }}
                  className="text-[11px] font-semibold text-orange-900 bg-white/80 hover:bg-white border border-orange-200 rounded-lg px-2 py-1 transition-colors cursor-pointer"
                >
                  {c.className} ({c.totalStudents} siswa)
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">Semua kelas sudah memulai pencatatan.</p>
          )}
        </div>

        <div
          className={`rounded-2xl border p-4 space-y-2 ${
            notificationAlerts.inProgress.length > 0
              ? 'bg-amber-50 border-amber-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                notificationAlerts.inProgress.length > 0 ? 'text-amber-900' : 'text-slate-600'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>Masih Ada Siswa Belum Diabsen</span>
            </span>
            <span className="font-display text-lg font-bold text-slate-900 tabular-nums">
              {notificationAlerts.inProgress.length} kelas
            </span>
          </div>
          {notificationAlerts.inProgress.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {notificationAlerts.inProgress.map((c) => (
                <button
                  key={c.className}
                  type="button"
                  onClick={() => {
                    setDetailSearch('');
                    setDetailClassName(c.className);
                  }}
                  className="text-[11px] font-semibold text-amber-950 bg-white/80 hover:bg-white border border-amber-200 rounded-lg px-2 py-1 transition-colors cursor-pointer tabular-nums"
                >
                  {c.className}: sisa {c.unrecordedCount}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">Tidak ada kelas yang tertunda di tengah jalan.</p>
          )}
        </div>

        <div
          className={`rounded-2xl border p-4 space-y-2 ${
            notificationAlerts.completed.length > 0 &&
            notificationAlerts.notStarted.length === 0 &&
            notificationAlerts.inProgress.length === 0
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>Absensi Kelas Sudah Lengkap</span>
            </span>
            <span className="font-display text-lg font-bold text-emerald-700 tabular-nums">
              {notificationAlerts.completed.length} kelas
            </span>
          </div>
          {notificationAlerts.completed.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {notificationAlerts.completed.map((c) => (
                <button
                  key={c.className}
                  type="button"
                  onClick={() => {
                    setDetailSearch('');
                    setDetailClassName(c.className);
                  }}
                  className="text-[11px] font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg px-2 py-1 transition-colors cursor-pointer"
                >
                  {c.className} (100%)
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">Belum ada kelas yang selesai 100% pada tanggal ini.</p>
          )}
        </div>
      </section>

      {/* School-Wide Real-Time KPI Cards */}
      <section aria-label="Ringkasan monitoring sekolah" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="bg-gradient-to-br from-blue-50/90 to-white border border-blue-200/90 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-blue-700">Total Siswa</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-blue-950 tabular-nums">
            {schoolSummary.totalStudents}
          </p>
          <p className="text-[11px] text-blue-700/80 tabular-nums">
            {schoolSummary.recordedCount} sudah diabsen
          </p>
        </div>

        <div className="bg-gradient-to-br from-emerald-50/90 to-white border border-emerald-200/90 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-emerald-700">Hadir</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-emerald-700 tabular-nums">
            {schoolSummary.hadir}
          </p>
          <p className="text-[11px] text-emerald-700/80">Tercatat hadir</p>
        </div>

        <div className="bg-gradient-to-br from-amber-50/95 to-white border border-amber-200/90 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-amber-700">Izin</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-amber-700 tabular-nums">
            {schoolSummary.izin}
          </p>
          <p className="text-[11px] text-amber-700/80">Keterangan izin</p>
        </div>

        <div className="bg-gradient-to-br from-sky-50/95 to-white border border-sky-200/90 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-sky-700">Sakit</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-sky-700 tabular-nums">
            {schoolSummary.sakit}
          </p>
          <p className="text-[11px] text-sky-700/80">Izin sakit</p>
        </div>

        <div className="bg-gradient-to-br from-rose-50/90 to-white border border-rose-200/90 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-rose-700">Alpa</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-rose-700 tabular-nums">
            {schoolSummary.alpa}
          </p>
          <p className="text-[11px] text-rose-700/80">Tanpa keterangan</p>
        </div>

        <div className="bg-gradient-to-br from-slate-100/80 to-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-slate-700">Belum Diabsen</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
            {schoolSummary.belumDiabsen}
          </p>
          <p className="text-[11px] text-slate-500">Bukan Alpa otomatis</p>
        </div>

        <div className="bg-gradient-to-br from-violet-50/90 to-white border border-violet-200/90 rounded-2xl p-4 space-y-1 col-span-2 sm:col-span-2 lg:col-span-1">
          <p className="text-xs font-semibold text-violet-700">Kehadiran Hari Ini</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-violet-800 tabular-nums">
            {schoolSummary.attendancePercentage.toFixed(1)}%
          </p>
          <p className="text-[11px] text-violet-700/80 tabular-nums">
            {schoolSummary.hadir}/{schoolSummary.totalStudents} siswa
          </p>
        </div>
      </section>

      {/* Filters Toolbar (Requirement 7) */}
      <section aria-label="Filter monitoring" className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal
            </label>
            <input
              type="date"
              value={selectedDate}
              max={todayStr}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Kelas
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="ALL">Semua Kelas ({accessibleClassNames.length})</option>
              {accessibleClassNames.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Guru
            </label>
            <select
              value={selectedTeacher}
              onChange={(e) => setSelectedTeacher(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="ALL">Semua Guru</option>
              {teacherOptions.map((tName) => (
                <option key={tName} value={tName}>
                  {tName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Status Kehadiran
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as StatusFilter)}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="ALL">Semua Status</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
              <option value="BELUM">Belum Diabsen</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cari Kelas / Siswa
            </label>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Nama siswa / kelas..."
                  className="w-full min-h-[40px] pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  title="Reset filter"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  <FilterX className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Monitoring Setiap Kelas (Requirement 2) */}
      <section aria-label="Monitoring setiap kelas" className="bg-white border border-sky-200/80 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-sky-100 bg-gradient-to-r from-sky-50/75 via-white to-emerald-50/75 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Monitoring Setiap Kelas
            </h2>
            <p className="text-xs text-slate-600">
              Klik baris kelas atau tombol Detail untuk memantau status, jam pencatatan, metode (Manual/QR Code), dan guru pencatat tiap siswa.
            </p>
          </div>
          <span className="text-xs font-semibold text-sky-800 bg-sky-100/70 border border-sky-200 rounded-lg px-2.5 py-1 tabular-nums whitespace-nowrap">
            {filteredClassRows.length} kelas ditampilkan
          </span>
        </div>

        {filteredClassRows.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Users className="w-9 h-9 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-900">Tidak Ada Kelas Sesuai Filter</p>
            <p className="text-xs text-slate-500">
              Ubah filter kelas, guru, atau status kehadiran untuk melihat daftar kelas.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gradient-to-r from-sky-600 to-emerald-600 text-white text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-3.5 px-4">Nama Kelas</th>
                    <th className="py-3.5 px-4">Guru Kelas</th>
                    <th className="py-3.5 px-3 text-right">Total</th>
                    <th className="py-3.5 px-3 text-right">Sudah</th>
                    <th className="py-3.5 px-3 text-right">Belum</th>
                    <th className="py-3.5 px-3 text-right text-emerald-100">Hadir</th>
                    <th className="py-3.5 px-3 text-right text-sky-100">Sakit</th>
                    <th className="py-3.5 px-3 text-right text-amber-200">Izin</th>
                    <th className="py-3.5 px-3 text-right text-rose-200">Alpa</th>
                    <th className="py-3.5 px-4">Status Kelas</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100 text-xs tabular-nums">
                  {filteredClassRows.map((row) => {
                    const statusStyle =
                      row.progressStatus === 'Sudah lengkap'
                        ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                        : row.progressStatus === 'Sedang berlangsung'
                          ? 'text-amber-800 bg-amber-50 border-amber-200'
                          : 'text-orange-700 bg-orange-50 border-orange-200';
                    return (
                      <tr
                        key={row.className}
                        onClick={() => {
                          setDetailSearch('');
                          setDetailClassName(row.className);
                        }}
                        className="odd:bg-white even:bg-sky-50/40 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                          {row.className}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{row.teacherName}</td>
                        <td className="py-3.5 px-3 text-right font-semibold text-slate-900">
                          {row.totalStudents}
                        </td>
                        <td className="py-3.5 px-3 text-right font-semibold text-slate-800">
                          {row.recordedCount}
                        </td>
                        <td className="py-3.5 px-3 text-right font-semibold text-slate-700">
                          {row.unrecordedCount}
                        </td>
                        <td className="py-3.5 px-3 text-right font-bold text-emerald-700">
                          {row.hadir}
                        </td>
                        <td className="py-3.5 px-3 text-right font-bold text-sky-700">
                          {row.sakit}
                        </td>
                        <td className="py-3.5 px-3 text-right font-bold text-amber-700">
                          {row.izin}
                        </td>
                        <td className="py-3.5 px-3 text-right font-bold text-rose-700">
                          {row.alpa}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${statusStyle}`}
                          >
                            {row.progressStatus === 'Sudah lengkap' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : row.progressStatus === 'Sedang berlangsung' ? (
                              <Clock className="w-3.5 h-3.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            <span>{row.progressStatus}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailSearch('');
                              setDetailClassName(row.className);
                            }}
                            className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50/70 hover:bg-sky-100 text-xs font-semibold text-sky-800 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-sky-600" />
                            <span>Detail</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-sky-100">
              {filteredClassRows.map((row) => {
                const statusStyle =
                  row.progressStatus === 'Sudah lengkap'
                    ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                    : row.progressStatus === 'Sedang berlangsung'
                      ? 'text-amber-800 bg-amber-50 border-amber-200'
                      : 'text-orange-700 bg-orange-50 border-orange-200';
                return (
                  <div key={row.className} className="p-4 space-y-3 tabular-nums odd:bg-white even:bg-sky-50/35">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-display text-base font-bold text-slate-900 truncate">
                          {row.className}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {row.teacherName} · {row.recordedCount}/{row.totalStudents} sudah diabsen
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold shrink-0 ${statusStyle}`}
                      >
                        {row.progressStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
                      <div className="bg-emerald-50 border border-emerald-200/70 text-emerald-800 rounded-lg py-1.5">
                        <div className="font-bold">{row.hadir}</div>
                        <div>H</div>
                      </div>
                      <div className="bg-amber-50 border border-amber-200/70 text-amber-800 rounded-lg py-1.5">
                        <div className="font-bold">{row.izin}</div>
                        <div>I</div>
                      </div>
                      <div className="bg-sky-50 border border-sky-200/70 text-sky-800 rounded-lg py-1.5">
                        <div className="font-bold">{row.sakit}</div>
                        <div>S</div>
                      </div>
                      <div className="bg-rose-50 border border-rose-200/70 text-rose-800 rounded-lg py-1.5">
                        <div className="font-bold">{row.alpa}</div>
                        <div>A</div>
                      </div>
                      <div className="bg-slate-100 border border-slate-200 text-slate-700 rounded-lg py-1.5">
                        <div className="font-bold">{row.unrecordedCount}</div>
                        <div>Belum</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setDetailSearch('');
                        setDetailClassName(row.className);
                      }}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50/70 text-xs font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-sky-600" />
                      <span>Lihat Detail Siswa</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Filtered Student Status List (shown whenever Status filter != ALL) */}
      {selectedStatus !== 'ALL' && (
        <section aria-label="Siswa sesuai filter status" className="bg-white border border-sky-200/80 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-sky-100 bg-sky-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Daftar Siswa Status: {selectedStatus === 'BELUM' ? 'Belum Diabsen' : selectedStatus}
              </h2>
              <p className="text-xs text-slate-500">
                Menampilkan rincian siswa yang sesuai filter tanggal, kelas, guru, dan status kehadiran.
              </p>
            </div>
            <span className="text-xs font-semibold text-sky-800 bg-white border border-sky-200 rounded-lg px-2.5 py-1 tabular-nums">
              {statusFilteredStudents.length} siswa
            </span>
          </div>

          {statusFilteredStudents.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Tidak ada siswa dengan status{' '}
              <strong>{selectedStatus === 'BELUM' ? 'Belum Diabsen' : selectedStatus}</strong> pada filter yang dipilih.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-sky-600 text-white text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-3 px-4">Nama Siswa</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Jam Catat</th>
                    <th className="py-3 px-4">Metode</th>
                    <th className="py-3 px-4">Guru Pencatat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100 text-xs tabular-nums">
                  {statusFilteredStudents.map((sr) => (
                    <tr key={sr.student.id} className="odd:bg-white even:bg-sky-50/45 hover:bg-sky-100/50 transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{sr.student.name}</p>
                        <p className="text-[11px] text-slate-500">NIS {sr.student.studentNumber}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-medium">{sr.className}</td>
                      <td className="py-3 px-4 font-semibold">
                        {sr.record ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md ${STATUS_META[sr.record.status].softBg} ${STATUS_META[sr.record.status].softText}`}
                          >
                            {sr.record.status}
                          </span>
                        ) : (
                          <span className="text-slate-600">Belum Diabsen</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">{sr.recordedTimeStr}</td>
                      <td className="py-3 px-4 text-slate-700">{sr.methodLabel}</td>
                      <td className="py-3 px-4 text-slate-700">{sr.recordedByName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Dedicated Unrecorded Students List (Requirement 5) */}
      <section aria-label="Daftar siswa belum diabsen" className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 bg-gradient-to-r from-slate-700 to-sky-700 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <UserMinus className="w-4.5 h-4.5 text-sky-200" />
              <span>Daftar Siswa Belum Diabsen ({formatTanggalIndonesia(selectedDate)})</span>
            </h2>
            <p className="text-xs text-sky-100 mt-0.5">
              Siswa di bawah ini belum memiliki catatan kehadiran. Sistem tidak pernah menganggap siswa yang belum diabsen sebagai Alpa secara otomatis.
            </p>
          </div>
          <span className="text-xs font-bold text-white bg-white/15 border border-white/25 rounded-lg px-2.5 py-1 tabular-nums self-start sm:self-auto whitespace-nowrap">
            {unrecordedStudents.length} siswa belum diabsen
          </span>
        </div>

        {unrecordedStudents.length === 0 ? (
          <div className="p-8 text-center space-y-1.5">
            <UserCheck className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold text-slate-900">
              Seluruh Siswa Sudah Tercatat Kehadirannya
            </p>
            <p className="text-xs text-slate-500">
              Tidak ada siswa yang belum diabsen pada tanggal dan cakupan filter ini.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/80 max-h-[360px] overflow-y-auto">
            {unrecordedStudents.map((sr, idx) => (
              <div
                key={sr.student.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 odd:bg-white even:bg-sky-50/35 hover:bg-sky-100/45 transition-colors text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-slate-400 tabular-nums w-6 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{sr.student.name}</p>
                    <p className="text-[11px] text-slate-500 truncate tabular-nums">
                      NIS {sr.student.studentNumber} · Kelas {sr.className} · Guru: {sr.teacherName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDetailSearch('');
                    setDetailClassName(sr.className);
                  }}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50/70 text-xs font-semibold text-sky-800 hover:bg-sky-100 self-start sm:self-auto shrink-0 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-sky-600" />
                  <span>Buka Kelas</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Class Detail Drill-Down Modal (Requirement 3: Monitoring Siswa) */}
      {activeDetailClass && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Monitoring siswa kelas ${activeDetailClass.className}`}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-teal-100 bg-gradient-to-r from-sky-50/80 via-white to-emerald-50/80 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium text-teal-700 truncate tabular-nums">
                  {formatTanggalIndonesia(selectedDate)} · Guru Kelas: {activeDetailClass.teacherName} ·{' '}
                  {activeDetailClass.recordedCount}/{activeDetailClass.totalStudents} sudah diabsen
                </p>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate">
                  Monitoring Siswa · Kelas {activeDetailClass.className}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailClassName(null)}
                aria-label="Tutup detail kelas"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary Strip & Search */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums">
                <span className="text-emerald-700">Hadir: {activeDetailClass.hadir}</span>
                <span className="text-amber-700">Izin: {activeDetailClass.izin}</span>
                <span className="text-sky-700">Sakit: {activeDetailClass.sakit}</span>
                <span className="text-rose-700">Alpa: {activeDetailClass.alpa}</span>
                <span className="text-slate-600">
                  Belum Diabsen: {activeDetailClass.unrecordedCount}
                </span>
              </div>

              <div className="relative sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={detailSearch}
                  onChange={(e) => setDetailSearch(e.target.value)}
                  placeholder="Cari nama siswa / guru pencatat..."
                  className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            </div>

            {/* Student Rows */}
            <div className="flex-1 overflow-y-auto">
              {activeDetailStudents.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Tidak ada siswa di kelas ini yang cocok dengan pencarian atau filter status.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-teal-700 text-white text-[11px] font-bold uppercase tracking-wider">
                        <th className="py-3 px-4 w-12">No</th>
                        <th className="py-3 px-4">Nama Siswa</th>
                        <th className="py-3 px-4">Status Kehadiran</th>
                        <th className="py-3 px-4">Jam Pencatatan</th>
                        <th className="py-3 px-4">Metode</th>
                        <th className="py-3 px-4">Guru Pencatat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-teal-100 text-xs tabular-nums">
                      {activeDetailStudents.map((sr, idx) => (
                        <tr key={sr.student.id} className="odd:bg-white even:bg-teal-50/40 hover:bg-teal-100/45 transition-colors">
                          <td className="py-3 px-4 font-mono text-slate-400">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{sr.student.name}</p>
                            <p className="text-[11px] text-slate-500">
                              NIS {sr.student.studentNumber}
                              {sr.notes ? ` · ${sr.notes}` : ''}
                            </p>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {sr.record ? (
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold ${STATUS_META[sr.record.status].softBg} ${STATUS_META[sr.record.status].softText}`}
                              >
                                {sr.record.status}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-600">
                                Belum Diabsen
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                            {sr.recordedTimeStr}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {sr.methodLabel === 'QR Code' ? (
                              <span className="inline-flex items-center gap-1 text-sky-700 font-semibold">
                                <QrCode className="w-3.5 h-3.5" />
                                <span>QR Code</span>
                              </span>
                            ) : sr.methodLabel === 'Manual' ? (
                              <span className="text-slate-700 font-medium">Manual</span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-700">{sr.recordedByName}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                Pembaruan dari guru langsung muncul di sini secara real-time.
              </span>
              <button
                type="button"
                onClick={() => setDetailClassName(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
