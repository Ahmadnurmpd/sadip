import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

const PROJECT_ID = 'sadip-security-validation';

let testEnv;

function verifiedAuth(uid, email) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: true,
  });
}

function unverifiedAuth(uid, email) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: false,
  });
}

async function seedFixtures() {
  const now = Timestamp.now();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();

    await setDoc(doc(db, 'schools', 'school_a'), {
      id: 'school_a',
      name: 'TK Harapan A',
      level: 'TK',
      principalName: 'Ibu Kepala A',
      adminName: 'Admin A',
      whatsapp: '08111111111',
      npsn: '100001',
      address: 'Jl. Melati No. 1',
      academicYear: '2026/2027',
      logoDataUrl: '',
      adminUid: 'admin_a',
      allowTeacherCreateClass: true,
      weekendDays: [0, 6],
      managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
      memberEmails: [
        'admin.a@sadip.test',
        'kepsek.a@sadip.test',
        'guru.a@sadip.test',
        'guru.nonaktif@sadip.test',
        'guru.pindah@sadip.test',
      ],
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'schools', 'school_b'), {
      id: 'school_b',
      name: 'TK Harapan B',
      level: 'TK',
      principalName: 'Ibu Kepala B',
      adminName: 'Admin B',
      whatsapp: '08222222222',
      npsn: '200002',
      address: 'Jl. Mawar No. 2',
      academicYear: '2026/2027',
      logoDataUrl: '',
      adminUid: 'admin_b',
      allowTeacherCreateClass: true,
      weekendDays: [0, 6],
      managerEmails: ['admin.b@sadip.test'],
      memberEmails: ['admin.b@sadip.test', 'guru.pindah@sadip.test'],
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });

    const users = [
      {
        uid: 'super_admin_1',
        email: 'scherzocerry@gmail.com',
        displayName: 'Super Admin SADIP',
        schoolId: '',
        schoolName: '',
        adminUid: '',
        inviteId: '',
        teacherId: '',
        managerEmails: [],
        role: 'super_admin',
        assignedClassIds: [],
        assignedClasses: [],
        canEditPastAttendance: true,
        canCreateClass: true,
        active: true,
      },
      {
        uid: 'admin_a',
        email: 'admin.a@sadip.test',
        displayName: 'Admin Sekolah A',
        schoolId: 'school_a',
        schoolName: 'TK Harapan A',
        adminUid: 'admin_a',
        inviteId: '',
        teacherId: '',
        managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
        role: 'school_admin',
        assignedClassIds: ['cls_a1'],
        assignedClasses: ['TK A Melati'],
        canEditPastAttendance: true,
        canCreateClass: true,
        active: true,
      },
      {
        uid: 'admin_b',
        email: 'admin.b@sadip.test',
        displayName: 'Admin Sekolah B',
        schoolId: 'school_b',
        schoolName: 'TK Harapan B',
        adminUid: 'admin_b',
        inviteId: '',
        teacherId: '',
        managerEmails: ['admin.b@sadip.test'],
        role: 'school_admin',
        assignedClassIds: ['cls_b1'],
        assignedClasses: ['TK B Mawar'],
        canEditPastAttendance: true,
        canCreateClass: true,
        active: true,
      },
      {
        uid: 'principal_a',
        email: 'kepsek.a@sadip.test',
        displayName: 'Kepala Sekolah A',
        schoolId: 'school_a',
        schoolName: 'TK Harapan A',
        adminUid: 'admin_a',
        inviteId: '',
        teacherId: '',
        managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
        role: 'principal',
        assignedClassIds: [],
        assignedClasses: [],
        canEditPastAttendance: false,
        canCreateClass: false,
        active: true,
      },
      {
        uid: 'teacher_a',
        email: 'guru.a@sadip.test',
        displayName: 'Guru Aktif A',
        schoolId: 'school_a',
        schoolName: 'TK Harapan A',
        adminUid: 'admin_a',
        inviteId: '',
        teacherId: 'tch_a1',
        managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
        role: 'teacher',
        assignedClassIds: ['cls_a1'],
        assignedClasses: ['TK A Melati'],
        canEditPastAttendance: false,
        canCreateClass: false,
        active: true,
      },
      {
        uid: 'teacher_inactive',
        email: 'guru.nonaktif@sadip.test',
        displayName: 'Guru Nonaktif',
        schoolId: 'school_a',
        schoolName: 'TK Harapan A',
        adminUid: 'admin_a',
        inviteId: '',
        teacherId: 'tch_a_inactive',
        managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
        role: 'teacher',
        assignedClassIds: [],
        assignedClasses: [],
        canEditPastAttendance: false,
        canCreateClass: false,
        active: false,
      },
      {
        uid: 'teacher_moved',
        email: 'guru.pindah@sadip.test',
        displayName: 'Guru Pindah ke B',
        schoolId: 'school_b',
        schoolName: 'TK Harapan B',
        adminUid: 'admin_b',
        inviteId: '',
        teacherId: 'tch_b_moved',
        managerEmails: ['admin.b@sadip.test'],
        role: 'teacher',
        assignedClassIds: ['cls_b1'],
        assignedClasses: ['TK B Mawar'],
        canEditPastAttendance: false,
        canCreateClass: false,
        active: true,
      },
    ];

    for (const u of users) {
      await setDoc(doc(db, 'users', u.uid), {
        ...u,
        createdAt: now,
        updatedAt: now,
      });
    }

    await setDoc(doc(db, 'classes', 'cls_a1'), {
      id: 'cls_a1',
      schoolId: 'school_a',
      adminUid: 'admin_a',
      managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
      name: 'TK A Melati',
      academicYear: '2026/2027',
      teacherId: 'tch_a1',
      teacherName: 'Guru Aktif A',
      teacherEmail: 'guru.a@sadip.test',
      // Deliberately retain stale emails from inactive/moved teachers to verify rules enforce users.active & users.schoolId
      teacherEmails: ['guru.a@sadip.test', 'guru.nonaktif@sadip.test', 'guru.pindah@sadip.test'],
      createdByUid: 'admin_a',
      createdByEmail: 'admin.a@sadip.test',
      colorKey: 'emerald',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'classes', 'cls_b1'), {
      id: 'cls_b1',
      schoolId: 'school_b',
      adminUid: 'admin_b',
      managerEmails: ['admin.b@sadip.test'],
      name: 'TK B Mawar',
      academicYear: '2026/2027',
      teacherId: 'tch_b_moved',
      teacherName: 'Guru Pindah ke B',
      teacherEmail: 'guru.pindah@sadip.test',
      teacherEmails: ['guru.pindah@sadip.test'],
      createdByUid: 'admin_b',
      createdByEmail: 'admin.b@sadip.test',
      colorKey: 'sky',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'students', 'stu_a1'), {
      id: 'stu_a1',
      schoolId: 'school_a',
      adminUid: 'admin_a',
      managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
      teacherEmails: ['guru.a@sadip.test', 'guru.nonaktif@sadip.test', 'guru.pindah@sadip.test'],
      name: 'Aisyah A',
      studentNumber: 'A001',
      classId: 'cls_a1',
      className: 'TK A Melati',
      academicYear: '2026/2027',
      parentName: 'Wali A',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'students', 'stu_b1'), {
      id: 'stu_b1',
      schoolId: 'school_b',
      adminUid: 'admin_b',
      managerEmails: ['admin.b@sadip.test'],
      teacherEmails: ['guru.pindah@sadip.test'],
      name: 'Budi B',
      studentNumber: 'B001',
      classId: 'cls_b1',
      className: 'TK B Mawar',
      academicYear: '2026/2027',
      parentName: 'Wali B',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'attendance', '2026-12-01_stu_a1'), {
      id: '2026-12-01_stu_a1',
      schoolId: 'school_a',
      adminUid: 'admin_a',
      managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
      teacherEmails: ['guru.a@sadip.test', 'guru.nonaktif@sadip.test', 'guru.pindah@sadip.test'],
      studentId: 'stu_a1',
      studentName: 'Aisyah A',
      studentNumber: 'A001',
      classId: 'cls_a1',
      className: 'TK A Melati',
      academicYear: '2026/2027',
      date: '2026-12-01',
      status: 'Hadir',
      notes: '',
      method: 'manual',
      recordedByUid: 'teacher_a',
      recordedByName: 'Guru Aktif A',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'attendance', '2026-12-01_stu_b1'), {
      id: '2026-12-01_stu_b1',
      schoolId: 'school_b',
      adminUid: 'admin_b',
      managerEmails: ['admin.b@sadip.test'],
      teacherEmails: ['guru.pindah@sadip.test'],
      studentId: 'stu_b1',
      studentName: 'Budi B',
      studentNumber: 'B001',
      classId: 'cls_b1',
      className: 'TK B Mawar',
      academicYear: '2026/2027',
      date: '2026-12-01',
      status: 'Hadir',
      notes: '',
      method: 'manual',
      recordedByUid: 'admin_b',
      recordedByName: 'Admin B',
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'teachers', 'tch_a1'), {
      id: 'tch_a1',
      schoolId: 'school_a',
      adminUid: 'admin_a',
      managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
      name: 'Guru Aktif A',
      nip: '12345',
      phone: '0811',
      email: 'guru.a@sadip.test',
      role: 'teacher',
      linkedUid: 'teacher_a',
      assignedClassIds: ['cls_a1'],
      assignedClassNames: ['TK A Melati'],
      canEditPastAttendance: false,
      canCreateClass: false,
      active: true,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'teachers', 'tch_a_inactive'), {
      id: 'tch_a_inactive',
      schoolId: 'school_a',
      adminUid: 'admin_a',
      managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
      name: 'Guru Nonaktif',
      nip: '12346',
      phone: '0812',
      email: 'guru.nonaktif@sadip.test',
      role: 'teacher',
      linkedUid: 'teacher_inactive',
      assignedClassIds: [],
      assignedClassNames: [],
      canEditPastAttendance: false,
      canCreateClass: false,
      active: false,
      createdAt: now,
      updatedAt: now,
    });

    await setDoc(doc(db, 'teachers', 'tch_a_moved'), {
      id: 'tch_a_moved',
      schoolId: 'school_a',
      adminUid: 'admin_a',
      managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
      name: 'Guru Eks Sekolah A',
      nip: '12347',
      phone: '0813',
      email: 'guru.pindah@sadip.test',
      role: 'teacher',
      linkedUid: 'teacher_moved',
      assignedClassIds: ['cls_a1'],
      assignedClassNames: ['TK A Melati'],
      canEditPastAttendance: false,
      canCreateClass: false,
      active: true,
      createdAt: now,
      updatedAt: now,
    });
  });
}

describe('SADIP Multi-School Security Rules Validation', () => {
  before(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: readFileSync('firestore.rules', 'utf8'),
      },
    });
    await testEnv.clearFirestore();
    await seedFixtures();
  });

  after(async () => {
    await testEnv.cleanup();
  });

  it('1. Admin Sekolah A cannot read, create, update, or delete Sekolah B data', async () => {
    const db = verifiedAuth('admin_a', 'admin.a@sadip.test').firestore();
    await assertSucceeds(getDoc(doc(db, 'schools', 'school_a')));
    await assertFails(getDoc(doc(db, 'schools', 'school_b')));
    await assertFails(getDoc(doc(db, 'students', 'stu_b1')));
    await assertFails(
      getDocs(query(collection(db, 'students'), where('schoolId', '==', 'school_b')))
    );
    await assertFails(
      setDoc(doc(db, 'students', 'stu_b_forged'), {
        id: 'stu_b_forged',
        schoolId: 'school_b',
        adminUid: 'admin_b',
        managerEmails: ['admin.b@sadip.test'],
        teacherEmails: [],
        name: 'Forged Student',
        studentNumber: 'X999',
        classId: 'cls_b1',
        className: 'TK B Mawar',
        academicYear: '2026/2027',
        parentName: '',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, 'students', 'stu_b1'), { name: 'Tampered', updatedAt: serverTimestamp() })
    );
    await assertFails(deleteDoc(doc(db, 'students', 'stu_b1')));
  });

  it('2. Admin Sekolah B cannot read, create, update, or delete Sekolah A data', async () => {
    const db = verifiedAuth('admin_b', 'admin.b@sadip.test').firestore();
    await assertSucceeds(getDoc(doc(db, 'schools', 'school_b')));
    await assertFails(getDoc(doc(db, 'schools', 'school_a')));
    await assertFails(getDoc(doc(db, 'classes', 'cls_a1')));
    await assertFails(getDoc(doc(db, 'students', 'stu_a1')));
    await assertFails(
      updateDoc(doc(db, 'classes', 'cls_a1'), { name: 'Hacked', updatedAt: serverTimestamp() })
    );
    await assertFails(deleteDoc(doc(db, 'attendance', '2026-12-01_stu_a1')));
  });

  it('3. Deactivated teacher immediately loses all School A read/write access', async () => {
    const db = verifiedAuth('teacher_inactive', 'guru.nonaktif@sadip.test').firestore();
    await assertFails(getDoc(doc(db, 'schools', 'school_a')));
    await assertFails(getDoc(doc(db, 'classes', 'cls_a1')));
    await assertFails(getDoc(doc(db, 'students', 'stu_a1')));
    await assertFails(getDoc(doc(db, 'attendance', '2026-12-01_stu_a1')));
    await assertFails(
      updateDoc(doc(db, 'teachers', 'tch_a_inactive'), {
        name: 'Bypass',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(db, 'users', 'teacher_inactive'), {
        displayName: 'Bypass',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('4. Teacher moved to Sekolah B loses all access to Sekolah A', async () => {
    const db = verifiedAuth('teacher_moved', 'guru.pindah@sadip.test').firestore();
    await assertSucceeds(getDoc(doc(db, 'students', 'stu_b1')));
    await assertFails(getDoc(doc(db, 'schools', 'school_a')));
    await assertFails(getDoc(doc(db, 'classes', 'cls_a1')));
    await assertFails(getDoc(doc(db, 'students', 'stu_a1')));
    await assertFails(getDoc(doc(db, 'attendance', '2026-12-01_stu_a1')));
    await assertFails(
      updateDoc(doc(db, 'teachers', 'tch_a_moved'), {
        name: 'Old School Edit',
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('5. Principal only accesses own school read-only and cannot mutate school settings or students', async () => {
    const db = verifiedAuth('principal_a', 'kepsek.a@sadip.test').firestore();
    await assertSucceeds(getDoc(doc(db, 'schools', 'school_a')));
    await assertSucceeds(getDoc(doc(db, 'students', 'stu_a1')));
    await assertFails(getDoc(doc(db, 'schools', 'school_b')));
    await assertFails(getDoc(doc(db, 'students', 'stu_b1')));
    await assertFails(
      updateDoc(doc(db, 'schools', 'school_a'), { name: 'Changed', updatedAt: serverTimestamp() })
    );
    await assertFails(deleteDoc(doc(db, 'students', 'stu_a1')));
  });

  it('6. Super Admin accesses platform supervision only and cannot read/write student PII', async () => {
    const db = verifiedAuth('super_admin_1', 'scherzocerry@gmail.com').firestore();
    await assertSucceeds(getDocs(collection(db, 'schools')));
    await assertSucceeds(getDoc(doc(db, 'classes', 'cls_a1')));
    await assertFails(getDoc(doc(db, 'students', 'stu_a1')));
    await assertFails(
      getDocs(query(collection(db, 'students'), where('schoolId', '==', 'school_a')))
    );
    await assertFails(getDoc(doc(db, 'attendance', '2026-12-01_stu_a1')));
    await assertFails(
      getDocs(query(collection(db, 'attendance'), where('schoolId', '==', 'school_a')))
    );
  });

  it('7. Cross-school student QR/ID cannot be used to record attendance', async () => {
    const db = verifiedAuth('admin_a', 'admin.a@sadip.test').firestore();
    await assertFails(
      setDoc(doc(db, 'attendance', '2026-12-01_stu_b1'), {
        id: '2026-12-01_stu_b1',
        schoolId: 'school_a',
        adminUid: 'admin_a',
        managerEmails: ['admin.a@sadip.test', 'kepsek.a@sadip.test'],
        teacherEmails: [],
        studentId: 'stu_b1',
        studentName: 'Budi B',
        studentNumber: 'B001',
        classId: 'cls_a1',
        className: 'TK A Melati',
        academicYear: '2026/2027',
        date: '2026-12-01',
        status: 'Hadir',
        notes: 'Scan QR Sekolah B',
        method: 'qr',
        recordedByUid: 'admin_a',
        recordedByName: 'Admin A',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('8. Unauthenticated and email-unverified users are denied', async () => {
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(unauthDb, 'schools', 'school_a')));
    await assertFails(getDoc(doc(unauthDb, 'students', 'stu_a1')));

    const unverifiedDb = unverifiedAuth('admin_a', 'admin.a@sadip.test').firestore();
    await assertFails(getDoc(doc(unverifiedDb, 'schools', 'school_a')));
    await assertFails(getDoc(doc(unverifiedDb, 'students', 'stu_a1')));
  });
});
