import React, { Suspense, lazy, useMemo, useState } from 'react';
import { Edit3, Lock, Plus, QrCode, Search, Trash2, Users, X } from 'lucide-react';
import {
  getClassPalette,
  type Classroom,
  type School,
  type Student,
  type UserProfile,
} from '../types';
import { LIMITS, validateStudentInput } from '../utils/validation';

const StudentQrCardsModal = lazy(() =>
  import('./StudentQrCardsModal').then((m) => ({ default: m.StudentQrCardsModal }))
);

interface StudentsViewProps {
  school: School;
  currentUser: UserProfile;
  classrooms: Classroom[];
  accessibleClassNames: string[];
  students: Student[];
  onSaveStudent: (input: {
    id?: string;
    name: string;
    studentNumber: string;
    classId: string;
    className: string;
    academicYear: string;
    parentName: string;
    status: 'active' | 'inactive';
  }) => Promise<void>;
  onDeleteStudent: (studentId: string) => Promise<void>;
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  school,
  currentUser,
  classrooms,
  accessibleClassNames,
  students,
  onSaveStudent,
  onDeleteStudent,
}) => {
  const hasStudentPiiAuthority = currentUser.role !== 'super_admin';
  const isAdmin = currentUser.role === 'school_admin';
  const isPrincipal = currentUser.role === 'principal';
  const canManageStudents =
    hasStudentPiiAuthority && !isPrincipal && (isAdmin || accessibleClassNames.length > 0);

  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'ALL'>('active');
  const [searchQuery, setSearchQuery] = useState('');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [name, setName] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [selectedClassName, setSelectedClassName] = useState(accessibleClassNames[0] || '');
  const [academicYear, setAcademicYear] = useState(school.academicYear);
  const [parentName, setParentName] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [qrModalData, setQrModalData] = useState<{ students: Student[]; title: string } | null>(
    null
  );

  const classByName = useMemo(() => {
    const map = new Map<string, Classroom>();
    for (const c of classrooms) map.set(c.name, c);
    return map;
  }, [classrooms]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => {
        if (accessibleClassNames.length > 0 && !accessibleClassNames.includes(s.className)) {
          return false;
        }
        if (classFilter !== 'ALL' && s.className !== classFilter) return false;
        if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
        if (
          q &&
          !s.name.toLowerCase().includes(q) &&
          !s.studentNumber.toLowerCase().includes(q) &&
          !(s.parentName || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.className.localeCompare(b.className, 'id') || a.name.localeCompare(b.name, 'id'));
  }, [students, accessibleClassNames, classFilter, statusFilter, searchQuery]);

  const openAddModal = () => {
    setEditingStudent(null);
    setName('');
    setStudentNumber('');
    setSelectedClassName(
      classFilter !== 'ALL' ? classFilter : accessibleClassNames[0] || ''
    );
    setAcademicYear(school.academicYear);
    setParentName('');
    setStatus('active');
    setFormError(null);
    setFormModalOpen(true);
  };

  const openEditModal = (stu: Student) => {
    setEditingStudent(stu);
    setName(stu.name);
    setStudentNumber(stu.studentNumber);
    setSelectedClassName(stu.className);
    setAcademicYear(stu.academicYear);
    setParentName(stu.parentName || '');
    setStatus(stu.status);
    setFormError(null);
    setFormModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateStudentInput({
      name,
      studentNumber,
      className: selectedClassName,
      academicYear,
      parentName,
    });
    if (err) {
      setFormError(err);
      return;
    }

    const normalizedNis = studentNumber.trim().toLowerCase();
    const duplicateNis = students.find(
      (s) => s.studentNumber.trim().toLowerCase() === normalizedNis && s.id !== editingStudent?.id
    );
    if (duplicateNis) {
      setFormError(`NIS "${studentNumber.trim()}" sudah terdaftar untuk siswa ${duplicateNis.name}.`);
      return;
    }

    const targetClass = classByName.get(selectedClassName);
    const classId = editingStudent?.classId || targetClass?.id || '';

    setSubmitting(true);
    setFormError(null);
    try {
      await onSaveStudent({
        id: editingStudent?.id,
        name,
        studentNumber,
        classId: targetClass?.id || classId,
        className: selectedClassName,
        academicYear,
        parentName,
        status,
      });
      setFormModalOpen(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Gagal menyimpan data siswa.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await onDeleteStudent(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  if (!hasStudentPiiAuthority) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-2xl mx-auto text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Akses Data Pribadi Siswa Dibatasi
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Akun Super Admin platform tidak dapat melihat, menambahkan, atau mengubah data pribadi siswa di sekolah. Pengelolaan data siswa hanya dapat dilakukan oleh Admin Sekolah atau Guru kelas di sekolah terkait.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-sky-50/90 via-white to-cyan-50/75 border border-sky-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-sky-700">
            SADIP · {school.name} · Tahun Ajaran {school.academicYear}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
            Manajemen Data Siswa
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredStudents.filter((s) => s.status === 'active').length === 0}
            onClick={() =>
              setQrModalData({
                students: filteredStudents.filter((s) => s.status === 'active'),
                title: classFilter === 'ALL' ? 'Semua Kelas' : classFilter,
              })
            }
            className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-violet-600" />
            <span>Kartu QR Kelas</span>
          </button>
          {canManageStudents && (
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Siswa</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-sky-200/80 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {accessibleClassNames.length <= 5 ? (
            <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setClassFilter('ALL')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  classFilter === 'ALL' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Kelas
              </button>
              {accessibleClassNames.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setClassFilter(cls)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    classFilter === cls ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cls}
                </button>
              ))}
            </div>
          ) : (
            <select
              aria-label="Filter kelas siswa"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="ALL">Semua Kelas Akses</option>
              {accessibleClassNames.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, NIS, atau wali..."
                className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <select
              aria-label="Filter status siswa"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'active' | 'inactive' | 'ALL')}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="active">Siswa Aktif</option>
              <option value="inactive">Nonaktif / Keluar</option>
              <option value="ALL">Semua Status</option>
            </select>
          </div>
        </div>

        <p className="text-xs text-slate-500 tabular-nums">
          Menampilkan {filteredStudents.length} siswa ·{' '}
          {isAdmin
            ? 'Akses Admin Sekolah (Semua Kelas)'
            : isPrincipal
              ? 'Akses Kepala Sekolah (Pemantauan Semua Kelas)'
              : 'Akses Guru Kelas (Kelas Tanggung Jawab)'}
        </p>
      </div>

      {/* Table */}
      {filteredStudents.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <Users className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="font-display text-base font-bold text-slate-900">Belum Ada Data Siswa</p>
          <p className="text-sm text-slate-500">
            {canManageStudents
              ? 'Klik tombol "Tambah Siswa" untuk mendaftarkan siswa baru ke kelas.'
              : 'Buat kelas terlebih dahulu di menu Manajemen Kelas sebelum menambahkan siswa.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-sky-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-sky-600 text-white text-xs font-semibold">
                  <th className="py-3.5 px-4">No</th>
                  <th className="py-3.5 px-4">NIS</th>
                  <th className="py-3.5 px-4">Nama Siswa</th>
                  <th className="py-3.5 px-4">Kelas</th>
                  <th className="py-3.5 px-4">Tahun Ajaran</th>
                  <th className="py-3.5 px-4">Orang Tua / Wali</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100 text-sm">
                {filteredStudents.map((stu, idx) => {
                  const meta = classByName.get(stu.className);
                  const palette = getClassPalette(meta?.colorKey, idx);
                  return (
                    <tr
                      key={stu.id}
                      className="odd:bg-white even:bg-sky-50/55 hover:bg-sky-100/65 transition-colors"
                    >
                      <td className="py-3 px-4 text-xs font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                        {stu.studentNumber}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{stu.name}</td>
                      <td className="py-3 px-4">
                        <span className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-semibold ${palette.bg} ${palette.text}`}>
                          {stu.className}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                        {stu.academicYear}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {stu.parentName || '-'}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md border font-semibold ${
                            stu.status === 'active'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-100 border-slate-200 text-slate-600'
                          }`}
                        >
                          {stu.status === 'active' ? 'Aktif' : 'Nonaktif / Keluar'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setQrModalData({
                                students: [stu],
                                title: stu.name,
                              })
                            }
                            aria-label={`Kartu QR ${stu.name}`}
                            title="Lihat Kartu QR Siswa"
                            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-violet-200 bg-violet-50/70 text-violet-700 hover:bg-violet-100 transition-colors cursor-pointer"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                          {canManageStudents && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(stu)}
                                aria-label={`Edit ${stu.name}`}
                                title="Edit Siswa"
                                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100 transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(stu)}
                                aria-label={`Hapus ${stu.name}`}
                                title="Hapus Siswa"
                                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Student Modal */}
      {formModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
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

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Lengkap Siswa *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.STUDENT_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Aisyah Putri Rahmawati"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor Induk Siswa (NIS) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.STUDENT_NUMBER_MAX}
                    value={studentNumber}
                    onChange={(e) => setStudentNumber(e.target.value)}
                    placeholder="Contoh: 2026017"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Ajaran *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.ACADEMIC_YEAR_MAX}
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="2026/2027"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kelas *
                  </label>
                  <select
                    value={selectedClassName}
                    disabled={Boolean(editingStudent) && !isAdmin}
                    onChange={(e) => setSelectedClassName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
                  >
                    {accessibleClassNames.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status Keaktifan
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif / Keluar</option>
                  </select>
                </div>
              </div>
              {status === 'inactive' && (
                <p className="text-[11px] text-slate-500">
                  Hari setelah siswa dinonaktifkan/keluar tidak dihitung dalam rekap absensi, sedangkan riwayat absensi sebelumnya tetap tersimpan.
                </p>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Orang Tua / Wali (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.PARENT_NAME_MAX}
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder="Contoh: Ibu Siti Aminah"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setFormModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`min-h-[42px] px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                    editingStudent
                      ? 'bg-blue-600 hover:bg-blue-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {submitting ? 'Menyimpan...' : editingStudent ? 'Simpan Perubahan' : 'Tambah Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-rose-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">Hapus Data Siswa?</h3>
            <p className="text-sm text-slate-600">
              Anda akan menghapus <span className="font-semibold text-slate-900">{deleteTarget.name}</span> (NIS {deleteTarget.studentNumber}, kelas {deleteTarget.className}). Riwayat absensi lama tetap tersimpan aman di arsip sekolah.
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
                onClick={handleConfirmDelete}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Menghapus...' : 'Ya, Hapus Siswa'}
              </button>
            </div>
          </div>
        </div>
      )}
      {qrModalData && (
        <Suspense fallback={null}>
          <StudentQrCardsModal
            open={Boolean(qrModalData)}
            onClose={() => setQrModalData(null)}
            school={school}
            students={qrModalData.students}
            title={qrModalData.title}
          />
        </Suspense>
      )}
    </div>
  );
};
