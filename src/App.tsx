import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { AuthScreen } from './components/AuthScreen';
import { Layout } from './components/Layout';
import { OfficialFooterNotice } from './components/OfficialFooterNotice';
import { SadipLogo } from './components/SadipLogo';

const AcademicCalendarView = lazy(() =>
  import('./components/AcademicCalendarView').then((m) => ({ default: m.AcademicCalendarView }))
);
const ClassesView = lazy(() =>
  import('./components/ClassesView').then((m) => ({ default: m.ClassesView }))
);
const DailyAttendanceView = lazy(() =>
  import('./components/DailyAttendanceView').then((m) => ({ default: m.DailyAttendanceView }))
);
const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const MonitoringView = lazy(() =>
  import('./components/MonitoringView').then((m) => ({ default: m.MonitoringView }))
);
const MonthlyReportView = lazy(() =>
  import('./components/MonthlyReportView').then((m) => ({ default: m.MonthlyReportView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const SchoolDataView = lazy(() =>
  import('./components/SchoolDataView').then((m) => ({ default: m.SchoolDataView }))
);
const SchoolSettingsView = lazy(() =>
  import('./components/SchoolSettingsView').then((m) => ({ default: m.SchoolSettingsView }))
);
const StudentsView = lazy(() =>
  import('./components/StudentsView').then((m) => ({ default: m.StudentsView }))
);
const SuperAdminView = lazy(() =>
  import('./components/SuperAdminView').then((m) => ({ default: m.SuperAdminView }))
);
const TeachersView = lazy(() =>
  import('./components/TeachersView').then((m) => ({ default: m.TeachersView }))
);
import { auth, googleProvider } from './firebase';
import {
  acceptTeacherInvitation,
  approveSchoolJoinRequest,
  approveSchoolRegistration,
  createSchoolWithAdmin,
  createTeacherInviteCode,
  deleteAcademicYear,
  deleteClassroomRecord,
  deleteHolidayRecord,
  deleteStudentRecord,
  deleteTeacherRecordAndSync,
  ensureSuperAdminProfile,
  fetchInvitationByCode,
  fetchSchool,
  rejectSchoolJoinRequest,
  rejectSchoolRegistration,
  revokeInvitationRecord,
  saveAcademicYear,
  saveAttendanceBatch,
  saveClassroom,
  saveHoliday,
  saveStudent,
  saveTeacherRecordAndSync,
  submitSchoolJoinRequest,
  submitSchoolRegistration,
  subscribeAcademicYears,
  subscribeAllSchoolRegistrations,
  subscribeAllSchools,
  subscribeAttendance,
  subscribeClassrooms,
  subscribeHolidays,
  subscribeMyJoinRequests,
  subscribeMySchoolRegistrations,
  subscribePendingInvitationsForEmail,
  subscribeSchool,
  subscribeSchoolInvitations,
  subscribeSchoolJoinRequests,
  subscribeSchoolUsers,
  subscribeStudents,
  subscribeTeachers,
  subscribeUserProfileSelf,
  syncAccessAcrossSchool,
  syncSchoolDirectory,
  toggleSchoolStatus,
  updateOwnProfile,
  updateSchoolSettings,
  updateSchoolWeekendDays,
} from './services/firestoreService';
import {
  SCHOOL_LEVELS,
  SUPER_ADMIN_EMAIL,
  type AcademicYearRecord,
  type AppView,
  type AttendanceRecord,
  type Classroom,
  type Holiday,
  type School,
  type SchoolJoinRequest,
  type SchoolLevel,
  type SchoolRegistration,
  type StaffRole,
  type Student,
  type TeacherInvitation,
  type TeacherRecord,
  type UserProfile,
} from './types';

interface PendingSchoolRegistrationDraft {
  schoolName: string;
  level: SchoolLevel;
  address: string;
  principalName: string;
  adminName: string;
  whatsapp: string;
}

const PENDING_REG_STORAGE_PREFIX = 'absensi_pending_school_reg_';

function savePendingSchoolRegDraft(uid: string, draft: PendingSchoolRegistrationDraft): void {
  try {
    // Only non-secret school registration metadata is persisted until email verification finishes.
    window.localStorage.setItem(`${PENDING_REG_STORAGE_PREFIX}${uid}`, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

function readPendingSchoolRegDraft(uid: string): PendingSchoolRegistrationDraft | null {
  try {
    const raw = window.localStorage.getItem(`${PENDING_REG_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingSchoolRegistrationDraft>;
    if (!parsed || typeof parsed.schoolName !== 'string' || !parsed.schoolName.trim()) {
      return null;
    }
    const level: SchoolLevel =
      parsed.level && SCHOOL_LEVELS.includes(parsed.level) ? parsed.level : 'TK';
    return {
      schoolName: parsed.schoolName,
      level,
      address: String(parsed.address || ''),
      principalName: String(parsed.principalName || ''),
      adminName: String(parsed.adminName || ''),
      whatsapp: String(parsed.whatsapp || ''),
    };
  } catch {
    return null;
  }
}

function clearPendingSchoolRegDraft(uid: string): void {
  try {
    window.localStorage.removeItem(`${PENDING_REG_STORAGE_PREFIX}${uid}`);
  } catch {
    // Ignore
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [allSchools, setAllSchools] = useState<School[]>([]);
  const [allRegistrations, setAllRegistrations] = useState<SchoolRegistration[]>([]);
  const [school, setSchool] = useState<School | null>(null);
  const [pendingInvites, setPendingInvites] = useState<TeacherInvitation[]>([]);
  const [myJoinRequests, setMyJoinRequests] = useState<SchoolJoinRequest[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<SchoolRegistration[]>([]);
  const pendingDraftFlushingUidRef = useRef<string | null>(null);

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYearRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [schoolUsers, setSchoolUsers] = useState<UserProfile[]>([]);
  const [schoolInvitations, setSchoolInvitations] = useState<TeacherInvitation[]>([]);
  const [schoolJoinRequests, setSchoolJoinRequests] = useState<SchoolJoinRequest[]>([]);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [selectedAttendanceClass, setSelectedAttendanceClass] = useState<string>('');
  const [dataLoading, setDataLoading] = useState(false);

  const flushPendingRegistrationDraft = useCallback(async (firebaseUser: User) => {
    if (!firebaseUser.emailVerified) return;
    const draft = readPendingSchoolRegDraft(firebaseUser.uid);
    if (!draft) return;
    if (pendingDraftFlushingUidRef.current === firebaseUser.uid) return;
    pendingDraftFlushingUidRef.current = firebaseUser.uid;
    try {
      await submitSchoolRegistration(firebaseUser, draft);
      clearPendingSchoolRegDraft(firebaseUser.uid);
    } finally {
      if (pendingDraftFlushingUidRef.current === firebaseUser.uid) {
        pendingDraftFlushingUidRef.current = null;
      }
    }
  }, []);

  const loadUserWorkspace = useCallback(
    async (firebaseUser: User) => {
      setDataLoading(true);
      try {
        await flushPendingRegistrationDraft(firebaseUser);
        const profile = await ensureSuperAdminProfile(firebaseUser);
        if (!profile) {
          setCurrentUser(null);
          setSchool(null);
          return;
        }
        setCurrentUser(profile);

        if (profile.role === 'super_admin') {
          setActiveView('super_admin');
          if (profile.schoolId) {
            const loadedSchool = await fetchSchool(profile.schoolId);
            setSchool(loadedSchool);
          } else {
            setSchool(null);
          }
          return;
        }

        if (!profile.schoolId) {
          setSchool(null);
          return;
        }

        const loadedSchool = await fetchSchool(profile.schoolId);
        if (loadedSchool) {
          setSchool(loadedSchool);
          if (profile.assignedClasses.length > 0) {
            setSelectedAttendanceClass(profile.assignedClasses[0]);
          }
        } else {
          setSchool(null);
        }
      } catch (error) {
        setSchool(null);
        setAuthError(
          error instanceof Error && !error.message.startsWith('{')
            ? error.message
            : 'Gagal memuat data sekolah Anda. Silakan coba lagi atau daftarkan sekolah baru.'
        );
      } finally {
        setDataLoading(false);
      }
    },
    [flushPendingRegistrationDraft]
  );

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);
      if (!firebaseUser || !firebaseUser.emailVerified) {
        setCurrentUser(null);
        setAllSchools([]);
        setAllRegistrations([]);
        setSchool(null);
        setPendingInvites([]);
        setMyJoinRequests([]);
        setMyRegistrations([]);
        setClassrooms([]);
        setTeachers([]);
        setAcademicYears([]);
        setStudents([]);
        setAttendanceRecords([]);
        setHolidays([]);
        setSchoolUsers([]);
        setSchoolInvitations([]);
        setSchoolJoinRequests([]);
        setSelectedAttendanceClass('');
        setAuthReady(true);
        return;
      }
      setAuthReady(true);
      void loadUserWorkspace(firebaseUser);
    });
    return () => unsub();
  }, [loadUserWorkspace]);

  // Self profile real-time listener (runs even before school approval so approval unlocks workspace live)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      return;
    }
    const unsub = subscribeUserProfileSelf(user.uid, (updated) => {
      if (!updated) return;
      setCurrentUser(updated);
      if (updated.schoolId && (!school || school.id !== updated.schoolId)) {
        void fetchSchool(updated.schoolId).then((loaded) => {
          if (loaded) {
            setSchool(loaded);
            if (updated.assignedClasses.length > 0) {
              setSelectedAttendanceClass(updated.assignedClasses[0]);
            }
          }
        });
      }
    });
    return () => unsub();
  }, [authReady, user?.uid, user?.emailVerified, school?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Super Admin: subscribe to all schools & school registrations across the multi-school platform
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || currentUser?.role !== 'super_admin') {
      return;
    }
    const unsubSchools = subscribeAllSchools(setAllSchools);
    const unsubRegs = subscribeAllSchoolRegistrations(setAllRegistrations);
    return () => {
      unsubSchools();
      unsubRegs();
    };
  }, [authReady, user, currentUser?.role]);

  // Pending invitations, join requests, and school registrations listener before workspace unlock
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !user.emailVerified ||
      !user.email ||
      currentUser?.role === 'super_admin' ||
      (currentUser && school)
    ) {
      return;
    }
    const unsubInvites = subscribePendingInvitationsForEmail(user.email, setPendingInvites);
    const unsubReqs = subscribeMyJoinRequests(user.uid, setMyJoinRequests);
    const unsubRegs = subscribeMySchoolRegistrations(user.uid, setMyRegistrations);
    return () => {
      unsubInvites();
      unsubReqs();
      unsubRegs();
    };
  }, [authReady, user, currentUser, school]);

  // Ensure legacy schools also have /schoolDirectories/{schoolId} synced for teacher join requests
  useEffect(() => {
    if (!school || !currentUser) return;
    if (
      currentUser.role === 'super_admin' ||
      currentUser.role === 'school_admin' ||
      currentUser.role === 'principal'
    ) {
      void syncSchoolDirectory(school);
    }
  }, [school?.id, school?.name, school?.status, currentUser?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-sync teacher/member permissions when a new teacher joins via open invite code
  useEffect(() => {
    if (!school || !currentUser) return;
    if (
      currentUser.role !== 'super_admin' &&
      currentUser.role !== 'school_admin'
    ) {
      return;
    }
    if (currentUser.role !== 'super_admin' && school.status !== 'active') {
      return;
    }
    const needsMemberSync = schoolUsers.some(
      (u) => u.active && u.email && !school.memberEmails.includes(u.email)
    );
    const needsClassSync = schoolUsers.some(
      (u) =>
        u.active &&
        u.role === 'teacher' &&
        u.email &&
        u.assignedClassIds.some((cid) => {
          const cls = classrooms.find((c) => c.id === cid);
          return cls && !(cls.teacherEmails || []).includes(u.email);
        })
    );
    if (!needsMemberSync && !needsClassSync) return;
    void syncAccessAcrossSchool(
      school,
      classrooms,
      teachers,
      schoolUsers,
      schoolInvitations,
      students,
      attendanceRecords,
      holidays,
      academicYears,
      currentUser.role
    );
  }, [school?.id, school?.status, currentUser?.role, schoolUsers, classrooms]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real-time Firestore data listeners for the active school workspace
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !user.emailVerified ||
      !user.email ||
      !school ||
      !currentUser ||
      !currentUser.active
    ) {
      return;
    }

    const schoolId = school.id;
    const role = currentUser.role;
    const adminUid = school.adminUid;
    const userEmail = user.email;

    const unsubs = [
      subscribeSchool(schoolId, (updated) => {
        if (updated) setSchool(updated);
      }),
    ];

    if (role !== 'super_admin' && school.status === 'suspended') {
      return () => {
        unsubs.forEach((u) => u());
      };
    }

    const hasStudentPiiAuthority = role !== 'super_admin';
    const assignedClassIds = currentUser.assignedClassIds || [];

    unsubs.push(
      subscribeClassrooms(schoolId, role, adminUid, userEmail, setClassrooms, assignedClassIds),
      subscribeTeachers(schoolId, role, adminUid, user.uid, userEmail, setTeachers),
      subscribeAcademicYears(schoolId, role, adminUid, userEmail, setAcademicYears),
      subscribeHolidays(schoolId, role, adminUid, userEmail, setHolidays)
    );

    if (hasStudentPiiAuthority) {
      unsubs.push(
        subscribeStudents(schoolId, role, adminUid, userEmail, setStudents, assignedClassIds),
        subscribeAttendance(
          schoolId,
          role,
          adminUid,
          userEmail,
          setAttendanceRecords,
          assignedClassIds
        )
      );
    } else {
      setStudents([]);
      setAttendanceRecords([]);
    }

    if (role === 'super_admin' || role === 'school_admin' || role === 'principal') {
      unsubs.push(
        subscribeSchoolUsers(schoolId, role, adminUid, userEmail, setSchoolUsers),
        subscribeSchoolInvitations(schoolId, role, adminUid, userEmail, setSchoolInvitations),
        subscribeSchoolJoinRequests(schoolId, role, adminUid, userEmail, setSchoolJoinRequests)
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [
    authReady,
    user,
    school?.id,
    school?.adminUid,
    school?.status,
    currentUser?.role,
    currentUser?.schoolId,
    currentUser?.active,
    currentUser?.assignedClassIds.join(','),
  ]); // eslint-disable-line react-hooks/exhaustive-deps

  const accessibleClassNames = useMemo(() => {
    const names = new Set<string>();
    for (const c of classrooms) {
      if (c.name) names.add(c.name);
    }
    if (currentUser?.role === 'teacher') {
      for (const cls of currentUser.assignedClasses) {
        if (cls) names.add(cls);
      }
    }
    for (const stu of students) {
      if (stu.className) names.add(stu.className);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
  }, [classrooms, currentUser, students]);

  useEffect(() => {
    if (accessibleClassNames.length === 0) {
      if (selectedAttendanceClass !== '') {
        setSelectedAttendanceClass('');
      }
      return;
    }
    if (!accessibleClassNames.includes(selectedAttendanceClass)) {
      setSelectedAttendanceClass(accessibleClassNames[0]);
    }
  }, [accessibleClassNames, selectedAttendanceClass]);

  const formatAuthError = (error: unknown, fallback: string): string => {
    const code = (error as { code?: string })?.code;
    switch (code) {
      case 'auth/popup-closed-by-user':
        return 'Jendela masuk Google ditutup sebelum selesai. Silakan coba lagi.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Email atau kata sandi tidak cocok.';
      case 'auth/email-already-in-use':
        return 'Email tersebut sudah terdaftar. Silakan masuk atau gunakan Lupa Sandi.';
      case 'auth/weak-password':
        return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
      case 'auth/operation-not-allowed':
        return 'Metode login Email & Kata Sandi belum diaktifkan di Firebase Console proyek ini.';
      case 'auth/too-many-requests':
        return 'Terlalu banyak percobaan. Tunggu beberapa saat sebelum mencoba lagi.';
      default:
        return error instanceof Error ? error.message : fallback;
    }
  };

  const handleGoogleLogin = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(formatAuthError(error, 'Gagal masuk dengan akun Google.'));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailLogin = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      throw new Error(formatAuthError(error, 'Gagal masuk dengan email dan kata sandi.'));
    }
  };

  const handleEmailRegister = async (displayName: string, email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName });
      await sendEmailVerification(cred.user);
      setUser({ ...cred.user });
    } catch (error) {
      throw new Error(formatAuthError(error, 'Gagal mendaftarkan akun baru.'));
    }
  };

  const handleResetPassword = async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (error) {
      throw new Error(formatAuthError(error, 'Gagal mengirim tautan reset kata sandi.'));
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (error) {
      throw new Error(formatAuthError(error, 'Gagal mengirim ulang email verifikasi.'));
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshed = auth.currentUser;
    setUser(refreshed);
    if (!refreshed.emailVerified) {
      throw new Error(
        'Email Anda masih belum terverifikasi. Pastikan Anda sudah mengklik tautan di email lalu coba lagi.'
      );
    }
    await loadUserWorkspace(refreshed);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveView('dashboard');
  };

  const handleCreateSchool = async (input: {
    name: string;
    level?: SchoolLevel;
    principalName: string;
    adminName?: string;
    whatsapp?: string;
    npsn: string;
    address: string;
    academicYear: string;
    logoDataUrl?: string;
    weekendDays: number[];
    adminEmail?: string;
  }) => {
    if (!user) return;
    const isSuper = currentUser?.role === 'super_admin';
    const created = await createSchoolWithAdmin(user, input, isSuper);
    if (isSuper) {
      setSchool(created);
    } else {
      await loadUserWorkspace(user);
    }
  };

  const handleSubmitNewSchoolRegistration = async (input: {
    schoolName: string;
    level: SchoolLevel;
    address: string;
    principalName: string;
    adminName: string;
    adminEmail: string;
    whatsapp: string;
    password?: string;
  }) => {
    setAuthError(null);
    if (!user) {
      if (!input.password) {
        throw new Error('Kata sandi akun admin wajib diisi.');
      }
      try {
        const cred = await createUserWithEmailAndPassword(auth, input.adminEmail, input.password);
        await updateProfile(cred.user, { displayName: input.adminName });
        savePendingSchoolRegDraft(cred.user.uid, {
          schoolName: input.schoolName,
          level: input.level,
          address: input.address,
          principalName: input.principalName,
          adminName: input.adminName,
          whatsapp: input.whatsapp,
        });
        await sendEmailVerification(cred.user);
        setUser({ ...cred.user });
      } catch (error) {
        throw new Error(formatAuthError(error, 'Gagal mendaftarkan sekolah dan akun admin.'));
      }
      return;
    }

    if (!user.emailVerified) {
      savePendingSchoolRegDraft(user.uid, {
        schoolName: input.schoolName,
        level: input.level,
        address: input.address,
        principalName: input.principalName,
        adminName: input.adminName,
        whatsapp: input.whatsapp,
      });
      await sendEmailVerification(user);
      return;
    }

    await submitSchoolRegistration(user, {
      schoolName: input.schoolName,
      level: input.level,
      address: input.address,
      principalName: input.principalName,
      adminName: input.adminName,
      whatsapp: input.whatsapp,
    });
  };

  const handleAcceptInvite = async (invite: TeacherInvitation) => {
    if (!user) return;
    await acceptTeacherInvitation(user, invite);
    await loadUserWorkspace(user);
  };

  const handleJoinByInviteCode = async (code: string) => {
    if (!user) return;
    const invite = await fetchInvitationByCode(code);
    if (!invite) {
      throw new Error('Kode undangan tidak ditemukan, sudah dipakai, atau telah dibatalkan.');
    }
    if (invite.email && user.email && invite.email !== user.email.trim().toLowerCase()) {
      throw new Error(`Kode undangan ini khusus ditujukan untuk email ${invite.email}.`);
    }
    await acceptTeacherInvitation(user, invite);
    await loadUserWorkspace(user);
  };

  const handleSubmitJoinRequest = async (
    schoolId: string,
    input: { displayName: string; nip: string; phone: string; message: string }
  ) => {
    if (!user) return;
    await submitSchoolJoinRequest(user, schoolId, input);
  };

  const handleCreateInviteCode = async (input: {
    teacherName: string;
    email?: string;
    role?: StaffRole;
    assignedClassIds: string[];
    canEditPastAttendance: boolean;
    canCreateClass: boolean;
  }) => {
    if (!school) {
      throw new Error('Sekolah belum dimuat.');
    }
    const created = await createTeacherInviteCode(school, input, classrooms);
    if (created.email) {
      await syncAccessAcrossSchool(
        school,
        classrooms,
        teachers,
        schoolUsers,
        [...schoolInvitations, created],
        students,
        attendanceRecords,
        holidays,
        academicYears,
        currentUser?.role || 'school_admin'
      );
    }
    return created;
  };

  const handleEnterSchool = (targetSchool: School) => {
    setClassrooms([]);
    setTeachers([]);
    setAcademicYears([]);
    setStudents([]);
    setAttendanceRecords([]);
    setHolidays([]);
    setSchoolUsers([]);
    setSchoolInvitations([]);
    setSchoolJoinRequests([]);
    setSchool(targetSchool);
    setActiveView('dashboard');
  };

  if (!authReady || (user && user.emailVerified && dataLoading && !currentUser)) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-emerald-50 flex flex-col justify-between p-6">
        <div className="flex-1 flex items-center justify-center">
          <div className="bg-white/95 border border-sky-200/80 rounded-2xl px-6 py-5 text-center space-y-2.5 shadow-sm">
            <SadipLogo className="w-10 h-10 mx-auto" />
            <div className="w-6 h-6 rounded-full border-2 border-sky-600 border-t-transparent animate-spin mx-auto" />
            <p className="text-sm font-semibold text-slate-800">Memuat SADIP...</p>
            <p className="text-xs text-slate-500">Sistem Absensi Digital Praktis · Absensi Mudah, Cepat, dan Praktis.</p>
          </div>
        </div>
        <footer className="max-w-6xl w-full mx-auto pt-4 flex justify-end">
          <OfficialFooterNotice />
        </footer>
      </div>
    );
  }

  const isBootstrappedSuper =
    user?.emailVerified && user?.email?.toLowerCase() === SUPER_ADMIN_EMAIL;
  const isSuperAdmin = currentUser?.role === 'super_admin' || Boolean(isBootstrappedSuper);

  if (!user || !user.emailVerified || !currentUser || (!isSuperAdmin && !school)) {
    return (
      <AuthScreen
        user={user}
        authLoading={authBusy}
        pendingInvites={pendingInvites}
        myJoinRequests={myJoinRequests}
        myRegistrations={myRegistrations}
        onGoogleLogin={handleGoogleLogin}
        onEmailLogin={handleEmailLogin}
        onEmailRegister={handleEmailRegister}
        onResetPassword={handleResetPassword}
        onResendVerification={handleResendVerification}
        onCheckVerification={handleCheckVerification}
        onSubmitNewSchoolRegistration={handleSubmitNewSchoolRegistration}
        onAcceptInvite={handleAcceptInvite}
        onJoinByInviteCode={handleJoinByInviteCode}
        onSubmitJoinRequest={handleSubmitJoinRequest}
        onSignOut={handleSignOut}
        errorMessage={authError}
      />
    );
  }

  if (!currentUser.active) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-emerald-50 flex flex-col justify-between p-6">
        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-md w-full bg-white border border-rose-200 rounded-2xl p-6 space-y-4 text-center shadow-sm">
            <SadipLogo className="w-11 h-11 mx-auto" />
            <p className="text-[11px] font-semibold text-emerald-700">
              SADIP · Sistem Absensi Digital Praktis
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900">Akses Akun Dinonaktifkan</h2>
            <p className="text-sm text-slate-600">
              Akun Anda pada {school?.name || 'sekolah ini'} saat ini berstatus nonaktif. Hubungi Admin Sekolah Anda.
            </p>
            <p className="text-xs text-slate-400">Absensi Mudah, Cepat, dan Praktis.</p>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
            >
              Keluar Akun
            </button>
          </div>
        </div>
        <footer className="max-w-6xl w-full mx-auto pt-4 flex justify-end">
          <OfficialFooterNotice />
        </footer>
      </div>
    );
  }

  if (!isSuperAdmin && school?.status === 'suspended') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-emerald-50 flex flex-col justify-between p-6">
        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-md w-full bg-white border border-amber-200 rounded-2xl p-6 space-y-4 text-center shadow-sm">
            <SadipLogo className="w-11 h-11 mx-auto" />
            <p className="text-[11px] font-semibold text-emerald-700">
              SADIP · Sistem Absensi Digital Praktis
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Layanan Sekolah Ditangguhkan
            </h2>
            <p className="text-sm text-slate-600">
              Sekolah {school.name} saat ini berstatus dinonaktifkan sementara oleh Super Admin. Silakan hubungi pengelola platform.
            </p>
            <p className="text-xs text-slate-400">Absensi Mudah, Cepat, dan Praktis.</p>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold cursor-pointer"
            >
              Keluar Akun
            </button>
          </div>
        </div>
        <footer className="max-w-6xl w-full mx-auto pt-4 flex justify-end">
          <OfficialFooterNotice />
        </footer>
      </div>
    );
  }

  return (
    <Layout
      activeView={activeView}
      onSelectView={setActiveView}
      school={school}
      currentUser={currentUser}
      accessibleClassNames={accessibleClassNames}
      onSignOut={handleSignOut}
    >
      <Suspense
        fallback={
          <div className="bg-white border border-slate-200 rounded-2xl p-8 flex flex-col items-center justify-center gap-2.5 text-center">
            <div className="w-6 h-6 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
            <p className="text-sm font-semibold text-slate-700">Memuat halaman SADIP...</p>
          </div>
        }
      >
      {currentUser.role === 'super_admin' && activeView === 'super_admin' && (
        <SuperAdminView
          schools={allSchools}
          registrations={allRegistrations}
          activeSchoolId={school?.id || null}
          onEnterSchool={handleEnterSchool}
          onCreateTenantSchool={handleCreateSchool}
          onToggleSchoolStatus={toggleSchoolStatus}
          onApproveRegistration={async (reg) => {
            await approveSchoolRegistration(currentUser, reg);
          }}
          onRejectRegistration={(reg, reason) =>
            rejectSchoolRegistration(currentUser, reg, reason)
          }
        />
      )}

      {school && activeView === 'dashboard' && (
        <DashboardView
          school={school}
          currentUser={currentUser}
          classrooms={classrooms}
          accessibleClassNames={accessibleClassNames}
          teachersCount={teachers.filter((t) => t.active).length}
          students={students}
          attendanceRecords={attendanceRecords}
          holidays={holidays}
          onGoToAttendance={(cls) => {
            setSelectedAttendanceClass(cls);
            setActiveView('attendance');
          }}
          onGoToMonitoring={() => setActiveView('monitoring')}
          onGoToReports={() => setActiveView('reports')}
          onGoToClasses={() => setActiveView('classes')}
          onGoToStudents={() => setActiveView('students')}
        />
      )}

      {school && activeView === 'monitoring' && (
        <MonitoringView
          school={school}
          currentUser={currentUser}
          classrooms={classrooms}
          accessibleClassNames={accessibleClassNames}
          teachers={teachers}
          students={students}
          holidays={holidays}
        />
      )}

      {school && activeView === 'school_data' && (
        <SchoolDataView
          school={school}
          currentUser={currentUser}
          onUpdateSchool={(input) => updateSchoolSettings(school.id, input)}
        />
      )}

      {school && activeView === 'teachers' && (
        <TeachersView
          school={school}
          currentUser={currentUser}
          classrooms={classrooms}
          teachers={teachers}
          invitations={schoolInvitations}
          joinRequests={schoolJoinRequests}
          onSaveTeacher={(input) =>
            saveTeacherRecordAndSync(
              school,
              input,
              classrooms,
              teachers,
              schoolUsers,
              schoolInvitations,
              students,
              attendanceRecords,
              holidays,
              academicYears,
              currentUser.role
            )
          }
          onDeleteTeacher={(teacher) =>
            deleteTeacherRecordAndSync(
              school,
              teacher,
              classrooms,
              teachers,
              schoolUsers,
              schoolInvitations,
              students,
              attendanceRecords,
              holidays,
              academicYears,
              currentUser.role
            )
          }
          onCreateInviteCode={handleCreateInviteCode}
          onRevokeInvite={(inviteId) => revokeInvitationRecord(inviteId)}
          onApproveJoinRequest={(req, options) =>
            approveSchoolJoinRequest(
              currentUser,
              school,
              req,
              options,
              classrooms,
              teachers,
              schoolUsers,
              schoolInvitations,
              students,
              attendanceRecords,
              holidays,
              academicYears
            )
          }
          onRejectJoinRequest={(req) => rejectSchoolJoinRequest(currentUser, school, req)}
        />
      )}

      {school && activeView === 'attendance' && (
        <DailyAttendanceView
          school={school}
          currentUser={currentUser}
          classrooms={classrooms}
          accessibleClassNames={accessibleClassNames}
          students={students}
          attendanceRecords={attendanceRecords}
          holidays={holidays}
          selectedClass={selectedAttendanceClass}
          onChangeClass={setSelectedAttendanceClass}
          onSaveAttendance={(dateStr, entries) =>
            saveAttendanceBatch(school, user.uid, currentUser.displayName, dateStr, entries)
          }
        />
      )}

      {school && activeView === 'classes' && (
        <ClassesView
          school={school}
          currentUser={currentUser}
          classrooms={classrooms}
          teachers={teachers}
          students={students}
          onSaveClassroom={(input) =>
            saveClassroom(
              school,
              user.uid,
              user.email || currentUser.email,
              currentUser.role,
              input,
              classrooms,
              teachers,
              schoolUsers,
              schoolInvitations,
              students,
              attendanceRecords
            )
          }
          onDeleteClassroom={(classId) => deleteClassroomRecord(classId)}
          onSaveStudent={(input) =>
            saveStudent(
              school,
              currentUser.role,
              classrooms,
              teachers,
              schoolUsers,
              schoolInvitations,
              input
            )
          }
          onGoToAttendance={(cls) => {
            setSelectedAttendanceClass(cls);
            setActiveView('attendance');
          }}
        />
      )}

      {school && activeView === 'students' && (
        <StudentsView
          school={school}
          currentUser={currentUser}
          classrooms={classrooms}
          accessibleClassNames={accessibleClassNames}
          students={students}
          onSaveStudent={(input) =>
            saveStudent(
              school,
              currentUser.role,
              classrooms,
              teachers,
              schoolUsers,
              schoolInvitations,
              input
            )
          }
          onDeleteStudent={(studentId) => deleteStudentRecord(studentId)}
        />
      )}

      {school && activeView === 'calendar' && (
        <AcademicCalendarView
          school={school}
          currentUser={currentUser}
          academicYears={academicYears}
          holidays={holidays}
          attendanceRecords={attendanceRecords}
          onSaveAcademicYear={(input) => saveAcademicYear(school, academicYears, input)}
          onDeleteAcademicYear={(ayId) => deleteAcademicYear(ayId)}
          onUpdateWeekendDays={(weekendDays) => updateSchoolWeekendDays(school.id, weekendDays)}
          onSaveHoliday={(input, isUpdate) => saveHoliday(school, input, isUpdate)}
          onDeleteHoliday={(holidayIdOrDate) => deleteHolidayRecord(school.id, holidayIdOrDate)}
        />
      )}

      {school && activeView === 'reports' && (
        <MonthlyReportView
          school={school}
          currentUser={currentUser}
          classrooms={classrooms}
          accessibleClassNames={accessibleClassNames}
          teachers={teachers}
          students={students}
          attendanceRecords={attendanceRecords}
          holidays={holidays}
          onGoToCalendar={() => setActiveView('calendar')}
          onGoToSettings={() => setActiveView('settings')}
        />
      )}

      {school && activeView === 'settings' && (
        <SchoolSettingsView
          school={school}
          currentUser={currentUser}
          classrooms={classrooms}
          teachers={teachers}
          academicYears={academicYears}
          holidays={holidays}
          onAddHoliday={(input) => {
            const exists = holidays.some((h) => h.date === input.date);
            return saveHoliday(school, input, exists);
          }}
          onDeleteHoliday={(holidayIdOrDate) => deleteHolidayRecord(school.id, holidayIdOrDate)}
          onUpdateSchool={(input) => updateSchoolSettings(school.id, input)}
          onSaveAcademicYear={(input) => saveAcademicYear(school, academicYears, input)}
          onDeleteAcademicYear={(ayId) => deleteAcademicYear(ayId)}
          onSaveTeacher={(input) =>
            saveTeacherRecordAndSync(
              school,
              input,
              classrooms,
              teachers,
              schoolUsers,
              schoolInvitations,
              students,
              attendanceRecords,
              holidays,
              academicYears,
              currentUser.role
            )
          }
          onDeleteTeacher={(teacher) =>
            deleteTeacherRecordAndSync(
              school,
              teacher,
              classrooms,
              teachers,
              schoolUsers,
              schoolInvitations,
              students,
              attendanceRecords,
              holidays,
              academicYears,
              currentUser.role
            )
          }
        />
      )}

      {activeView === 'profile' && (
        <ProfileView
          school={school}
          currentUser={currentUser}
          classrooms={classrooms}
          teachers={teachers}
          onSaveProfile={(input) =>
            updateOwnProfile(user.uid, currentUser.teacherId || '', input)
          }
        />
      )}
      </Suspense>
    </Layout>
  );
}
