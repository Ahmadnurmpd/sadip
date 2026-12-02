import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Edit3,
  FolderKanban,
  Lock,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  CLASS_COLOR_OPTIONS,
  getClassPalette,
  type ClassColorKey,
  type Classroom,
  type School,
  type Student,
  type TeacherRecord,
  type UserProfile,
} from '../types';
import { LIMITS, validateClassroomInput, validateStudentInput } from '../utils/validation';

interface ClassesViewProps {
  school: School;
  currentUser: UserProfile;
  classrooms: Classroom[];
  teachers: TeacherRecord[];
  students: Student[];
  onSaveClassroom: (input: {
    id?: string;
    name: string;
    academicYear: string;
    teacherId: string;
    teacherName: string;
    teacherEmail: string;
    colorKey: ClassColorKey;
  }) => Promise<void>;
  onDeleteClassroom: (classId: string) => Promise<void>;
  onSaveStudent: (input: {
    name: string;
    studentNumber: string;
    classId: string;
    className: string;
    academicYear: string;
    parentName: string;
    status: 'active' | 'inactive';
  }) => Promise<void>;
  onGoToAttendance: (className: string) => void;
}

export const ClassesView: React.FC<ClassesViewProps> = ({
  school,
  currentUser,
  classrooms,
  teachers,
  students,
  onSaveClassroom,
  onDeleteClassroom,
  onSaveStudent,
  onGoToAttendance,
}) => {
  const hasStudentPiiAuthority = currentUser.role !== 'super_admin';
  const isAdmin = currentUser.role === 'super_admin' || currentUser.role === 'school_admin';
  const isPrincipal = currentUser.role === 'principal';
  const canCreateClass =
    isAdmin || (!isPrincipal && school.allowTeacherCreateClass && currentUser.canCreateClass);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<Classroom | null>(null);
  const [className, setClassName] = useState('');
  const [academicYear, setAcademicYear] = useState(school.academicYear);
  const [teacherId, setTeacherId] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [teacherEmail, setTeacherEmail] = useState('');
  const [colorKey, setColorKey] = useState<ClassColorKey>('emerald');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Quick add student modal
  const [studentModalClass, setStudentModalClass] = useState<Classroom | null>(null);
  const [stuName, setStuName] = useState('');
  const [stuNis, setStuNis] = useState('');
  const [stuParent, setStuParent] = useState('');
  const [stuError, setStuError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Classroom | null>(null);

  const sortedClasses = useMemo(
    () => [...classrooms].sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [classrooms]
  );

  const studentCountByClass = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of students) {
      if (s.status !== 'active') continue;
      const key = s.classId || s.className;
      counts.set(key, (counts.get(key) || 0) + 1);
      if (s.classId) {
        counts.set(s.className, (counts.get(s.className) || 0) + 1);
      }
    }
    return counts;
  }, [students]);

  const openCreateModal = () => {
    setEditingClass(null);
    setClassName('');
    setAcademicYear(school.academicYear);
    setTeacherId(currentUser.teacherId || '');
    setTeacherName(isAdmin ? '' : currentUser.displayName);
    setTeacherEmail(isAdmin ? '' : currentUser.email);
    setColorKey('emerald');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (cls: Classroom) => {
    setEditingClass(cls);
    setClassName(cls.name);
    setAcademicYear(cls.academicYear);
    setTeacherId(cls.teacherId || '');
    setTeacherName(cls.teacherName || '');
    setTeacherEmail(cls.teacherEmail || '');
    setColorKey(cls.colorKey || 'emerald');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSelectTeacherFromDirectory = (selectedId: string) => {
    setTeacherId(selectedId);
    const found = teachers.find((t) => t.id === selectedId);
    if (found) {
      setTeacherName(found.name);
      setTeacherEmail(found.email || '');
    }
  };

  const handleClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateClassroomInput({
      name: className,
      academicYear,
      teacherName,
    });
    if (err) {
      setFormError(err);
      return;
    }
    const normalizedName = className.trim().toLowerCase();
    const dup = classrooms.find(
      (c) => c.name.trim().toLowerCase() === normalizedName && c.id !== editingClass?.id
    );
    if (dup) {
      setFormError(`Nama kelas "${className.trim()}" sudah ada di sekolah ini.`);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await onSaveClassroom({
        id: editingClass?.id,
        name: className,
        academicYear,
        teacherId,
        teacherName,
        teacherEmail,
        colorKey,
      });
      setModalOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Gagal menyimpan kelas.');
    } finally {
      setSubmitting(false);
    }
  };

  const openQuickAddStudent = (cls: Classroom) => {
    setStudentModalClass(cls);
    setStuName('');
    setStuNis('');
    setStuParent('');
    setStuError(null);
  };

  const handleQuickAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentModalClass) return;
    const err = validateStudentInput({
      name: stuName,
      studentNumber: stuNis,
      className: studentModalClass.name,
      academicYear: studentModalClass.academicYear,
      parentName: stuParent,
    });
    if (err) {
      setStuError(err);
      return;
    }
    const normalizedNis = stuNis.trim().toLowerCase();
    const dup = students.find((s) => s.studentNumber.trim().toLowerCase() === normalizedNis);
    if (dup) {
      setStuError(`NIS "${stuNis.trim()}" sudah digunakan oleh ${dup.name}.`);
      return;
    }

    setSubmitting(true);
    setStuError(null);
    try {
      await onSaveStudent({
        name: stuName,
        studentNumber: stuNis,
        classId: studentModalClass.id,
        className: studentModalClass.name,
        academicYear: studentModalClass.academicYear,
        parentName: stuParent,
        status: 'active',
      });
      setStudentModalClass(null);
    } catch (error) {
      setStuError(error instanceof Error ? error.message : 'Gagal menambahkan siswa.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClass = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await onDeleteClassroom(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-violet-50/90 via-white to-purple-50/75 border border-violet-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-violet-700">
            SADIP · {school.name} · {isAdmin || isPrincipal ? 'Semua Kelas Sekolah' : 'Kelas yang Anda Kelola'}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
            Manajemen Kelas
          </h1>
        </div>
        {canCreateClass && (
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Kelas Baru</span>
          </button>
        )}
      </div>

      {!isPrincipal && !canCreateClass && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900">
          <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Pembuatan kelas baru oleh guru saat ini dibatasi oleh pengaturan sekolah. Anda tetap dapat mengelola siswa, absensi, dan nama kelas yang ditugaskan kepada Anda.
          </span>
        </div>
      )}

      {sortedClasses.length === 0 ? (
        <div className="bg-white border border-violet-200/80 rounded-2xl p-10 text-center space-y-3">
          <FolderKanban className="w-10 h-10 text-violet-300 mx-auto" />
          <div className="space-y-1">
            <p className="font-display text-base font-bold text-slate-900">
              Belum Ada Kelas Terdaftar
            </p>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              {canCreateClass
                ? 'Buat kelas pertama Anda dengan nama bebas (misalnya TK A Mawar, K1 Bintang, atau Kelompok Melati) dan tentukan nama guru kelasnya.'
                : 'Belum ada kelas yang ditugaskan kepada akun Anda. Hubungi Kepala Sekolah / Administrator.'}
            </p>
          </div>
          {canCreateClass && (
            <button
              type="button"
              onClick={openCreateModal}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Kelas Pertama</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sortedClasses.map((cls, idx) => {
            const palette = getClassPalette(cls.colorKey, idx);
            const stuCount =
              studentCountByClass.get(cls.id) ?? studentCountByClass.get(cls.name) ?? 0;
            const canDelete =
              hasStudentPiiAuthority &&
              !isPrincipal &&
              stuCount === 0 &&
              (isAdmin || cls.createdByUid === currentUser.uid);

            return (
              <div
                key={cls.id}
                className="bg-white border border-violet-200/75 rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div className={`h-1.5 w-full ${palette.bar}`} />
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-semibold ${palette.bg} ${palette.text}`}
                        >
                          TA {cls.academicYear}
                        </span>
                        <h2 className="font-display text-lg font-bold text-slate-900 mt-1.5 truncate">
                          {cls.name}
                        </h2>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(cls)}
                          aria-label={
                            isPrincipal ? `Atur guru kelas ${cls.name}` : `Edit kelas ${cls.name}`
                          }
                          title={isPrincipal ? 'Atur Guru Kelas' : 'Edit Kelas'}
                          className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100 transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cls)}
                            aria-label={`Hapus kelas ${cls.name}`}
                            title="Hapus Kelas"
                            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 text-xs text-slate-600">
                      <p>
                        <span className="text-slate-500">Guru Kelas:</span>{' '}
                        <span className="font-semibold text-slate-900">
                          {cls.teacherName || 'Belum ditentukan'}
                        </span>
                      </p>
                      <p className="tabular-nums flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-violet-500" />
                        <span>
                          {hasStudentPiiAuthority ? (
                            <>
                              <span className="font-semibold text-slate-900">{stuCount}</span> siswa aktif
                            </>
                          ) : (
                            'Data siswa dilindungi per sekolah'
                          )}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div
                    className={`grid ${
                      isPrincipal || !hasStudentPiiAuthority ? 'grid-cols-1' : 'grid-cols-2'
                    } gap-2 pt-3 border-t border-slate-100`}
                  >
                    {!isPrincipal && hasStudentPiiAuthority && (
                      <button
                        type="button"
                        onClick={() => openQuickAddStudent(cls)}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>+ Siswa</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onGoToAttendance(cls.name)}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <CalendarCheck2 className="w-3.5 h-3.5" />
                      <span>{isPrincipal || !hasStudentPiiAuthority ? 'Lihat Absensi' : 'Absensi'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Class Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingClass
                  ? isPrincipal
                    ? `Atur Guru Kelas · ${editingClass.name}`
                    : 'Edit Kelas'
                  : 'Buat Kelas Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleClassSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Kelas (Bebas) *
                </label>
                <input
                  type="text"
                  required
                  disabled={isPrincipal}
                  maxLength={LIMITS.CLASS_NAME_MAX}
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="Contoh: TK A Mawar, K1 Bintang, Kelompok Melati"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Ajaran *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isPrincipal}
                    maxLength={LIMITS.ACADEMIC_YEAR_MAX}
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="2026/2027"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Warna Kartu Kelas
                  </label>
                  <select
                    disabled={isPrincipal}
                    value={colorKey}
                    onChange={(e) => setColorKey(e.target.value as ClassColorKey)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
                  >
                    {CLASS_COLOR_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(isAdmin || isPrincipal) && teachers.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pilih dari Daftar Guru (Opsional)
                  </label>
                  <select
                    value={teacherId}
                    onChange={(e) => handleSelectTeacherFromDirectory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="">-- Ketik nama guru manual di bawah --</option>
                    {teachers
                      .filter((t) => t.active && t.role === 'teacher')
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} {t.email ? `(${t.email})` : ''}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Guru Kelas (Tampil di Laporan)
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.TEACHER_NAME_MAX}
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  placeholder="Contoh: Ibu Sari Wulandari, S.Pd"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`min-h-[42px] px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                    editingClass
                      ? 'bg-blue-600 hover:bg-blue-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {submitting ? 'Menyimpan...' : editingClass ? 'Simpan Perubahan' : 'Buat Kelas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Student Modal */}
      {studentModalClass && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Tambah Siswa ke {studentModalClass.name}
              </h2>
              <button
                type="button"
                onClick={() => setStudentModalClass(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {stuError && (
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-800">
                {stuError}
              </div>
            )}

            <form onSubmit={handleQuickAddStudent} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Lengkap Siswa *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.STUDENT_NAME_MAX}
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="Contoh: Nadia Safitri"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomor Induk Siswa (NIS) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.STUDENT_NUMBER_MAX}
                  value={stuNis}
                  onChange={(e) => setStuNis(e.target.value)}
                  placeholder="Contoh: 2026020"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Orang Tua / Wali (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.PARENT_NAME_MAX}
                  value={stuParent}
                  onChange={(e) => setStuParent(e.target.value)}
                  placeholder="Contoh: Ibu Dewi Kartika"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setStudentModalClass(null)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : 'Tambahkan Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Class Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">Hapus Kelas?</h3>
            <p className="text-sm text-slate-600">
              Anda akan menghapus kelas <span className="font-semibold text-slate-900">{deleteTarget.name}</span>. Pastikan kelas sudah tidak memiliki siswa aktif.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleDeleteClass}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Menghapus...' : 'Ya, Hapus Kelas'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
