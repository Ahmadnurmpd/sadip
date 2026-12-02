import type { User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_STARTER_CLASSES,
  SCHOOL_LEVELS,
  SUPER_ADMIN_EMAIL,
  type AcademicYearRecord,
  type AttendanceRecord,
  type AttendanceStatus,
  type ClassColorKey,
  type Classroom,
  type Holiday,
  type HolidayType,
  type School,
  type SchoolJoinRequest,
  type SchoolLevel,
  type SchoolRegistration,
  type StaffRole,
  type Student,
  type TeacherInvitation,
  type TeacherRecord,
  type UserProfile,
  type UserRole,
} from '../types';
import { getTodayLocalDateStr } from '../utils/attendanceLogic';
import {
  generateInviteCode,
  generateSafeId,
  LIMITS,
  sanitizeEmail,
  sanitizeText,
} from '../utils/validation';

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function sameEmailArray(a: string[] | undefined, b: string[]): boolean {
  const normA = Array.from(new Set((a || []).map((x) => sanitizeEmail(x)).filter(Boolean))).sort();
  const normB = Array.from(new Set(b.map((x) => sanitizeEmail(x)).filter(Boolean))).sort();
  if (normA.length !== normB.length) return false;
  return normA.every((val, idx) => val === normB[idx]);
}

function subscribeMergedQueries<T extends { id: string }>(
  queries: Array<ReturnType<typeof query>>,
  mapDoc: (raw: Record<string, unknown>, id: string) => T,
  onData: (items: T[]) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  if (queries.length === 0) {
    onData([]);
    return () => {};
  }
  if (queries.length === 1) {
    return onSnapshot(
      queries[0],
      (snap) => {
        onData(snap.docs.map((d) => mapDoc(d.data() as Record<string, unknown>, d.id)));
      },
      onError
    );
  }

  const bucketMaps = new Map<number, Map<string, T>>();
  const emit = () => {
    const merged = new Map<string, T>();
    for (const bucket of bucketMaps.values()) {
      for (const [docId, item] of bucket.entries()) {
        merged.set(docId, item);
      }
    }
    onData(Array.from(merged.values()));
  };

  const unsubs = queries.map((q, idx) =>
    onSnapshot(
      q,
      (snap) => {
        const bucket = new Map<string, T>();
        for (const d of snap.docs) {
          bucket.set(d.id, mapDoc(d.data() as Record<string, unknown>, d.id));
        }
        bucketMaps.set(idx, bucket);
        emit();
      },
      onError
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

function normalizeSchoolLevel(raw: unknown): SchoolLevel | undefined {
  const s = String(raw || '').toUpperCase() as SchoolLevel;
  return SCHOOL_LEVELS.includes(s) ? s : undefined;
}

function normalizeSchool(raw: Record<string, unknown>): School {
  const managerEmails = Array.isArray(raw.managerEmails) ? (raw.managerEmails as string[]) : [];
  const memberEmails = Array.isArray(raw.memberEmails) ? (raw.memberEmails as string[]) : [];
  const level = normalizeSchoolLevel(raw.level);
  const adminName = raw.adminName ? String(raw.adminName) : undefined;
  const whatsapp = raw.whatsapp ? String(raw.whatsapp) : undefined;
  return {
    id: String(raw.id || ''),
    name: String(raw.name || ''),
    ...(level ? { level } : {}),
    principalName: String(raw.principalName || ''),
    ...(adminName ? { adminName } : {}),
    ...(whatsapp ? { whatsapp } : {}),
    npsn: String(raw.npsn || ''),
    address: String(raw.address || ''),
    academicYear: String(raw.academicYear || '2026/2027'),
    logoDataUrl: String(raw.logoDataUrl || ''),
    adminUid: String(raw.adminUid || ''),
    allowTeacherCreateClass:
      typeof raw.allowTeacherCreateClass === 'boolean' ? raw.allowTeacherCreateClass : true,
    weekendDays: Array.isArray(raw.weekendDays) ? (raw.weekendDays as number[]) : [0, 6],
    managerEmails: managerEmails.length > 0 ? managerEmails : memberEmails.slice(0, 1),
    memberEmails,
    status: raw.status === 'suspended' ? 'suspended' : 'active',
    createdAt: raw.createdAt as School['createdAt'],
    updatedAt: raw.updatedAt as School['updatedAt'],
  };
}

function normalizeSchoolRegistration(raw: Record<string, unknown>): SchoolRegistration {
  const level = normalizeSchoolLevel(raw.level) || 'TK';
  return {
    id: String(raw.id || ''),
    schoolName: String(raw.schoolName || ''),
    level,
    address: String(raw.address || ''),
    principalName: String(raw.principalName || ''),
    adminName: String(raw.adminName || ''),
    adminEmail: sanitizeEmail(String(raw.adminEmail || '')),
    whatsapp: String(raw.whatsapp || ''),
    applicantUid: String(raw.applicantUid || ''),
    status:
      raw.status === 'approved' || raw.status === 'rejected' ? raw.status : 'pending',
    rejectionReason: String(raw.rejectionReason || ''),
    schoolId: String(raw.schoolId || ''),
    reviewedByUid: String(raw.reviewedByUid || ''),
    reviewedByName: String(raw.reviewedByName || ''),
    createdAt: raw.createdAt as SchoolRegistration['createdAt'],
    updatedAt: raw.updatedAt as SchoolRegistration['updatedAt'],
  };
}

function normalizeUserProfile(raw: Record<string, unknown>): UserProfile {
  const rawRole = String(raw.role || 'teacher');
  const role: UserRole =
    rawRole === 'admin'
      ? 'school_admin'
      : rawRole === 'super_admin' ||
          rawRole === 'school_admin' ||
          rawRole === 'principal' ||
          rawRole === 'teacher'
        ? rawRole
        : 'teacher';
  return {
    uid: String(raw.uid || ''),
    email: sanitizeEmail(String(raw.email || '')),
    displayName: String(raw.displayName || ''),
    schoolId: String(raw.schoolId || ''),
    schoolName: String(raw.schoolName || ''),
    adminUid: String(raw.adminUid || ''),
    inviteId: String(raw.inviteId || ''),
    teacherId: String(raw.teacherId || ''),
    managerEmails: Array.isArray(raw.managerEmails) ? (raw.managerEmails as string[]) : [],
    role,
    assignedClassIds: Array.isArray(raw.assignedClassIds)
      ? (raw.assignedClassIds as string[])
      : [],
    assignedClasses: Array.isArray(raw.assignedClasses) ? (raw.assignedClasses as string[]) : [],
    canEditPastAttendance:
      typeof raw.canEditPastAttendance === 'boolean' ? raw.canEditPastAttendance : false,
    canCreateClass: typeof raw.canCreateClass === 'boolean' ? raw.canCreateClass : true,
    active: typeof raw.active === 'boolean' ? raw.active : true,
    createdAt: raw.createdAt as UserProfile['createdAt'],
    updatedAt: raw.updatedAt as UserProfile['updatedAt'],
  };
}

function normalizeTeacherRecord(raw: Record<string, unknown>): TeacherRecord {
  return {
    id: String(raw.id || ''),
    schoolId: String(raw.schoolId || ''),
    adminUid: String(raw.adminUid || ''),
    managerEmails: Array.isArray(raw.managerEmails) ? (raw.managerEmails as string[]) : [],
    name: String(raw.name || ''),
    nip: String(raw.nip || ''),
    phone: String(raw.phone || ''),
    email: sanitizeEmail(String(raw.email || '')),
    role: raw.role === 'principal' ? 'principal' : 'teacher',
    linkedUid: String(raw.linkedUid || ''),
    assignedClassIds: Array.isArray(raw.assignedClassIds)
      ? (raw.assignedClassIds as string[])
      : [],
    assignedClassNames: Array.isArray(raw.assignedClassNames)
      ? (raw.assignedClassNames as string[])
      : [],
    canEditPastAttendance:
      typeof raw.canEditPastAttendance === 'boolean' ? raw.canEditPastAttendance : false,
    canCreateClass: typeof raw.canCreateClass === 'boolean' ? raw.canCreateClass : true,
    active: typeof raw.active === 'boolean' ? raw.active : true,
    createdAt: raw.createdAt as TeacherRecord['createdAt'],
    updatedAt: raw.updatedAt as TeacherRecord['updatedAt'],
  };
}

function normalizeInvitation(raw: Record<string, unknown>): TeacherInvitation {
  const role: TeacherInvitation['role'] =
    raw.role === 'school_admin' || raw.role === 'principal' || raw.role === 'teacher'
      ? raw.role
      : 'teacher';
  return {
    id: String(raw.id || ''),
    schoolId: String(raw.schoolId || ''),
    schoolName: String(raw.schoolName || ''),
    adminUid: String(raw.adminUid || ''),
    managerEmails: Array.isArray(raw.managerEmails) ? (raw.managerEmails as string[]) : [],
    teacherId: String(raw.teacherId || ''),
    email: sanitizeEmail(String(raw.email || '')),
    teacherName: String(raw.teacherName || ''),
    role,
    assignedClassIds: Array.isArray(raw.assignedClassIds)
      ? (raw.assignedClassIds as string[])
      : [],
    assignedClasses: Array.isArray(raw.assignedClasses) ? (raw.assignedClasses as string[]) : [],
    canEditPastAttendance:
      typeof raw.canEditPastAttendance === 'boolean' ? raw.canEditPastAttendance : false,
    canCreateClass: typeof raw.canCreateClass === 'boolean' ? raw.canCreateClass : true,
    status:
      raw.status === 'accepted' || raw.status === 'revoked' ? raw.status : 'pending',
    acceptedByUid: String(raw.acceptedByUid || ''),
    createdAt: raw.createdAt as TeacherInvitation['createdAt'],
    updatedAt: raw.updatedAt as TeacherInvitation['updatedAt'],
  };
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? normalizeUserProfile(snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureSuperAdminProfile(firebaseUser: User): Promise<UserProfile | null> {
  const emailLower = sanitizeEmail(firebaseUser.email || '');
  if (emailLower !== SUPER_ADMIN_EMAIL) {
    return fetchUserProfile(firebaseUser.uid);
  }

  const existing = await fetchUserProfile(firebaseUser.uid);
  if (existing && existing.role === 'super_admin') {
    return existing;
  }
  if (existing) {
    return existing;
  }

  const displayName = sanitizeText(
    firebaseUser.displayName || 'Super Admin',
    LIMITS.DISPLAY_NAME_MAX
  );
  const path = `users/${firebaseUser.uid}`;
  try {
    await setDoc(doc(db, 'users', firebaseUser.uid), {
      uid: firebaseUser.uid,
      email: emailLower,
      displayName,
      schoolId: '',
      schoolName: 'SADIP - Sistem Absensi Digital Praktis',
      adminUid: '',
      inviteId: '',
      teacherId: '',
      managerEmails: [emailLower],
      role: 'super_admin',
      assignedClassIds: [],
      assignedClasses: [],
      canEditPastAttendance: true,
      canCreateClass: true,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return await fetchUserProfile(firebaseUser.uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchSchool(schoolId: string): Promise<School | null> {
  if (!schoolId) return null;
  const path = `schools/${schoolId}`;
  try {
    const snap = await getDoc(doc(db, 'schools', schoolId));
    return snap.exists() ? normalizeSchool(snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeUserProfileSelf(
  uid: string,
  onData: (profile: UserProfile | null) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? normalizeUserProfile(snap.data() as Record<string, unknown>) : null);
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export function subscribeSchool(
  schoolId: string,
  onData: (school: School | null) => void
): Unsubscribe {
  const path = `schools/${schoolId}`;
  return onSnapshot(
    doc(db, 'schools', schoolId),
    (snap) => {
      onData(snap.exists() ? normalizeSchool(snap.data() as Record<string, unknown>) : null);
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export function subscribeAllSchools(onData: (schools: School[]) => void): Unsubscribe {
  const path = 'schools';
  return onSnapshot(
    collection(db, 'schools'),
    (snap) => {
      onData(snap.docs.map((d) => normalizeSchool(d.data() as Record<string, unknown>)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeMySchoolRegistrations(
  uid: string,
  onData: (registrations: SchoolRegistration[]) => void
): Unsubscribe {
  const path = 'schoolRegistrations';
  const q = query(collection(db, 'schoolRegistrations'), where('applicantUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => normalizeSchoolRegistration(d.data() as Record<string, unknown>))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAllSchoolRegistrations(
  onData: (registrations: SchoolRegistration[]) => void
): Unsubscribe {
  const path = 'schoolRegistrations';
  return onSnapshot(
    collection(db, 'schoolRegistrations'),
    (snap) => {
      onData(
        snap.docs.map((d) => normalizeSchoolRegistration(d.data() as Record<string, unknown>))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribePendingInvitationsForEmail(
  email: string,
  onData: (invites: TeacherInvitation[]) => void
): Unsubscribe {
  const path = 'invitations';
  const emailLower = sanitizeEmail(email);
  const q = query(
    collection(db, 'invitations'),
    where('email', '==', emailLower),
    where('status', '==', 'pending')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeInvitation(d.data() as Record<string, unknown>)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

function buildTenantQuery(
  collectionName: string,
  schoolId: string,
  role: UserRole,
  adminUid: string,
  userEmail: string,
  teacherField: 'teacherEmails' | 'memberEmails'
) {
  const colRef = collection(db, collectionName);
  const emailLower = sanitizeEmail(userEmail);

  if (role === 'super_admin') {
    return query(colRef, where('schoolId', '==', schoolId));
  }
  if (role === 'school_admin') {
    return query(colRef, where('schoolId', '==', schoolId), where('adminUid', '==', adminUid));
  }
  if (role === 'principal') {
    return query(
      colRef,
      where('schoolId', '==', schoolId),
      where('managerEmails', 'array-contains', emailLower)
    );
  }
  return query(
    colRef,
    where('schoolId', '==', schoolId),
    where(teacherField, 'array-contains', emailLower)
  );
}

export function subscribeSchoolUsers(
  schoolId: string,
  role: UserRole,
  _adminUid: string,
  _userEmail: string,
  onData: (users: UserProfile[]) => void
): Unsubscribe {
  const path = 'users';
  const q =
    role === 'super_admin' || role === 'school_admin' || role === 'principal'
      ? query(collection(db, 'users'), where('schoolId', '==', schoolId))
      : query(collection(db, 'users'), where('schoolId', '==', '__forbidden__'));

  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeUserProfile(d.data() as Record<string, unknown>)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeSchoolInvitations(
  schoolId: string,
  role: UserRole,
  _adminUid: string,
  _userEmail: string,
  onData: (invites: TeacherInvitation[]) => void
): Unsubscribe {
  const path = 'invitations';
  const q =
    role === 'super_admin' || role === 'school_admin' || role === 'principal'
      ? query(collection(db, 'invitations'), where('schoolId', '==', schoolId))
      : query(collection(db, 'invitations'), where('schoolId', '==', '__forbidden__'));

  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeInvitation(d.data() as Record<string, unknown>)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeClassrooms(
  schoolId: string,
  role: UserRole,
  adminUid: string,
  userEmail: string,
  onData: (classes: Classroom[]) => void,
  assignedClassIds: string[] = []
): Unsubscribe {
  const path = 'classes';
  if (role !== 'teacher') {
    const q = buildTenantQuery('classes', schoolId, role, adminUid, userEmail, 'teacherEmails');
    return onSnapshot(
      q,
      (snap) => {
        onData(snap.docs.map((d) => d.data() as Classroom));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
  }

  const emailLower = sanitizeEmail(userEmail);
  const queries: Array<ReturnType<typeof query>> = [
    query(
      collection(db, 'classes'),
      where('schoolId', '==', schoolId),
      where('teacherEmails', 'array-contains', emailLower)
    ),
  ];
  for (const cid of Array.from(new Set(assignedClassIds)).filter(Boolean)) {
    queries.push(
      query(collection(db, 'classes'), where('schoolId', '==', schoolId), where('id', '==', cid))
    );
  }

  return subscribeMergedQueries<Classroom>(
    queries,
    (raw) => raw as unknown as Classroom,
    onData,
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeTeachers(
  schoolId: string,
  role: UserRole,
  _adminUid: string,
  userUid: string,
  _userEmail: string,
  onData: (teachers: TeacherRecord[]) => void
): Unsubscribe {
  const path = 'teachers';
  const q =
    role === 'super_admin' || role === 'school_admin' || role === 'principal'
      ? query(collection(db, 'teachers'), where('schoolId', '==', schoolId))
      : query(
          collection(db, 'teachers'),
          where('schoolId', '==', schoolId),
          where('linkedUid', '==', userUid)
        );

  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeTeacherRecord(d.data() as Record<string, unknown>)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeStudents(
  schoolId: string,
  role: UserRole,
  adminUid: string,
  userEmail: string,
  onData: (students: Student[]) => void,
  assignedClassIds: string[] = []
): Unsubscribe {
  if (role === 'super_admin') {
    onData([]);
    return () => {};
  }
  const path = 'students';
  const mapStudent = (raw: Record<string, unknown>): Student => ({
    ...(raw as unknown as Student),
    classId: String(raw.classId || ''),
  });

  if (role !== 'teacher') {
    const q = buildTenantQuery('students', schoolId, role, adminUid, userEmail, 'teacherEmails');
    return onSnapshot(
      q,
      (snap) => {
        onData(snap.docs.map((d) => mapStudent(d.data() as Record<string, unknown>)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
  }

  const emailLower = sanitizeEmail(userEmail);
  const queries: Array<ReturnType<typeof query>> = [
    query(
      collection(db, 'students'),
      where('schoolId', '==', schoolId),
      where('teacherEmails', 'array-contains', emailLower)
    ),
  ];
  for (const cid of Array.from(new Set(assignedClassIds)).filter(Boolean)) {
    queries.push(
      query(
        collection(db, 'students'),
        where('schoolId', '==', schoolId),
        where('classId', '==', cid)
      )
    );
  }

  return subscribeMergedQueries<Student>(
    queries,
    mapStudent,
    onData,
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAttendance(
  schoolId: string,
  role: UserRole,
  adminUid: string,
  userEmail: string,
  onData: (records: AttendanceRecord[]) => void,
  assignedClassIds: string[] = []
): Unsubscribe {
  if (role === 'super_admin') {
    onData([]);
    return () => {};
  }
  const path = 'attendance';
  const mapAttendance = (raw: Record<string, unknown>): AttendanceRecord => ({
    ...(raw as unknown as AttendanceRecord),
    classId: String(raw.classId || ''),
    method: raw.method === 'qr' ? 'qr' : raw.method === 'manual' ? 'manual' : undefined,
  });

  if (role !== 'teacher') {
    const q = buildTenantQuery('attendance', schoolId, role, adminUid, userEmail, 'teacherEmails');
    return onSnapshot(
      q,
      (snap) => {
        onData(snap.docs.map((d) => mapAttendance(d.data() as Record<string, unknown>)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, path)
    );
  }

  const emailLower = sanitizeEmail(userEmail);
  const queries: Array<ReturnType<typeof query>> = [
    query(
      collection(db, 'attendance'),
      where('schoolId', '==', schoolId),
      where('teacherEmails', 'array-contains', emailLower)
    ),
  ];
  for (const cid of Array.from(new Set(assignedClassIds)).filter(Boolean)) {
    queries.push(
      query(
        collection(db, 'attendance'),
        where('schoolId', '==', schoolId),
        where('classId', '==', cid)
      )
    );
  }

  return subscribeMergedQueries<AttendanceRecord>(
    queries,
    mapAttendance,
    onData,
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAttendanceByDate(
  schoolId: string,
  dateStr: string,
  role: UserRole,
  adminUid: string,
  userEmail: string,
  onData: (records: AttendanceRecord[]) => void,
  onError?: (err: Error) => void,
  assignedClassIds: string[] = []
): Unsubscribe {
  if (!schoolId || !dateStr || role === 'super_admin') {
    onData([]);
    return () => {};
  }

  const colRef = collection(db, 'attendance');
  const emailLower = sanitizeEmail(userEmail);
  const mapAttendance = (raw: Record<string, unknown>): AttendanceRecord => ({
    ...(raw as unknown as AttendanceRecord),
    classId: String(raw.classId || ''),
    method: raw.method === 'qr' ? 'qr' : raw.method === 'manual' ? 'manual' : undefined,
  });

  const handleErr = (error: unknown) => {
    if (onError) {
      onError(
        error instanceof Error
          ? error
          : new Error('Gagal memuat pemantauan absensi real-time.')
      );
    } else {
      handleFirestoreError(error, OperationType.LIST, 'attendance');
    }
  };

  if (role !== 'teacher') {
    const q =
      role === 'school_admin'
        ? query(
            colRef,
            where('schoolId', '==', schoolId),
            where('date', '==', dateStr),
            where('adminUid', '==', adminUid)
          )
        : query(
            colRef,
            where('schoolId', '==', schoolId),
            where('date', '==', dateStr),
            where('managerEmails', 'array-contains', emailLower)
          );

    return onSnapshot(
      q,
      (snap) => {
        onData(snap.docs.map((d) => mapAttendance(d.data() as Record<string, unknown>)));
      },
      handleErr
    );
  }

  const queries: Array<ReturnType<typeof query>> = [
    query(
      colRef,
      where('schoolId', '==', schoolId),
      where('date', '==', dateStr),
      where('teacherEmails', 'array-contains', emailLower)
    ),
  ];
  for (const cid of Array.from(new Set(assignedClassIds)).filter(Boolean)) {
    queries.push(
      query(
        colRef,
        where('schoolId', '==', schoolId),
        where('date', '==', dateStr),
        where('classId', '==', cid)
      )
    );
  }

  return subscribeMergedQueries<AttendanceRecord>(queries, mapAttendance, onData, handleErr);
}

export function subscribeAcademicYears(
  schoolId: string,
  role: UserRole,
  adminUid: string,
  userEmail: string,
  onData: (years: AcademicYearRecord[]) => void
): Unsubscribe {
  const path = 'academicYears';
  const q = buildTenantQuery('academicYears', schoolId, role, adminUid, userEmail, 'memberEmails');
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as AcademicYearRecord));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeHolidays(
  schoolId: string,
  role: UserRole,
  adminUid: string,
  userEmail: string,
  onData: (holidays: Holiday[]) => void
): Unsubscribe {
  const path = 'holidays';
  const q = buildTenantQuery('holidays', schoolId, role, adminUid, userEmail, 'memberEmails');
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as Holiday));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function submitSchoolRegistration(
  user: User,
  input: {
    schoolName: string;
    level: SchoolLevel;
    address: string;
    principalName: string;
    adminName: string;
    whatsapp: string;
  }
): Promise<SchoolRegistration> {
  const regId = generateSafeId('reg');
  const emailLower = sanitizeEmail(user.email || '');
  const payload: SchoolRegistration = {
    id: regId,
    schoolName: sanitizeText(input.schoolName, LIMITS.SCHOOL_NAME_MAX),
    level: SCHOOL_LEVELS.includes(input.level) ? input.level : 'TK',
    address: sanitizeText(input.address, LIMITS.ADDRESS_MAX),
    principalName: sanitizeText(input.principalName, LIMITS.PRINCIPAL_NAME_MAX),
    adminName: sanitizeText(input.adminName, LIMITS.DISPLAY_NAME_MAX),
    adminEmail: emailLower,
    whatsapp: sanitizeText(input.whatsapp, LIMITS.WHATSAPP_MAX),
    applicantUid: user.uid,
    status: 'pending',
    rejectionReason: '',
    schoolId: '',
    reviewedByUid: '',
    reviewedByName: '',
  };

  const path = `schoolRegistrations/${regId}`;
  try {
    await setDoc(doc(db, 'schoolRegistrations', regId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function approveSchoolRegistration(
  superAdmin: UserProfile,
  reg: SchoolRegistration
): Promise<School> {
  if (reg.status !== 'pending') {
    throw new Error('Pendaftaran sekolah ini sudah diproses sebelumnya.');
  }
  const schoolId = generateSafeId('tk');
  const adminEmailLower = sanitizeEmail(reg.adminEmail);
  const schoolName = sanitizeText(reg.schoolName, LIMITS.SCHOOL_NAME_MAX);
  const principalName = sanitizeText(reg.principalName, LIMITS.PRINCIPAL_NAME_MAX);
  const adminName = sanitizeText(reg.adminName, LIMITS.DISPLAY_NAME_MAX);
  const address = sanitizeText(reg.address, LIMITS.ADDRESS_MAX);
  const whatsapp = sanitizeText(reg.whatsapp, LIMITS.WHATSAPP_MAX);
  const level: SchoolLevel = SCHOOL_LEVELS.includes(reg.level) ? reg.level : 'TK';
  const academicYear = '2026/2027';
  const weekendDays = [0, 6];

  const managerEmails = adminEmailLower ? [adminEmailLower] : [];
  const memberEmails = adminEmailLower ? [adminEmailLower] : [];

  const starterClasses = DEFAULT_STARTER_CLASSES.map((c) => ({
    id: generateSafeId('cls'),
    name: c.name,
    colorKey: c.colorKey,
  }));
  const starterNames = starterClasses.map((c) => c.name);
  const starterIds = starterClasses.map((c) => c.id);
  const ayId = generateSafeId('ay');

  let existingApplicantUser: Record<string, unknown> | null = null;
  if (reg.applicantUid && reg.applicantUid !== superAdmin.uid) {
    try {
      const snap = await getDoc(doc(db, 'users', reg.applicantUid));
      if (snap.exists()) {
        existingApplicantUser = snap.data() as Record<string, unknown>;
      }
    } catch {
      existingApplicantUser = null;
    }
  }

  const primaryBatch = writeBatch(db);

  primaryBatch.set(doc(db, 'schools', schoolId), {
    id: schoolId,
    name: schoolName,
    level,
    principalName,
    adminName,
    whatsapp,
    npsn: '',
    address,
    academicYear,
    logoDataUrl: '',
    adminUid: reg.applicantUid,
    allowTeacherCreateClass: true,
    weekendDays,
    managerEmails,
    memberEmails,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (
    reg.applicantUid &&
    reg.applicantUid !== superAdmin.uid &&
    existingApplicantUser?.role !== 'super_admin'
  ) {
    const userPayload = {
      uid: reg.applicantUid,
      email: adminEmailLower,
      displayName: adminName,
      schoolId,
      schoolName,
      adminUid: reg.applicantUid,
      inviteId: '',
      teacherId: '',
      managerEmails,
      role: 'school_admin' as const,
      assignedClassIds: starterIds,
      assignedClasses: starterNames,
      canEditPastAttendance: true,
      canCreateClass: true,
      active: true,
      createdAt: existingApplicantUser?.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    primaryBatch.set(doc(db, 'users', reg.applicantUid), userPayload);
  }

  primaryBatch.update(doc(db, 'schoolRegistrations', reg.id), {
    status: 'approved',
    rejectionReason: '',
    schoolId,
    reviewedByUid: superAdmin.uid,
    reviewedByName: sanitizeText(superAdmin.displayName || 'Super Admin', LIMITS.DISPLAY_NAME_MAX),
    updatedAt: serverTimestamp(),
  });

  try {
    await primaryBatch.commit();

    const secondaryBatch = writeBatch(db);

    secondaryBatch.set(doc(db, 'schoolDirectories', schoolId), {
      id: schoolId,
      name: schoolName,
      status: 'active',
      updatedAt: serverTimestamp(),
    });

    secondaryBatch.set(doc(db, 'academicYears', ayId), {
      id: ayId,
      schoolId,
      adminUid: reg.applicantUid,
      managerEmails,
      memberEmails,
      name: academicYear,
      startDate: '',
      endDate: '',
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const starter of starterClasses) {
      secondaryBatch.set(doc(db, 'classes', starter.id), {
        id: starter.id,
        schoolId,
        adminUid: reg.applicantUid,
        managerEmails,
        name: starter.name,
        academicYear,
        teacherId: '',
        teacherName: '',
        teacherEmail: '',
        teacherEmails: [],
        createdByUid: reg.applicantUid,
        createdByEmail: adminEmailLower,
        colorKey: starter.colorKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await secondaryBatch.commit();

    return {
      id: schoolId,
      name: schoolName,
      level,
      principalName,
      adminName,
      whatsapp,
      npsn: '',
      address,
      academicYear,
      logoDataUrl: '',
      adminUid: reg.applicantUid,
      allowTeacherCreateClass: true,
      weekendDays,
      managerEmails,
      memberEmails,
      status: 'active',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `schoolRegistrations/${reg.id}`);
  }
}

export async function rejectSchoolRegistration(
  superAdmin: UserProfile,
  reg: SchoolRegistration,
  reason: string
): Promise<void> {
  const cleanReason = sanitizeText(reason, LIMITS.REJECTION_REASON_MAX);
  if (cleanReason.length < 3) {
    throw new Error('Alasan penolakan wajib diisi minimal 3 karakter.');
  }
  const path = `schoolRegistrations/${reg.id}`;
  try {
    await updateDoc(doc(db, 'schoolRegistrations', reg.id), {
      status: 'rejected',
      rejectionReason: cleanReason,
      schoolId: '',
      reviewedByUid: superAdmin.uid,
      reviewedByName: sanitizeText(superAdmin.displayName || 'Super Admin', LIMITS.DISPLAY_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createSchoolWithAdmin(
  user: User,
  input: {
    name: string;
    level?: SchoolLevel;
    principalName?: string;
    adminName?: string;
    whatsapp?: string;
    npsn: string;
    address: string;
    academicYear: string;
    logoDataUrl?: string;
    weekendDays: number[];
    adminEmail?: string;
  },
  asSuperAdminTenant = false
): Promise<School> {
  const schoolId = generateSafeId('tk');
  const actorEmailLower = sanitizeEmail(user.email || '');
  const invitedAdminEmail = input.adminEmail ? sanitizeEmail(input.adminEmail) : '';
  const displayName = sanitizeText(
    input.adminName || user.displayName || actorEmailLower.split('@')[0] || 'Admin Sekolah',
    LIMITS.DISPLAY_NAME_MAX
  );
  const schoolName = sanitizeText(input.name, LIMITS.SCHOOL_NAME_MAX);
  const level = input.level && SCHOOL_LEVELS.includes(input.level) ? input.level : undefined;
  const principalName = sanitizeText(input.principalName || '', LIMITS.PRINCIPAL_NAME_MAX);
  const adminName = input.adminName ? sanitizeText(input.adminName, LIMITS.DISPLAY_NAME_MAX) : '';
  const whatsapp = input.whatsapp ? sanitizeText(input.whatsapp, LIMITS.WHATSAPP_MAX) : '';
  const npsn = sanitizeText(input.npsn, LIMITS.NPSN_MAX);
  const address = sanitizeText(input.address, LIMITS.ADDRESS_MAX);
  const academicYear = sanitizeText(input.academicYear, LIMITS.ACADEMIC_YEAR_MAX);
  const logoDataUrl = input.logoDataUrl || '';

  const managerEmails = Array.from(
    new Set([actorEmailLower, ...(invitedAdminEmail ? [invitedAdminEmail] : [])].filter(Boolean))
  ).slice(0, LIMITS.MAX_MANAGER_EMAILS);
  const memberEmails = Array.from(new Set(managerEmails)).slice(0, LIMITS.MAX_MEMBER_EMAILS);

  const starterClasses = DEFAULT_STARTER_CLASSES.map((c) => ({
    id: generateSafeId('cls'),
    name: c.name,
    colorKey: c.colorKey,
  }));
  const starterNames = starterClasses.map((c) => c.name);
  const starterIds = starterClasses.map((c) => c.id);
  const ayId = generateSafeId('ay');

  let preservedUserCreatedAt: unknown = serverTimestamp();
  if (!asSuperAdminTenant) {
    try {
      const existingUserSnap = await getDoc(doc(db, 'users', user.uid));
      if (existingUserSnap.exists() && existingUserSnap.data()?.createdAt) {
        preservedUserCreatedAt = existingUserSnap.data().createdAt;
      }
    } catch {
      preservedUserCreatedAt = serverTimestamp();
    }
  }

  const primaryBatch = writeBatch(db);

  primaryBatch.set(doc(db, 'schools', schoolId), {
    id: schoolId,
    name: schoolName,
    ...(level ? { level } : {}),
    principalName,
    ...(adminName ? { adminName } : {}),
    ...(whatsapp ? { whatsapp } : {}),
    npsn,
    address,
    academicYear,
    logoDataUrl,
    adminUid: user.uid,
    allowTeacherCreateClass: true,
    weekendDays: input.weekendDays,
    managerEmails,
    memberEmails,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (!asSuperAdminTenant) {
    primaryBatch.set(doc(db, 'users', user.uid), {
      uid: user.uid,
      email: actorEmailLower,
      displayName,
      schoolId,
      schoolName,
      adminUid: user.uid,
      inviteId: '',
      teacherId: '',
      managerEmails,
      role: 'school_admin',
      assignedClassIds: starterIds,
      assignedClasses: starterNames,
      canEditPastAttendance: true,
      canCreateClass: true,
      active: true,
      createdAt: preservedUserCreatedAt,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await primaryBatch.commit();

    const secondaryBatch = writeBatch(db);

    secondaryBatch.set(doc(db, 'schoolDirectories', schoolId), {
      id: schoolId,
      name: schoolName,
      status: 'active',
      updatedAt: serverTimestamp(),
    });

    secondaryBatch.set(doc(db, 'academicYears', ayId), {
      id: ayId,
      schoolId,
      adminUid: user.uid,
      managerEmails,
      memberEmails,
      name: academicYear,
      startDate: '',
      endDate: '',
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const starter of starterClasses) {
      secondaryBatch.set(doc(db, 'classes', starter.id), {
        id: starter.id,
        schoolId,
        adminUid: user.uid,
        managerEmails,
        name: starter.name,
        academicYear,
        teacherId: '',
        teacherName: '',
        teacherEmail: '',
        teacherEmails: [],
        createdByUid: user.uid,
        createdByEmail: actorEmailLower,
        colorKey: starter.colorKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (asSuperAdminTenant && invitedAdminEmail && invitedAdminEmail !== actorEmailLower) {
      const inviteId = generateSafeId('inv');
      secondaryBatch.set(doc(db, 'invitations', inviteId), {
        id: inviteId,
        schoolId,
        schoolName,
        adminUid: user.uid,
        managerEmails,
        teacherId: '',
        email: invitedAdminEmail,
        teacherName: `Admin ${schoolName}`,
        role: 'school_admin',
        assignedClassIds: starterIds,
        assignedClasses: starterNames,
        canEditPastAttendance: true,
        canCreateClass: true,
        status: 'pending',
        acceptedByUid: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await secondaryBatch.commit();

    return {
      id: schoolId,
      name: schoolName,
      principalName,
      npsn,
      address,
      academicYear,
      logoDataUrl,
      adminUid: user.uid,
      allowTeacherCreateClass: true,
      weekendDays: input.weekendDays,
      managerEmails,
      memberEmails,
      status: 'active',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `schools/${schoolId}`);
  }
}

export async function toggleSchoolStatus(
  schoolId: string,
  nextStatus: 'active' | 'suspended'
): Promise<void> {
  const path = `schools/${schoolId}`;
  try {
    await updateDoc(doc(db, 'schools', schoolId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    const dirSnap = await getDoc(doc(db, 'schoolDirectories', schoolId));
    if (dirSnap.exists()) {
      const schoolSnap = await getDoc(doc(db, 'schools', schoolId));
      const schoolName = sanitizeText(
        String(
          schoolSnap.exists()
            ? schoolSnap.data()?.name || dirSnap.data()?.name || ''
            : dirSnap.data()?.name || ''
        ),
        LIMITS.SCHOOL_NAME_MAX
      );
      if (schoolName.length >= LIMITS.SCHOOL_NAME_MIN) {
        await setDoc(doc(db, 'schoolDirectories', schoolId), {
          id: schoolId,
          name: schoolName,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncSchoolDirectory(school: School): Promise<void> {
  if (!school.id || school.name.trim().length < 2) return;
  try {
    await setDoc(doc(db, 'schoolDirectories', school.id), {
      id: school.id,
      name: sanitizeText(school.name, LIMITS.SCHOOL_NAME_MAX),
      status: school.status === 'suspended' ? 'suspended' : 'active',
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking best-effort directory sync for manager sessions
  }
}

export async function fetchInvitationByCode(code: string): Promise<TeacherInvitation | null> {
  const cleanCode = code.trim();
  if (!cleanCode || !/^[a-zA-Z0-9_-]{3,128}$/.test(cleanCode)) {
    throw new Error('Format kode undangan tidak valid.');
  }
  const path = `invitations/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, 'invitations', cleanCode));
    if (!snap.exists()) return null;
    const inv = normalizeInvitation(snap.data() as Record<string, unknown>);
    return inv.status === 'pending' ? inv : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createTeacherInviteCode(
  school: School,
  input: {
    teacherName: string;
    email?: string;
    role?: StaffRole;
    assignedClassIds: string[];
    canEditPastAttendance: boolean;
    canCreateClass: boolean;
  },
  classrooms: Classroom[]
): Promise<TeacherInvitation> {
  const cleanName = sanitizeText(input.teacherName || 'Guru Kelas', LIMITS.TEACHER_NAME_MAX);
  const cleanEmail = input.email ? sanitizeEmail(input.email) : '';
  const role: StaffRole = input.role === 'principal' ? 'principal' : 'teacher';
  const assignedClassIds = role === 'principal' ? [] : input.assignedClassIds;
  const selectedClasses = classrooms.filter((c) => assignedClassIds.includes(c.id));
  const assignedClasses = selectedClasses.map((c) => c.name);
  const inviteId = generateInviteCode();
  const path = `invitations/${inviteId}`;

  const invite: TeacherInvitation = {
    id: inviteId,
    schoolId: school.id,
    schoolName: school.name,
    adminUid: school.adminUid,
    managerEmails: cleanEmail ? school.managerEmails : [],
    teacherId: '',
    email: cleanEmail,
    teacherName: cleanName,
    role,
    assignedClassIds,
    assignedClasses,
    canEditPastAttendance: role === 'principal' ? false : input.canEditPastAttendance,
    canCreateClass: role === 'principal' ? false : input.canCreateClass,
    status: 'pending',
    acceptedByUid: '',
  };

  try {
    await setDoc(doc(db, 'invitations', inviteId), {
      ...invite,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return invite;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeInvitationRecord(inviteId: string): Promise<void> {
  const path = `invitations/${inviteId}`;
  try {
    await updateDoc(doc(db, 'invitations', inviteId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function acceptTeacherInvitation(
  user: User,
  invite: TeacherInvitation
): Promise<void> {
  const emailLower = sanitizeEmail(user.email || '');
  const displayName = sanitizeText(
    user.displayName || invite.teacherName || 'Guru Kelas',
    LIMITS.DISPLAY_NAME_MAX
  );

  let preservedCreatedAt: unknown = serverTimestamp();
  try {
    const existingUserSnap = await getDoc(doc(db, 'users', user.uid));
    if (existingUserSnap.exists() && existingUserSnap.data()?.createdAt) {
      preservedCreatedAt = existingUserSnap.data().createdAt;
    }
  } catch {
    preservedCreatedAt = serverTimestamp();
  }

  const batch = writeBatch(db);

  batch.update(doc(db, 'invitations', invite.id), {
    status: 'accepted',
    acceptedByUid: user.uid,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', user.uid), {
    uid: user.uid,
    email: emailLower,
    displayName,
    schoolId: invite.schoolId,
    schoolName: invite.schoolName,
    adminUid: invite.adminUid,
    inviteId: invite.id,
    teacherId: invite.teacherId || '',
    managerEmails: invite.managerEmails || [],
    role: invite.role,
    assignedClassIds: invite.assignedClassIds || [],
    assignedClasses: invite.assignedClasses || [],
    canEditPastAttendance: invite.canEditPastAttendance,
    canCreateClass: typeof invite.canCreateClass === 'boolean' ? invite.canCreateClass : true,
    active: true,
    createdAt: preservedCreatedAt,
    updatedAt: serverTimestamp(),
  });

  if (emailLower) {
    batch.update(doc(db, 'schools', invite.schoolId), {
      memberEmails: arrayUnion(emailLower),
      updatedAt: serverTimestamp(),
    });
  }

  if (invite.teacherId) {
    batch.update(doc(db, 'teachers', invite.teacherId), {
      linkedUid: user.uid,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `invitations/${invite.id}`);
  }
}

function normalizeJoinRequest(raw: Record<string, unknown>): SchoolJoinRequest {
  return {
    id: String(raw.id || ''),
    schoolId: String(raw.schoolId || ''),
    schoolName: String(raw.schoolName || ''),
    adminUid: String(raw.adminUid || ''),
    managerEmails: Array.isArray(raw.managerEmails) ? (raw.managerEmails as string[]) : [],
    uid: String(raw.uid || ''),
    email: sanitizeEmail(String(raw.email || '')),
    displayName: String(raw.displayName || ''),
    nip: String(raw.nip || ''),
    phone: String(raw.phone || ''),
    message: String(raw.message || ''),
    status:
      raw.status === 'approved' || raw.status === 'rejected' ? raw.status : 'pending',
    reviewedByUid: String(raw.reviewedByUid || ''),
    reviewedByName: String(raw.reviewedByName || ''),
    createdAt: raw.createdAt as SchoolJoinRequest['createdAt'],
    updatedAt: raw.updatedAt as SchoolJoinRequest['updatedAt'],
  };
}

export function subscribeMyJoinRequests(
  uid: string,
  onData: (requests: SchoolJoinRequest[]) => void
): Unsubscribe {
  const path = 'joinRequests';
  const q = query(collection(db, 'joinRequests'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeJoinRequest(d.data() as Record<string, unknown>)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeSchoolJoinRequests(
  schoolId: string,
  role: UserRole,
  _adminUid: string,
  _userEmail: string,
  onData: (requests: SchoolJoinRequest[]) => void
): Unsubscribe {
  const path = 'joinRequests';
  const q =
    role === 'super_admin' || role === 'school_admin' || role === 'principal'
      ? query(collection(db, 'joinRequests'), where('schoolId', '==', schoolId))
      : query(collection(db, 'joinRequests'), where('schoolId', '==', '__forbidden__'));

  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => normalizeJoinRequest(d.data() as Record<string, unknown>)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function submitSchoolJoinRequest(
  user: User,
  schoolIdInput: string,
  input: {
    displayName: string;
    nip: string;
    phone: string;
    message: string;
  }
): Promise<SchoolJoinRequest> {
  const schoolId = schoolIdInput.trim();
  if (!schoolId || !/^[a-zA-Z0-9_-]{3,128}$/.test(schoolId)) {
    throw new Error('Format ID Sekolah (schoolId) tidak valid.');
  }

  let dirData: Record<string, unknown> | null = null;
  try {
    const dirSnap = await getDoc(doc(db, 'schoolDirectories', schoolId));
    if (dirSnap.exists()) {
      dirData = dirSnap.data() as Record<string, unknown>;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `schoolDirectories/${schoolId}`);
  }

  if (!dirData || dirData.status === 'suspended') {
    throw new Error(
      'Sekolah dengan ID tersebut tidak ditemukan atau sedang nonaktif. Pastikan Admin Sekolah sudah membuka menu Data Sekolah.'
    );
  }

  const reqId = generateSafeId('req');
  const emailLower = sanitizeEmail(user.email || '');
  const cleanName = sanitizeText(
    input.displayName || user.displayName || emailLower.split('@')[0] || 'Guru',
    LIMITS.DISPLAY_NAME_MAX
  );

  const payload: SchoolJoinRequest = {
    id: reqId,
    schoolId,
    schoolName: sanitizeText(String(dirData.name || ''), LIMITS.SCHOOL_NAME_MAX),
    adminUid: '',
    managerEmails: [],
    uid: user.uid,
    email: emailLower,
    displayName: cleanName,
    nip: sanitizeText(input.nip, LIMITS.NIP_MAX),
    phone: sanitizeText(input.phone, LIMITS.PHONE_MAX),
    message: sanitizeText(input.message, LIMITS.NOTES_MAX),
    status: 'pending',
    reviewedByUid: '',
    reviewedByName: '',
  };

  try {
    await setDoc(doc(db, 'joinRequests', reqId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `joinRequests/${reqId}`);
  }
}

export async function approveSchoolJoinRequest(
  reviewer: UserProfile,
  school: School,
  req: SchoolJoinRequest,
  options: {
    assignedClassIds: string[];
    canEditPastAttendance: boolean;
    canCreateClass: boolean;
  },
  classrooms: Classroom[],
  teachers: TeacherRecord[],
  schoolUsers: UserProfile[],
  invitations: TeacherInvitation[],
  students: Student[],
  attendanceRecords: AttendanceRecord[],
  holidays: Holiday[],
  academicYears: AcademicYearRecord[]
): Promise<void> {
  try {
    await updateDoc(doc(db, 'joinRequests', req.id), {
      status: 'approved',
      reviewedByUid: reviewer.uid,
      reviewedByName: sanitizeText(reviewer.displayName || 'Admin Sekolah', LIMITS.DISPLAY_NAME_MAX),
      managerEmails: school.managerEmails,
      updatedAt: serverTimestamp(),
    });

    const existingTeacher = teachers.find(
      (t) => sanitizeEmail(t.email) === sanitizeEmail(req.email)
    );
    await saveTeacherRecordAndSync(
      school,
      {
        id: existingTeacher?.id,
        name: req.displayName,
        nip: req.nip,
        phone: req.phone,
        email: req.email,
        role: 'teacher',
        assignedClassIds: options.assignedClassIds,
        canEditPastAttendance: options.canEditPastAttendance,
        canCreateClass: options.canCreateClass,
        active: true,
      },
      classrooms,
      teachers,
      schoolUsers,
      invitations,
      students,
      attendanceRecords,
      holidays,
      academicYears,
      reviewer.role
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `joinRequests/${req.id}`);
  }
}

export async function rejectSchoolJoinRequest(
  reviewer: UserProfile,
  school: School,
  req: SchoolJoinRequest
): Promise<void> {
  const path = `joinRequests/${req.id}`;
  try {
    await updateDoc(doc(db, 'joinRequests', req.id), {
      status: 'rejected',
      reviewedByUid: reviewer.uid,
      reviewedByName: sanitizeText(reviewer.displayName || 'Admin Sekolah', LIMITS.DISPLAY_NAME_MAX),
      managerEmails: school.managerEmails,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function computeTeacherEmailsForClass(
  classId: string,
  className: string,
  classrooms: Classroom[],
  teachers: TeacherRecord[],
  schoolUsers: UserProfile[],
  invitations: TeacherInvitation[]
): string[] {
  const set = new Set<string>();
  const inactiveEmails = new Set<string>();
  for (const t of teachers) {
    if (!t.active && t.email) inactiveEmails.add(sanitizeEmail(t.email));
  }
  for (const u of schoolUsers) {
    if (!u.active && u.email) inactiveEmails.add(sanitizeEmail(u.email));
  }

  const cls = classrooms.find((c) => (classId && c.id === classId) || c.name === className);
  if (cls) {
    if (cls.teacherEmail) {
      const em = sanitizeEmail(cls.teacherEmail);
      const assignedTeacher = cls.teacherId
        ? teachers.find((t) => t.id === cls.teacherId)
        : teachers.find((t) => sanitizeEmail(t.email) === em);
      if (
        em &&
        !inactiveEmails.has(em) &&
        (!assignedTeacher || (assignedTeacher.active && assignedTeacher.role === 'teacher'))
      ) {
        set.add(em);
      }
    }
    if (cls.createdByEmail && cls.teacherEmails.includes(cls.createdByEmail)) {
      const creatorEm = sanitizeEmail(cls.createdByEmail);
      const creatorUser = schoolUsers.find((u) => sanitizeEmail(u.email) === creatorEm);
      if (
        creatorEm &&
        !inactiveEmails.has(creatorEm) &&
        (!creatorUser || (creatorUser.active && creatorUser.role === 'teacher'))
      ) {
        set.add(creatorEm);
      }
    }
  }
  for (const t of teachers) {
    if (
      t.active &&
      t.role === 'teacher' &&
      t.email &&
      ((classId && t.assignedClassIds.includes(classId)) || t.assignedClassNames.includes(className))
    ) {
      set.add(sanitizeEmail(t.email));
    }
  }
  for (const u of schoolUsers) {
    if (
      u.active &&
      u.role === 'teacher' &&
      ((classId && u.assignedClassIds.includes(classId)) || u.assignedClasses.includes(className))
    ) {
      set.add(sanitizeEmail(u.email));
    }
  }
  for (const inv of invitations) {
    if (
      inv.status === 'pending' &&
      inv.role === 'teacher' &&
      inv.email &&
      ((classId && inv.assignedClassIds.includes(classId)) ||
        inv.assignedClasses.includes(className))
    ) {
      set.add(sanitizeEmail(inv.email));
    }
  }
  return Array.from(set).slice(0, LIMITS.MAX_TEACHER_EMAILS);
}

export async function syncAccessAcrossSchool(
  school: School,
  classrooms: Classroom[],
  teachers: TeacherRecord[],
  schoolUsers: UserProfile[],
  invitations: TeacherInvitation[],
  students: Student[],
  attendanceRecords: AttendanceRecord[],
  holidays: Holiday[],
  academicYears: AcademicYearRecord[] = [],
  actorRole: UserRole = 'school_admin'
): Promise<void> {
  const isPrincipalActor = actorRole === 'principal';
  const inactiveEmails = new Set<string>();
  for (const t of teachers) {
    if (!t.active && t.email) inactiveEmails.add(sanitizeEmail(t.email));
  }
  for (const u of schoolUsers) {
    if (!u.active && u.email) inactiveEmails.add(sanitizeEmail(u.email));
  }

  let allManagerEmails: string[];
  if (isPrincipalActor) {
    allManagerEmails = Array.from(
      new Set((school.managerEmails || []).map((em) => sanitizeEmail(em)).filter(Boolean))
    ).slice(0, LIMITS.MAX_MANAGER_EMAILS);
  } else {
    const managerEmailSet = new Set<string>();
    const adminUser = schoolUsers.find((u) => u.uid === school.adminUid);
    if (adminUser?.email && adminUser.active !== false) {
      managerEmailSet.add(sanitizeEmail(adminUser.email));
    }
    for (const u of schoolUsers) {
      if (u.active && (u.role === 'school_admin' || u.role === 'principal') && u.email) {
        managerEmailSet.add(sanitizeEmail(u.email));
      }
    }
    for (const t of teachers) {
      if (t.active && t.role === 'principal' && t.email) {
        managerEmailSet.add(sanitizeEmail(t.email));
      }
    }
    for (const inv of invitations) {
      if (
        inv.status === 'pending' &&
        (inv.role === 'school_admin' || inv.role === 'principal') &&
        inv.email
      ) {
        managerEmailSet.add(sanitizeEmail(inv.email));
      }
    }
    allManagerEmails = Array.from(managerEmailSet).slice(0, LIMITS.MAX_MANAGER_EMAILS);
  }

  const allMemberEmails = Array.from(
    new Set([
      ...allManagerEmails,
      ...teachers.filter((t) => t.active && t.email).map((t) => sanitizeEmail(t.email)),
      ...schoolUsers.filter((u) => u.active && u.email).map((u) => sanitizeEmail(u.email)),
      ...invitations
        .filter((i) => i.status === 'pending' && i.email)
        .map((i) => sanitizeEmail(i.email)),
    ])
  ).slice(0, LIMITS.MAX_MEMBER_EMAILS);

  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  if (
    !isPrincipalActor &&
    (!sameEmailArray(school.managerEmails, allManagerEmails) ||
      !sameEmailArray(school.memberEmails, allMemberEmails))
  ) {
    ops.push((b) =>
      b.update(doc(db, 'schools', school.id), {
        managerEmails: allManagerEmails,
        memberEmails: allMemberEmails,
        updatedAt: serverTimestamp(),
      })
    );
  }

  if (!isPrincipalActor) {
    for (const u of schoolUsers) {
      if (!sameEmailArray(u.managerEmails, allManagerEmails)) {
        ops.push((b) =>
          b.update(doc(db, 'users', u.uid), {
            managerEmails: allManagerEmails,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }
  }

  for (const t of teachers) {
    if (isPrincipalActor && t.role !== 'teacher') continue;
    if (!sameEmailArray(t.managerEmails, allManagerEmails)) {
      ops.push((b) =>
        b.update(doc(db, 'teachers', t.id), {
          managerEmails: allManagerEmails,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  for (const inv of invitations) {
    if (isPrincipalActor && inv.role !== 'teacher') continue;
    const expectedInvManagers = inv.email ? allManagerEmails : [];
    if (!sameEmailArray(inv.managerEmails, expectedInvManagers)) {
      ops.push((b) =>
        b.update(doc(db, 'invitations', inv.id), {
          managerEmails: expectedInvManagers,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  const classEmailMap = new Map<string, string[]>();
  for (const cls of classrooms) {
    const emailSet = new Set<string>();
    if (cls.teacherEmail) {
      const em = sanitizeEmail(cls.teacherEmail);
      const assignedTeacher = cls.teacherId
        ? teachers.find((t) => t.id === cls.teacherId)
        : teachers.find((t) => sanitizeEmail(t.email) === em);
      if (
        em &&
        !inactiveEmails.has(em) &&
        (!assignedTeacher || (assignedTeacher.active && assignedTeacher.role === 'teacher'))
      ) {
        emailSet.add(em);
      }
    }
    if (cls.createdByUid !== school.adminUid && cls.createdByEmail) {
      const creatorEm = sanitizeEmail(cls.createdByEmail);
      const creatorUser = schoolUsers.find((u) => sanitizeEmail(u.email) === creatorEm);
      if (
        creatorEm &&
        !inactiveEmails.has(creatorEm) &&
        (!creatorUser || (creatorUser.active && creatorUser.role === 'teacher'))
      ) {
        emailSet.add(creatorEm);
      }
    }
    for (const t of teachers) {
      if (
        t.active &&
        t.role === 'teacher' &&
        t.email &&
        (t.assignedClassIds.includes(cls.id) || t.assignedClassNames.includes(cls.name))
      ) {
        emailSet.add(sanitizeEmail(t.email));
      }
    }
    for (const u of schoolUsers) {
      if (
        u.active &&
        u.role === 'teacher' &&
        (u.assignedClassIds.includes(cls.id) || u.assignedClasses.includes(cls.name))
      ) {
        emailSet.add(sanitizeEmail(u.email));
      }
    }
    for (const inv of invitations) {
      if (
        inv.status === 'pending' &&
        inv.role === 'teacher' &&
        inv.email &&
        (inv.assignedClassIds.includes(cls.id) || inv.assignedClasses.includes(cls.name))
      ) {
        emailSet.add(sanitizeEmail(inv.email));
      }
    }
    const targetEmails = Array.from(emailSet).slice(0, LIMITS.MAX_TEACHER_EMAILS);
    classEmailMap.set(cls.id, targetEmails);
    classEmailMap.set(cls.name, targetEmails);

    if (
      !sameEmailArray(cls.teacherEmails, targetEmails) ||
      !sameEmailArray(cls.managerEmails, allManagerEmails)
    ) {
      ops.push((b) =>
        b.update(doc(db, 'classes', cls.id), {
          teacherEmails: targetEmails,
          managerEmails: allManagerEmails,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  for (const stu of students) {
    const targetEmails =
      classEmailMap.get(stu.classId) || classEmailMap.get(stu.className) || [];
    if (
      !sameEmailArray(stu.teacherEmails, targetEmails) ||
      !sameEmailArray(stu.managerEmails, allManagerEmails)
    ) {
      ops.push((b) =>
        b.update(doc(db, 'students', stu.id), {
          teacherEmails: targetEmails,
          managerEmails: allManagerEmails,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  for (const rec of attendanceRecords) {
    const targetEmails =
      classEmailMap.get(rec.classId) || classEmailMap.get(rec.className) || [];
    if (
      !sameEmailArray(rec.teacherEmails, targetEmails) ||
      !sameEmailArray(rec.managerEmails, allManagerEmails)
    ) {
      ops.push((b) =>
        b.update(doc(db, 'attendance', rec.id), {
          teacherEmails: targetEmails,
          managerEmails: allManagerEmails,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  for (const hol of holidays) {
    if (
      !sameEmailArray(hol.managerEmails, allManagerEmails) ||
      !sameEmailArray(hol.memberEmails, allMemberEmails)
    ) {
      ops.push((b) =>
        b.update(doc(db, 'holidays', hol.id), {
          managerEmails: allManagerEmails,
          memberEmails: allMemberEmails,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  for (const ay of academicYears) {
    if (
      !sameEmailArray(ay.managerEmails, allManagerEmails) ||
      !sameEmailArray(ay.memberEmails, allMemberEmails)
    ) {
      ops.push((b) =>
        b.update(doc(db, 'academicYears', ay.id), {
          managerEmails: allManagerEmails,
          memberEmails: allMemberEmails,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  if (ops.length === 0) return;

  const chunks = chunkArray(ops, 400);
  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const apply of chunk) {
        apply(batch);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `schools/${school.id}`);
  }
}

export async function saveClassroom(
  school: School,
  actorUid: string,
  actorEmail: string,
  actorRole: UserRole,
  input: {
    id?: string;
    name: string;
    academicYear: string;
    teacherId: string;
    teacherName: string;
    teacherEmail: string;
    colorKey: ClassColorKey;
  },
  existingClassrooms: Classroom[],
  teachers: TeacherRecord[],
  schoolUsers: UserProfile[],
  invitations: TeacherInvitation[],
  students: Student[],
  attendanceRecords: AttendanceRecord[]
): Promise<void> {
  const cleanName = sanitizeText(input.name, LIMITS.CLASS_NAME_MAX);
  const cleanTeacherName = sanitizeText(input.teacherName, LIMITS.TEACHER_NAME_MAX);
  const cleanTeacherEmail = sanitizeEmail(input.teacherEmail);
  const cleanActorEmail = sanitizeEmail(actorEmail);
  const isAdmin = actorRole === 'super_admin' || actorRole === 'school_admin';
  const isPrincipal = actorRole === 'principal';
  const isManager = isAdmin || isPrincipal;
  const isEdit = Boolean(input.id);
  const classId = input.id || generateSafeId('cls');
  const path = `classes/${classId}`;

  const previousClass = isEdit ? existingClassrooms.find((c) => c.id === classId) : undefined;
  const inactiveEmails = new Set<string>();
  for (const t of teachers) {
    if (!t.active && t.email) inactiveEmails.add(sanitizeEmail(t.email));
  }
  for (const u of schoolUsers) {
    if (!u.active && u.email) inactiveEmails.add(sanitizeEmail(u.email));
  }

  const teacherEmailSet = new Set<string>();
  if (!isManager) {
    for (const em of previousClass?.teacherEmails || []) {
      const clean = sanitizeEmail(em);
      if (clean && !inactiveEmails.has(clean)) teacherEmailSet.add(clean);
    }
    if (cleanActorEmail) {
      teacherEmailSet.add(cleanActorEmail);
    }
  }
  if (cleanTeacherEmail && !inactiveEmails.has(cleanTeacherEmail)) {
    teacherEmailSet.add(cleanTeacherEmail);
  }
  if (isManager) {
    for (const t of teachers) {
      if (
        t.active &&
        t.role === 'teacher' &&
        t.email &&
        (t.assignedClassIds.includes(classId) || (input.teacherId && t.id === input.teacherId))
      ) {
        teacherEmailSet.add(sanitizeEmail(t.email));
      }
    }
    for (const u of schoolUsers) {
      if (
        u.active &&
        u.role === 'teacher' &&
        (u.assignedClassIds.includes(classId) || u.assignedClasses.includes(cleanName))
      ) {
        teacherEmailSet.add(sanitizeEmail(u.email));
      }
    }
    for (const inv of invitations) {
      if (
        inv.status === 'pending' &&
        inv.role === 'teacher' &&
        inv.email &&
        (inv.assignedClassIds.includes(classId) || inv.assignedClasses.includes(cleanName))
      ) {
        teacherEmailSet.add(sanitizeEmail(inv.email));
      }
    }
  }

  const finalTeacherEmails = Array.from(teacherEmailSet).slice(0, LIMITS.MAX_TEACHER_EMAILS);

  try {
    if (isEdit && previousClass) {
      if (isAdmin) {
        await updateDoc(doc(db, 'classes', classId), {
          name: cleanName,
          academicYear: sanitizeText(input.academicYear, LIMITS.ACADEMIC_YEAR_MAX),
          teacherId: input.teacherId || '',
          teacherName: cleanTeacherName,
          teacherEmail: cleanTeacherEmail,
          teacherEmails: finalTeacherEmails,
          managerEmails: school.managerEmails,
          colorKey: input.colorKey,
          updatedAt: serverTimestamp(),
        });
      } else if (isPrincipal) {
        await updateDoc(doc(db, 'classes', classId), {
          teacherId: input.teacherId || '',
          teacherName: cleanTeacherName,
          teacherEmail: cleanTeacherEmail,
          teacherEmails: finalTeacherEmails,
          managerEmails: school.managerEmails,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'classes', classId), {
          name: cleanName,
          academicYear: sanitizeText(input.academicYear, LIMITS.ACADEMIC_YEAR_MAX),
          teacherName: cleanTeacherName,
          colorKey: input.colorKey,
          updatedAt: serverTimestamp(),
        });
      }

      const teacherEmailsChanged =
        isManager &&
        JSON.stringify([...(previousClass.teacherEmails || [])].sort()) !==
          JSON.stringify([...finalTeacherEmails].sort());

      const classRenamed = isAdmin || !isPrincipal ? previousClass.name !== cleanName : false;

      if (classRenamed || teacherEmailsChanged) {
        const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
        for (const stu of students) {
          if (stu.classId === classId || (!stu.classId && stu.className === previousClass.name)) {
            ops.push((b) =>
              b.update(doc(db, 'students', stu.id), {
                ...(classRenamed ? { className: cleanName } : {}),
                ...(teacherEmailsChanged ? { teacherEmails: finalTeacherEmails } : {}),
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
        for (const rec of attendanceRecords) {
          if (rec.classId === classId || (!rec.classId && rec.className === previousClass.name)) {
            ops.push((b) =>
              b.update(doc(db, 'attendance', rec.id), {
                ...(classRenamed ? { className: cleanName } : {}),
                ...(teacherEmailsChanged ? { teacherEmails: finalTeacherEmails } : {}),
                updatedAt: serverTimestamp(),
              })
            );
          }
        }
        if (classRenamed && isAdmin) {
          for (const t of teachers) {
            if (
              t.assignedClassIds.includes(classId) ||
              t.assignedClassNames.includes(previousClass.name)
            ) {
              const nextNames = Array.from(
                new Set(
                  t.assignedClassNames.map((n) => (n === previousClass.name ? cleanName : n))
                )
              );
              ops.push((b) =>
                b.update(doc(db, 'teachers', t.id), {
                  assignedClassNames: nextNames,
                  updatedAt: serverTimestamp(),
                })
              );
            }
          }
          for (const u of schoolUsers) {
            if (
              u.assignedClassIds.includes(classId) ||
              u.assignedClasses.includes(previousClass.name)
            ) {
              const nextClasses = Array.from(
                new Set(
                  u.assignedClasses.map((n) => (n === previousClass.name ? cleanName : n))
                )
              );
              ops.push((b) =>
                b.update(doc(db, 'users', u.uid), {
                  assignedClasses: nextClasses,
                  updatedAt: serverTimestamp(),
                })
              );
            }
          }
        }
        for (const chunk of chunkArray(ops, 400)) {
          const batch = writeBatch(db);
          for (const apply of chunk) apply(batch);
          await batch.commit();
        }
      }
    } else {
      await setDoc(doc(db, 'classes', classId), {
        id: classId,
        schoolId: school.id,
        adminUid: school.adminUid,
        managerEmails: school.managerEmails,
        name: cleanName,
        academicYear: sanitizeText(input.academicYear, LIMITS.ACADEMIC_YEAR_MAX),
        teacherId: input.teacherId || '',
        teacherName: cleanTeacherName,
        teacherEmail: cleanTeacherEmail,
        teacherEmails: finalTeacherEmails,
        createdByUid: actorUid,
        createdByEmail: cleanActorEmail,
        colorKey: input.colorKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteClassroomRecord(classId: string): Promise<void> {
  const path = `classes/${classId}`;
  try {
    await deleteDoc(doc(db, 'classes', classId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveTeacherRecordAndSync(
  school: School,
  input: {
    id?: string;
    name: string;
    nip: string;
    phone: string;
    email: string;
    role: StaffRole;
    assignedClassIds: string[];
    canEditPastAttendance: boolean;
    canCreateClass: boolean;
    active: boolean;
  },
  classrooms: Classroom[],
  teachers: TeacherRecord[],
  schoolUsers: UserProfile[],
  invitations: TeacherInvitation[],
  students: Student[],
  attendanceRecords: AttendanceRecord[],
  holidays: Holiday[],
  academicYears: AcademicYearRecord[],
  actorRole: UserRole = 'school_admin'
): Promise<void> {
  const isEdit = Boolean(input.id);
  const teacherId = input.id || generateSafeId('tch');
  const path = `teachers/${teacherId}`;

  const cleanName = sanitizeText(input.name, LIMITS.TEACHER_NAME_MAX);
  const cleanNip = sanitizeText(input.nip, LIMITS.NIP_MAX);
  const cleanPhone = sanitizeText(input.phone, LIMITS.PHONE_MAX);
  const cleanEmail = sanitizeEmail(input.email);

  const selectedClasses = classrooms.filter((c) => input.assignedClassIds.includes(c.id));
  const assignedClassNames = selectedClasses.map((c) => c.name);
  const previousTeacher = isEdit ? teachers.find((t) => t.id === teacherId) : undefined;

  let linkedUid = previousTeacher?.linkedUid || '';
  if (cleanEmail) {
    const matchedUser = schoolUsers.find((u) => sanitizeEmail(u.email) === cleanEmail);
    if (matchedUser) {
      linkedUid = matchedUser.uid;
    } else if (previousTeacher && sanitizeEmail(previousTeacher.email) !== cleanEmail) {
      linkedUid = '';
    }
  } else {
    linkedUid = '';
  }

  const nextRecord: TeacherRecord = {
    id: teacherId,
    schoolId: school.id,
    adminUid: school.adminUid,
    managerEmails: school.managerEmails,
    name: cleanName,
    nip: cleanNip,
    phone: cleanPhone,
    email: cleanEmail,
    role: input.role,
    linkedUid,
    assignedClassIds: input.assignedClassIds,
    assignedClassNames,
    canEditPastAttendance: input.canEditPastAttendance,
    canCreateClass: input.canCreateClass,
    active: input.active,
  };

  try {
    if (isEdit) {
      await updateDoc(doc(db, 'teachers', teacherId), {
        name: cleanName,
        nip: cleanNip,
        phone: cleanPhone,
        email: cleanEmail,
        role: input.role,
        linkedUid,
        assignedClassIds: input.assignedClassIds,
        assignedClassNames,
        canEditPastAttendance: input.canEditPastAttendance,
        canCreateClass: input.canCreateClass,
        active: input.active,
        managerEmails: school.managerEmails,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'teachers', teacherId), {
        ...nextRecord,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const prevEmail = previousTeacher ? sanitizeEmail(previousTeacher.email) : '';
    const nextInvitations = [...invitations];

    for (let i = 0; i < nextInvitations.length; i++) {
      const inv = nextInvitations[i];
      if (inv.status !== 'pending') continue;
      const invEmail = sanitizeEmail(inv.email);
      const matchesTeacher =
        inv.teacherId === teacherId ||
        (prevEmail !== '' && invEmail === prevEmail) ||
        (cleanEmail !== '' && invEmail === cleanEmail);
      if (!matchesTeacher) continue;

      const shouldRevoke =
        !input.active ||
        Boolean(linkedUid) ||
        !cleanEmail ||
        invEmail !== cleanEmail;

      if (shouldRevoke) {
        await updateDoc(doc(db, 'invitations', inv.id), {
          status: 'revoked',
          updatedAt: serverTimestamp(),
        });
        nextInvitations[i] = {
          ...inv,
          status: 'revoked',
        };
      }
    }

    if (cleanEmail && !linkedUid && input.active) {
      const existingPending = nextInvitations.find(
        (inv) =>
          inv.status === 'pending' &&
          (inv.teacherId === teacherId || sanitizeEmail(inv.email) === cleanEmail)
      );
      if (existingPending && sanitizeEmail(existingPending.email) === cleanEmail) {
        await updateDoc(doc(db, 'invitations', existingPending.id), {
          teacherId,
          teacherName: cleanName,
          role: input.role,
          assignedClassIds: input.assignedClassIds,
          assignedClasses: assignedClassNames,
          canEditPastAttendance: input.canEditPastAttendance,
          canCreateClass: input.canCreateClass,
          updatedAt: serverTimestamp(),
        });
        const idx = nextInvitations.findIndex((i) => i.id === existingPending.id);
        if (idx >= 0) {
          nextInvitations[idx] = {
            ...nextInvitations[idx],
            teacherId,
            teacherName: cleanName,
            role: input.role,
            assignedClassIds: input.assignedClassIds,
            assignedClasses: assignedClassNames,
          };
        }
      } else {
        const inviteId = generateSafeId('inv');
        const newInvite: TeacherInvitation = {
          id: inviteId,
          schoolId: school.id,
          schoolName: school.name,
          adminUid: school.adminUid,
          managerEmails: school.managerEmails,
          teacherId,
          email: cleanEmail,
          teacherName: cleanName,
          role: input.role,
          assignedClassIds: input.assignedClassIds,
          assignedClasses: assignedClassNames,
          canEditPastAttendance: input.canEditPastAttendance,
          canCreateClass: input.canCreateClass,
          status: 'pending',
          acceptedByUid: '',
        };
        await setDoc(doc(db, 'invitations', inviteId), {
          ...newInvite,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        nextInvitations.push(newInvite);
      }
    }

    const nextUsers = [...schoolUsers];
    if (
      previousTeacher?.linkedUid &&
      previousTeacher.linkedUid !== linkedUid &&
      previousTeacher.linkedUid !== school.adminUid
    ) {
      const prevIdx = nextUsers.findIndex((u) => u.uid === previousTeacher.linkedUid);
      const prevUser = prevIdx >= 0 ? nextUsers[prevIdx] : undefined;
      if (!prevUser || prevUser.role !== 'school_admin') {
        await updateDoc(doc(db, 'users', previousTeacher.linkedUid), {
          teacherId: '',
          assignedClassIds: [],
          assignedClasses: [],
          active: false,
          updatedAt: serverTimestamp(),
        });
        if (prevIdx >= 0) {
          nextUsers[prevIdx] = {
            ...nextUsers[prevIdx],
            teacherId: '',
            assignedClassIds: [],
            assignedClasses: [],
            active: false,
          };
        }
      }
    }

    if (linkedUid && linkedUid !== school.adminUid) {
      const idx = nextUsers.findIndex((u) => u.uid === linkedUid);
      if (idx >= 0) {
        await updateDoc(doc(db, 'users', linkedUid), {
          teacherId,
          displayName: cleanName,
          role: input.role,
          assignedClassIds: input.assignedClassIds,
          assignedClasses: assignedClassNames,
          canEditPastAttendance: input.canEditPastAttendance,
          canCreateClass: input.canCreateClass,
          active: input.active,
          updatedAt: serverTimestamp(),
        });
        nextUsers[idx] = {
          ...nextUsers[idx],
          teacherId,
          displayName: cleanName,
          role: input.role,
          assignedClassIds: input.assignedClassIds,
          assignedClasses: assignedClassNames,
          canEditPastAttendance: input.canEditPastAttendance,
          canCreateClass: input.canCreateClass,
          active: input.active,
        };
      }
    }

    const nextTeachers = isEdit
      ? teachers.map((t) => (t.id === teacherId ? nextRecord : t))
      : [...teachers, nextRecord];

    await syncAccessAcrossSchool(
      school,
      classrooms,
      nextTeachers,
      nextUsers,
      nextInvitations,
      students,
      attendanceRecords,
      holidays,
      academicYears,
      actorRole
    );
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteTeacherRecordAndSync(
  school: School,
  teacher: TeacherRecord,
  classrooms: Classroom[],
  teachers: TeacherRecord[],
  schoolUsers: UserProfile[],
  invitations: TeacherInvitation[],
  students: Student[],
  attendanceRecords: AttendanceRecord[],
  holidays: Holiday[],
  academicYears: AcademicYearRecord[],
  actorRole: UserRole = 'school_admin'
): Promise<void> {
  const path = `teachers/${teacher.id}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacher.id));

    for (const inv of invitations) {
      if (
        inv.status === 'pending' &&
        (inv.teacherId === teacher.id ||
          (teacher.email && sanitizeEmail(inv.email) === sanitizeEmail(teacher.email)))
      ) {
        await updateDoc(doc(db, 'invitations', inv.id), {
          status: 'revoked',
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (teacher.linkedUid && teacher.linkedUid !== school.adminUid) {
      await updateDoc(doc(db, 'users', teacher.linkedUid), {
        active: false,
        assignedClassIds: [],
        assignedClasses: [],
        updatedAt: serverTimestamp(),
      });
    }

    const remainingTeachers = teachers.filter((t) => t.id !== teacher.id);
    const updatedUsers = schoolUsers.map((u) =>
      u.uid === teacher.linkedUid
        ? { ...u, active: false, assignedClassIds: [], assignedClasses: [] }
        : u
    );
    const updatedInvites = invitations.map((inv) =>
      inv.teacherId === teacher.id ? { ...inv, status: 'revoked' as const } : inv
    );

    await syncAccessAcrossSchool(
      school,
      classrooms,
      remainingTeachers,
      updatedUsers,
      updatedInvites,
      students,
      attendanceRecords,
      holidays,
      academicYears,
      actorRole
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStudent(
  school: School,
  actorRole: UserRole,
  classrooms: Classroom[],
  teachers: TeacherRecord[],
  schoolUsers: UserProfile[],
  invitations: TeacherInvitation[],
  input: {
    id?: string;
    name: string;
    studentNumber: string;
    classId: string;
    className: string;
    academicYear: string;
    parentName: string;
    status: 'active' | 'inactive';
  }
): Promise<void> {
  const isAdmin = actorRole === 'super_admin' || actorRole === 'school_admin';
  const isEdit = Boolean(input.id);
  const studentId = input.id || generateSafeId('stu');
  const path = `students/${studentId}`;
  const teacherEmails = computeTeacherEmailsForClass(
    input.classId,
    input.className,
    classrooms,
    teachers,
    schoolUsers,
    invitations
  );

  try {
    if (isEdit) {
      if (isAdmin) {
        await updateDoc(doc(db, 'students', studentId), {
          name: sanitizeText(input.name, LIMITS.STUDENT_NAME_MAX),
          studentNumber: sanitizeText(input.studentNumber, LIMITS.STUDENT_NUMBER_MAX),
          classId: input.classId,
          className: sanitizeText(input.className, LIMITS.CLASS_NAME_MAX),
          academicYear: sanitizeText(input.academicYear, LIMITS.ACADEMIC_YEAR_MAX),
          parentName: sanitizeText(input.parentName, LIMITS.PARENT_NAME_MAX),
          status: input.status,
          teacherEmails,
          managerEmails: school.managerEmails,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'students', studentId), {
          name: sanitizeText(input.name, LIMITS.STUDENT_NAME_MAX),
          studentNumber: sanitizeText(input.studentNumber, LIMITS.STUDENT_NUMBER_MAX),
          className: sanitizeText(input.className, LIMITS.CLASS_NAME_MAX),
          academicYear: sanitizeText(input.academicYear, LIMITS.ACADEMIC_YEAR_MAX),
          parentName: sanitizeText(input.parentName, LIMITS.PARENT_NAME_MAX),
          status: input.status,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(doc(db, 'students', studentId), {
        id: studentId,
        schoolId: school.id,
        adminUid: school.adminUid,
        managerEmails: school.managerEmails,
        teacherEmails,
        name: sanitizeText(input.name, LIMITS.STUDENT_NAME_MAX),
        studentNumber: sanitizeText(input.studentNumber, LIMITS.STUDENT_NUMBER_MAX),
        classId: input.classId,
        className: sanitizeText(input.className, LIMITS.CLASS_NAME_MAX),
        academicYear: sanitizeText(input.academicYear, LIMITS.ACADEMIC_YEAR_MAX),
        parentName: sanitizeText(input.parentName, LIMITS.PARENT_NAME_MAX),
        status: input.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteStudentRecord(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveAttendanceBatch(
  school: School,
  actorUid: string,
  actorName: string,
  dateStr: string,
  entries: Array<{
    student: Student;
    status: AttendanceStatus;
    notes: string;
    method?: 'manual' | 'qr';
    existingRecord?: AttendanceRecord;
  }>
): Promise<void> {
  const path = 'attendance';
  const cleanActorName = sanitizeText(actorName || 'Guru', LIMITS.DISPLAY_NAME_MAX);
  const chunks = chunkArray(entries, 400);

  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const item of chunk) {
        const recordId = `${dateStr}_${item.student.id}`;
        const ref = doc(db, 'attendance', recordId);
        const cleanNotes = sanitizeText(item.notes, LIMITS.NOTES_MAX);
        const method: 'manual' | 'qr' = item.method === 'qr' ? 'qr' : 'manual';

        if (item.existingRecord) {
          batch.update(ref, {
            status: item.status,
            notes: cleanNotes,
            method,
            recordedByUid: actorUid,
            recordedByName: cleanActorName,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            id: recordId,
            schoolId: school.id,
            adminUid: school.adminUid,
            managerEmails: school.managerEmails,
            teacherEmails: item.student.teacherEmails || [],
            studentId: item.student.id,
            studentName: item.student.name,
            studentNumber: item.student.studentNumber,
            classId: item.student.classId || '',
            className: item.student.className,
            academicYear: item.student.academicYear,
            date: dateStr,
            status: item.status,
            notes: cleanNotes,
            method,
            recordedByUid: actorUid,
            recordedByName: cleanActorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAcademicYear(
  school: School,
  existingYears: AcademicYearRecord[],
  input: {
    id?: string;
    name: string;
    startDate: string;
    endDate: string;
    isActive: boolean;
  }
): Promise<void> {
  const isEdit = Boolean(input.id);
  const yearId = input.id || generateSafeId('ay');
  const cleanName = sanitizeText(input.name, LIMITS.ACADEMIC_YEAR_MAX);
  const path = `academicYears/${yearId}`;

  const batch = writeBatch(db);

  if (input.isActive) {
    for (const ay of existingYears) {
      if (ay.id !== yearId && ay.isActive) {
        batch.update(doc(db, 'academicYears', ay.id), {
          isActive: false,
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.update(doc(db, 'schools', school.id), {
      academicYear: cleanName,
      updatedAt: serverTimestamp(),
    });
  }

  if (isEdit) {
    batch.update(doc(db, 'academicYears', yearId), {
      name: cleanName,
      startDate: input.startDate,
      endDate: input.endDate,
      isActive: input.isActive,
      managerEmails: school.managerEmails,
      memberEmails: school.memberEmails,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(doc(db, 'academicYears', yearId), {
      id: yearId,
      schoolId: school.id,
      adminUid: school.adminUid,
      managerEmails: school.managerEmails,
      memberEmails: school.memberEmails,
      name: cleanName,
      startDate: input.startDate,
      endDate: input.endDate,
      isActive: input.isActive,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAcademicYear(academicYearId: string): Promise<void> {
  const path = `academicYears/${academicYearId}`;
  try {
    await deleteDoc(doc(db, 'academicYears', academicYearId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveHoliday(
  school: School,
  input: {
    date: string;
    name: string;
    type: HolidayType;
  },
  isUpdate: boolean
): Promise<void> {
  const holidayId = `${school.id}_${input.date}`;
  const path = `holidays/${holidayId}`;
  const cleanName = sanitizeText(input.name, LIMITS.HOLIDAY_NAME_MAX);
  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'holidays', holidayId), {
        name: cleanName,
        type: input.type,
        managerEmails: school.managerEmails,
        memberEmails: school.memberEmails,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'holidays', holidayId), {
        id: holidayId,
        schoolId: school.id,
        adminUid: school.adminUid,
        managerEmails: school.managerEmails,
        memberEmails: school.memberEmails,
        date: input.date,
        name: cleanName,
        type: input.type,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteHolidayRecord(schoolId: string, holidayDateOrId: string): Promise<void> {
  const holidayId = holidayDateOrId.startsWith(`${schoolId}_`)
    ? holidayDateOrId
    : `${schoolId}_${holidayDateOrId}`;
  const path = `holidays/${holidayId}`;
  try {
    await deleteDoc(doc(db, 'holidays', holidayId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateSchoolWeekendDays(
  schoolId: string,
  weekendDays: number[]
): Promise<void> {
  const path = `schools/${schoolId}`;
  const normalizedDays = Array.from(
    new Set(weekendDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
  ).sort((a, b) => a - b);
  try {
    await updateDoc(doc(db, 'schools', schoolId), {
      weekendDays: normalizedDays,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSchoolSettings(
  schoolId: string,
  input: {
    name: string;
    level?: SchoolLevel;
    principalName: string;
    adminName?: string;
    whatsapp?: string;
    npsn: string;
    address: string;
    academicYear: string;
    logoDataUrl: string;
    allowTeacherCreateClass: boolean;
    weekendDays: number[];
  }
): Promise<void> {
  const path = `schools/${schoolId}`;
  try {
    const snap = await getDoc(doc(db, 'schools', schoolId));
    const raw = snap.exists() ? (snap.data() as Record<string, unknown>) : {};
    const actorEmail = sanitizeEmail(auth.currentUser?.email || '');
    const actorUid = auth.currentUser?.uid || '';

    const cleanName = sanitizeText(input.name, LIMITS.SCHOOL_NAME_MAX);
    const patch: Record<string, unknown> = {
      name: cleanName,
      principalName: sanitizeText(input.principalName, LIMITS.PRINCIPAL_NAME_MAX),
      npsn: sanitizeText(input.npsn, LIMITS.NPSN_MAX),
      address: sanitizeText(input.address, LIMITS.ADDRESS_MAX),
      academicYear: sanitizeText(input.academicYear, LIMITS.ACADEMIC_YEAR_MAX),
      logoDataUrl: input.logoDataUrl,
      allowTeacherCreateClass: input.allowTeacherCreateClass,
      weekendDays: input.weekendDays,
      updatedAt: serverTimestamp(),
    };
    if (input.level && SCHOOL_LEVELS.includes(input.level)) {
      patch.level = input.level;
    }
    if (typeof input.adminName === 'string') {
      patch.adminName = sanitizeText(input.adminName, LIMITS.DISPLAY_NAME_MAX);
    }
    if (typeof input.whatsapp === 'string') {
      patch.whatsapp = sanitizeText(input.whatsapp, LIMITS.WHATSAPP_MAX);
    }

    if (!raw.id) patch.id = schoolId;
    if (!raw.adminUid && actorUid) patch.adminUid = actorUid;
    if (!raw.status) patch.status = 'active';
    if (!raw.createdAt) patch.createdAt = serverTimestamp();

    const currentManagers = Array.isArray(raw.managerEmails)
      ? (raw.managerEmails as string[])
      : [];
    const currentMembers = Array.isArray(raw.memberEmails)
      ? (raw.memberEmails as string[])
      : [];

    if (currentManagers.length === 0) {
      patch.managerEmails = actorEmail ? [actorEmail] : [];
    }
    if (currentMembers.length === 0) {
      patch.memberEmails =
        currentManagers.length > 0 ? currentManagers : actorEmail ? [actorEmail] : [];
    }

    await updateDoc(doc(db, 'schools', schoolId), patch);

    await setDoc(doc(db, 'schoolDirectories', schoolId), {
      id: schoolId,
      name: cleanName,
      status: raw.status === 'suspended' ? 'suspended' : 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOwnProfile(
  uid: string,
  teacherId: string,
  input: {
    displayName: string;
    nip: string;
    phone: string;
  }
): Promise<void> {
  const cleanName = sanitizeText(input.displayName, LIMITS.DISPLAY_NAME_MAX);
  const cleanNip = sanitizeText(input.nip, LIMITS.NIP_MAX);
  const cleanPhone = sanitizeText(input.phone, LIMITS.PHONE_MAX);

  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
    if (teacherId) {
      await updateDoc(doc(db, 'teachers', teacherId), {
        name: sanitizeText(cleanName, LIMITS.TEACHER_NAME_MAX),
        nip: cleanNip,
        phone: cleanPhone,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function seedInitialSchoolData(
  school: School,
  existingClassrooms: Classroom[],
  actorUid: string,
  actorName: string
): Promise<void> {
  const sampleRoster: Array<{ name: string; nis: string; className: string; parent: string }> = [
    { name: 'Aisyah Putri Rahmawati', nis: '2026001', className: 'K1 Rose', parent: 'Ibu Siti Aminah' },
    { name: 'Bima Pratama Wijaya', nis: '2026002', className: 'K1 Rose', parent: 'Bapak Hendra Wijaya' },
    { name: 'Citra Kirana Dewi', nis: '2026003', className: 'K1 Rose', parent: 'Ibu Ratna Sari' },
    { name: 'Daffa Alfarizi', nis: '2026004', className: 'K1 Rose', parent: 'Bapak Ahmad Fauzi' },
    { name: 'Elena Maharani', nis: '2026005', className: 'K2 Rose', parent: 'Ibu Lestari Putri' },
    { name: 'Farel Rizky Ramadhan', nis: '2026006', className: 'K2 Rose', parent: 'Bapak Budi Santoso' },
    { name: 'Gita Cahaya Ningsih', nis: '2026007', className: 'K2 Rose', parent: 'Ibu Maya Kusuma' },
    { name: 'Hafiz Maulana', nis: '2026008', className: 'K2 Rose', parent: 'Bapak Yusuf Hakim' },
    { name: 'Indira Nayla Putri', nis: '2026009', className: 'K1 Orchid', parent: 'Ibu Dewi Kartika' },
    { name: 'Jihan Alifa Zahra', nis: '2026010', className: 'K1 Orchid', parent: 'Bapak Arif Hidayat' },
    { name: 'Kenzo Alvaro', nis: '2026011', className: 'K1 Orchid', parent: 'Ibu Rina Gunawan' },
    { name: 'Larasati Permata', nis: '2026012', className: 'K1 Orchid', parent: 'Bapak Agus Salim' },
    { name: 'Mikael Sebastian', nis: '2026013', className: 'K2 Orchid', parent: 'Ibu Clara Natalia' },
    { name: 'Nadia Safitri', nis: '2026014', className: 'K2 Orchid', parent: 'Bapak Hasan Basri' },
    { name: 'Omar Syarifuddin', nis: '2026015', className: 'K2 Orchid', parent: 'Ibu Fitri Handayani' },
    { name: 'Putri Ayuningtyas', nis: '2026016', className: 'K2 Orchid', parent: 'Bapak Joko Susilo' },
  ];

  const today = new Date();
  const sampleDates: string[] = [];
  for (let offset = 10; offset >= 0; offset--) {
    const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    if (dt.getMonth() !== today.getMonth()) continue;
    if (school.weekendDays.includes(dt.getDay())) continue;
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    sampleDates.push(`${y}-${m}-${d}`);
  }
  if (sampleDates.length === 0) {
    sampleDates.push(getTodayLocalDateStr());
  }

  const classAndStudentOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  const attendanceOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  const classIdByName = new Map<string, string>();
  for (const c of existingClassrooms) {
    classIdByName.set(c.name, c.id);
  }
  for (const starter of DEFAULT_STARTER_CLASSES) {
    if (!classIdByName.has(starter.name)) {
      const cid = generateSafeId('cls');
      classIdByName.set(starter.name, cid);
      classAndStudentOps.push((b) =>
        b.set(doc(db, 'classes', cid), {
          id: cid,
          schoolId: school.id,
          adminUid: school.adminUid,
          managerEmails: school.managerEmails,
          name: starter.name,
          academicYear: school.academicYear,
          teacherId: '',
          teacherName: '',
          teacherEmail: '',
          teacherEmails: [],
          createdByUid: actorUid,
          createdByEmail: '',
          colorKey: starter.colorKey,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  sampleRoster.forEach((s, idx) => {
    const studentId = generateSafeId('stu');
    const classId = classIdByName.get(s.className) || '';
    classAndStudentOps.push((b) =>
      b.set(doc(db, 'students', studentId), {
        id: studentId,
        schoolId: school.id,
        adminUid: school.adminUid,
        managerEmails: school.managerEmails,
        teacherEmails: [],
        name: s.name,
        studentNumber: s.nis,
        classId,
        className: s.className,
        academicYear: school.academicYear,
        parentName: s.parent,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    sampleDates.forEach((dateStr, dIdx) => {
      const pattern = (idx + dIdx * 3) % 16;
      let status: AttendanceStatus = 'Hadir';
      let notes = '';
      if (pattern === 11) {
        status = 'Sakit';
        notes = 'Surat keterangan orang tua';
      } else if (pattern === 13) {
        status = 'Izin';
        notes = 'Acara keluarga';
      } else if (pattern === 15) {
        status = 'Alpa';
        notes = 'Belum ada konfirmasi';
      }

      const recordId = `${dateStr}_${studentId}`;
      attendanceOps.push((b) =>
        b.set(doc(db, 'attendance', recordId), {
          id: recordId,
          schoolId: school.id,
          adminUid: school.adminUid,
          managerEmails: school.managerEmails,
          teacherEmails: [],
          studentId,
          studentName: s.name,
          studentNumber: s.nis,
          classId,
          className: s.className,
          academicYear: school.academicYear,
          date: dateStr,
          status,
          notes,
          recordedByUid: actorUid,
          recordedByName: sanitizeText(actorName || 'Administrator', LIMITS.DISPLAY_NAME_MAX),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });
  });

  try {
    for (const chunk of chunkArray(classAndStudentOps, 400)) {
      const batch = writeBatch(db);
      for (const apply of chunk) {
        apply(batch);
      }
      await batch.commit();
    }
    for (const chunk of chunkArray(attendanceOps, 400)) {
      const batch = writeBatch(db);
      for (const apply of chunk) {
        apply(batch);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `schools/${school.id}`);
  }
}
