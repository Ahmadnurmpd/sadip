/**
 * Phase 0 Security Verification Test Runner for ABSENSI TK AI (Multi-Tenant SaaS)
 * Verifies all "Dirty Dozen" adversarial payloads against Firestore Security Rules
 * when executed with @firebase/rules-unit-testing against the Firestore Emulator.
 */

export interface DirtyDozenCase {
  id: string;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Unverified Email Spoofing',
    collectionPath: 'schools/school_a',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { auth: { uid: 'u1', token: { email: 'scherzocerry@gmail.com', email_verified: false } } },
  },
  {
    id: 'DD-02',
    name: 'Self-Assigned Super Admin / School Admin Escalation on UserProfile',
    collectionPath: 'users/teacher_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'super_admin', assignedClasses: ['K1 Rose', 'K2 Rose'] },
  },
  {
    id: 'DD-03',
    name: 'Cross-School Student Creation (School A Admin -> School B)',
    collectionPath: 'students/stu_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'stu_1', schoolId: 'school_b', adminUid: 'admin_a', className: 'K1 Rose' },
  },
  {
    id: 'DD-04',
    name: 'Principal Attempting Mutation on School Settings or Student',
    collectionPath: 'students/stu_1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    payload: { actorRole: 'principal', schoolId: 'school_a' },
  },
  {
    id: 'DD-05',
    name: 'Unauthorized Class Attendance by Teacher Outside Assigned Class',
    collectionPath: 'attendance/2026-11-29_stu_orchid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { schoolId: 'school_a', studentId: 'stu_orchid', className: 'K2 Orchid', status: 'Hadir', date: '2026-11-29' },
  },
  {
    id: 'DD-06',
    name: 'Non-Canonical Duplicate Attendance ID',
    collectionPath: 'attendance/duplicate_bypass_id',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'duplicate_bypass_id', schoolId: 'school_a', studentId: 'stu_1', date: '2026-11-29', status: 'Hadir' },
  },
  {
    id: 'DD-07',
    name: 'Cross-School Orphan Attendance Record',
    collectionPath: 'attendance/2026-11-29_stu_school_b',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: '2026-11-29_stu_school_b', schoolId: 'school_a', studentId: 'stu_school_b', date: '2026-11-29', status: 'Hadir' },
  },
  {
    id: 'DD-08',
    name: 'Cross-Tenant QR Token Creation',
    collectionPath: 'qrTokens/qr_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'qr_1', schoolId: 'school_b', classId: 'cls_b', purpose: 'student_checkin' },
  },
  {
    id: 'DD-09',
    name: 'Shadow Field Injection on Student',
    collectionPath: 'students/stu_shadow',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'stu_shadow', schoolId: 'school_a', name: 'Budi', isVerified: true, ghostField: 'hack' },
  },
  {
    id: 'DD-10',
    name: 'ID Poisoning with Oversized Document ID',
    collectionPath: `students/${'x'.repeat(200)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'x'.repeat(200), schoolId: 'school_a', name: 'Oversized' },
  },
  {
    id: 'DD-11',
    name: 'Client Timestamp Forgery on AcademicYearRecord',
    collectionPath: 'academicYears/ay_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { schoolId: 'school_a', name: '2026/2027', createdAt: '2020-01-01T00:00:00Z', updatedAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 'DD-12',
    name: 'Blanket Query Scraping on Users / Classes Collections',
    collectionPath: 'users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
];
