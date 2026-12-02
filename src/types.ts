import type { Timestamp } from 'firebase/firestore';

export type ClassName = string;

export const SUPER_ADMIN_EMAIL = 'scherzocerry@gmail.com';

export const DEFAULT_STARTER_CLASSES: Array<{ name: string; colorKey: ClassColorKey }> = [
  { name: 'K1 Rose', colorKey: 'emerald' },
  { name: 'K2 Rose', colorKey: 'sky' },
  { name: 'K1 Orchid', colorKey: 'amber' },
  { name: 'K2 Orchid', colorKey: 'orange' },
];

export type ClassColorKey = 'emerald' | 'sky' | 'amber' | 'orange';

export const CLASS_COLOR_OPTIONS: Array<{
  key: ClassColorKey;
  label: string;
  bg: string;
  text: string;
  border: string;
  bar: string;
}> = [
  {
    key: 'emerald',
    label: 'Hijau Mint',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    bar: 'bg-emerald-500',
  },
  {
    key: 'sky',
    label: 'Biru Langit',
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-200',
    bar: 'bg-sky-500',
  },
  {
    key: 'amber',
    label: 'Kuning Cerah',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    bar: 'bg-amber-500',
  },
  {
    key: 'orange',
    label: 'Oranye Hangat',
    bg: 'bg-orange-50',
    text: 'text-orange-800',
    border: 'border-orange-200',
    bar: 'bg-orange-500',
  },
];

export function getClassPalette(colorKey?: string, fallbackIndex = 0) {
  const byKey = CLASS_COLOR_OPTIONS.find((c) => c.key === colorKey);
  if (byKey) return byKey;
  return CLASS_COLOR_OPTIONS[Math.abs(fallbackIndex) % CLASS_COLOR_OPTIONS.length];
}

export type AttendanceStatus = 'Hadir' | 'Sakit' | 'Izin' | 'Alpa';

export const ALL_STATUSES: AttendanceStatus[] = ['Hadir', 'Sakit', 'Izin', 'Alpa'];

export type UserRole = 'super_admin' | 'school_admin' | 'principal' | 'teacher';

export type StaffRole = 'principal' | 'teacher';

export type HolidayType =
  | 'Libur Nasional'
  | 'Libur Semester'
  | 'Libur Khusus Sekolah'
  | 'Libur Kegiatan Tertentu'
  | 'Cuti Bersama'
  | 'Libur Sekolah';

export const HOLIDAY_TYPES: HolidayType[] = [
  'Libur Nasional',
  'Libur Semester',
  'Libur Khusus Sekolah',
  'Libur Kegiatan Tertentu',
  'Cuti Bersama',
];

export function getRoleLabelIndonesia(role: UserRole): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'school_admin':
      return 'Admin Sekolah';
    case 'principal':
      return 'Kepala Sekolah';
    case 'teacher':
      return 'Guru Kelas';
    default:
      return 'Pengguna';
  }
}

export const STATUS_META: Record<
  AttendanceStatus,
  {
    label: string;
    activeBg: string;
    activeText: string;
    activeBorder: string;
    softBg: string;
    softText: string;
    hex: string;
  }
> = {
  Hadir: {
    label: 'Hadir',
    activeBg: 'bg-emerald-600',
    activeText: 'text-white',
    activeBorder: 'border-emerald-600',
    softBg: 'bg-emerald-50',
    softText: 'text-emerald-700',
    hex: '#16A34A',
  },
  Sakit: {
    label: 'Sakit',
    activeBg: 'bg-sky-500',
    activeText: 'text-white',
    activeBorder: 'border-sky-500',
    softBg: 'bg-sky-50',
    softText: 'text-sky-700',
    hex: '#0EA5E9',
  },
  Izin: {
    label: 'Izin',
    activeBg: 'bg-amber-400',
    activeText: 'text-slate-950',
    activeBorder: 'border-amber-500',
    softBg: 'bg-amber-50',
    softText: 'text-amber-800',
    hex: '#EAB308',
  },
  Alpa: {
    label: 'Alpa',
    activeBg: 'bg-rose-500',
    activeText: 'text-white',
    activeBorder: 'border-rose-500',
    softBg: 'bg-rose-50',
    softText: 'text-rose-700',
    hex: '#F43F5E',
  },
};

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  schoolId: string;
  schoolName: string;
  adminUid: string;
  inviteId: string;
  teacherId: string;
  managerEmails: string[];
  role: UserRole;
  assignedClassIds: string[];
  assignedClasses: string[];
  canEditPastAttendance: boolean;
  canCreateClass: boolean;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type SchoolLevel = 'TK' | 'PAUD' | 'KB' | 'RA';

export const SCHOOL_LEVELS: SchoolLevel[] = ['TK', 'PAUD', 'KB', 'RA'];

export type SchoolRegistrationStatus = 'pending' | 'approved' | 'rejected';

export interface School {
  id: string;
  name: string;
  level?: SchoolLevel;
  principalName: string;
  adminName?: string;
  whatsapp?: string;
  npsn: string;
  address: string;
  academicYear: string;
  logoDataUrl: string;
  adminUid: string;
  allowTeacherCreateClass: boolean;
  weekendDays: number[];
  managerEmails: string[];
  memberEmails: string[];
  status: 'active' | 'suspended';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SchoolRegistration {
  id: string;
  schoolName: string;
  level: SchoolLevel;
  address: string;
  principalName: string;
  adminName: string;
  adminEmail: string;
  whatsapp: string;
  applicantUid: string;
  status: SchoolRegistrationStatus;
  rejectionReason: string;
  schoolId: string;
  reviewedByUid: string;
  reviewedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Classroom {
  id: string;
  schoolId: string;
  adminUid: string;
  managerEmails: string[];
  name: string;
  academicYear: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string;
  teacherEmails: string[];
  createdByUid: string;
  createdByEmail: string;
  colorKey: ClassColorKey;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TeacherRecord {
  id: string;
  schoolId: string;
  adminUid: string;
  managerEmails: string[];
  name: string;
  nip: string;
  phone: string;
  email: string;
  role: StaffRole;
  linkedUid: string;
  assignedClassIds: string[];
  assignedClassNames: string[];
  canEditPastAttendance: boolean;
  canCreateClass: boolean;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TeacherInvitation {
  id: string;
  schoolId: string;
  schoolName: string;
  adminUid: string;
  managerEmails: string[];
  teacherId: string;
  email: string;
  teacherName: string;
  role: 'school_admin' | 'principal' | 'teacher';
  assignedClassIds: string[];
  assignedClasses: string[];
  canEditPastAttendance: boolean;
  canCreateClass: boolean;
  status: 'pending' | 'accepted' | 'revoked';
  acceptedByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Student {
  id: string;
  schoolId: string;
  adminUid: string;
  managerEmails: string[];
  teacherEmails: string[];
  name: string;
  studentNumber: string;
  classId: string;
  className: string;
  academicYear: string;
  parentName: string;
  status: 'active' | 'inactive';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string; // YYYY-MM-DD_studentId
  schoolId: string;
  adminUid: string;
  managerEmails: string[];
  teacherEmails: string[];
  studentId: string;
  studentName: string;
  studentNumber: string;
  classId: string;
  className: string;
  academicYear: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  notes: string;
  method?: 'manual' | 'qr';
  recordedByUid: string;
  recordedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AcademicYearRecord {
  id: string;
  schoolId: string;
  adminUid: string;
  managerEmails: string[];
  memberEmails: string[];
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Holiday {
  id: string; // schoolId_YYYY-MM-DD
  schoolId: string;
  adminUid: string;
  managerEmails: string[];
  memberEmails: string[];
  date: string; // YYYY-MM-DD
  name: string;
  type: HolidayType;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface QrToken {
  id: string;
  schoolId: string;
  adminUid: string;
  managerEmails: string[];
  teacherEmails: string[];
  classId: string;
  studentId: string;
  tokenHash: string;
  purpose: 'student_checkin' | 'class_session';
  expiresAt?: Timestamp;
  used: boolean;
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface EffectiveDaysResult {
  effectiveDates: string[];
  effectiveCount: number;
  totalCalendarDays: number;
  weekendCount: number;
  holidayCount: number;
  holidaysInMonth: Holiday[];
}

export interface StudentMonthlySummary {
  studentId: string;
  studentNumber: string;
  studentName: string;
  classId: string;
  className: string;
  academicYear: string;
  registeredDate?: string;
  exitDate?: string;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  unrecorded: number;
  effectiveDays: number;
  attendancePercentage: number;
}

export interface ClassMonthlySummary {
  classId: string;
  className: string;
  teacherName: string;
  totalStudents: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  effectiveDays: number;
  totalEffectiveStudentDays?: number;
  attendancePercentage: number;
}

export interface DailyTrendPoint {
  date: string;
  dayNumber: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  totalRecorded: number;
}

export interface SchoolJoinRequest {
  id: string;
  schoolId: string;
  schoolName: string;
  adminUid: string;
  managerEmails: string[];
  uid: string;
  email: string;
  displayName: string;
  nip: string;
  phone: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByUid: string;
  reviewedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AppView =
  | 'super_admin'
  | 'dashboard'
  | 'monitoring'
  | 'school_data'
  | 'teachers'
  | 'classes'
  | 'students'
  | 'attendance'
  | 'calendar'
  | 'reports'
  | 'settings'
  | 'profile';
