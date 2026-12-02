# Security Specification — ABSENSI TK AI (Multi-Tenant SaaS)

## 1. Data Invariants
1. **Strict Multi-Tenant School Isolation (`schoolId`)**: Every document in `classes`, `students`, `attendance`, `academicYears`, `holidays`, `qrTokens`, `teachers`, and `invitations` belongs strictly to one `schoolId`. Users with role `school_admin`, `principal`, or `teacher` can only access documents whose `schoolId` matches `/users/$(request.auth.uid).schoolId`.
2. **4-Tier Role Hierarchy (`super_admin`, `school_admin`, `principal`, `teacher`)**:
   - `super_admin`: Global platform administrator managing all registered schools.
   - `school_admin`: Full management of their own school identity, principal info, academic years, holidays, teachers, classes, students, attendance, and reports.
   - `principal`: Read-only school-wide visibility across all classes, teachers, students, attendance, academic years, and reports for their `schoolId`. Cannot mutate school settings, user roles, or delete records.
   - `teacher`: Scoped strictly to classes assigned to them (`teacherEmails` / `assignedClassIds` / `assignedClasses`) within their `schoolId`. Cannot edit/delete other teachers' classes, and can only create classes when both `school.allowTeacherCreateClass` and `user.canCreateClass` are `true`.
3. **Zero Privilege Escalation**: Users cannot self-assign `super_admin`, `school_admin`, or `principal` on existing schools. Joining an existing school requires an authentic pending invitation in `/invitations/{inviteId}` matching `request.auth.token.email.lower()` and exact role/class fields.
4. **Duplicate Attendance & Holiday Collision Prevention**: Attendance IDs must match `^\d{4}-\d{2}-\d{2}_[a-zA-Z0-9_\-]+$` (`date + '_' + studentId`) referencing a student in the same `schoolId`. Holiday IDs must match `schoolId + '_' + date`.
5. **QR Tokens Locked Down Before Feature Rollout**: `/qrTokens/{tokenId}` requires verified auth, strict `schoolId` isolation, strict schema validation, and authorized class/admin ownership.
6. **Temporal, Immortality & Cost Guards**: `createdAt == request.time`, `updatedAt == request.time`, immutable `schoolId` / `id` / `adminUid`, and zero `get()`/`exists()` inside `allow list` rules.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated or unverified (`email_verified: false`) read/write on any collection -> `PERMISSION_DENIED`.
2. `teacher` or `principal` updating their own `/users/{uid}.role` to `super_admin` or `school_admin` -> `PERMISSION_DENIED`.
3. `school_admin` of School A reading or writing `/classes`, `/students`, `/attendance`, `/academicYears`, `/holidays`, or `/qrTokens` with `schoolId: 'school_B'` -> `PERMISSION_DENIED`.
4. `principal` attempting to update `/schools/{schoolId}`, delete `/students/{id}`, or mutate `/users/{uid}` -> `PERMISSION_DENIED`.
5. `teacher` assigned to Class A attempting to update Class B, add a student to Class B, or record attendance for Class B -> `PERMISSION_DENIED`.
6. `teacher` attempting to create a class when `school.allowTeacherCreateClass == false` or `user.canCreateClass == false` -> `PERMISSION_DENIED`.
7. Creating `/attendance/{randomId}` not matching `date + '_' + studentId` or referencing a `studentId` from another school -> `PERMISSION_DENIED`.
8. Creating `/qrTokens/{id}` across schools or with missing `tokenHash`/`expiresAt` -> `PERMISSION_DENIED`.
9. Shadow field injection (`isAdmin: true`) on any create or update -> `PERMISSION_DENIED`.
10. Resource exhaustion / ID poisoning with 1,500-char ID or 5,000-char name -> `PERMISSION_DENIED`.
11. Client timestamp forgery (`createdAt` != `request.time`) -> `PERMISSION_DENIED`.
12. Blanket `list` scraping without matching `schoolId` and `adminUid` / `managerEmails` / `teacherEmails` / `memberEmails` -> `PERMISSION_DENIED`.
