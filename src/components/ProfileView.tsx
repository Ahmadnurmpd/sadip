import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  getRoleLabelIndonesia,
  type Classroom,
  type School,
  type TeacherRecord,
  type UserProfile,
} from '../types';
import { LIMITS, sanitizeText } from '../utils/validation';
import { SadipLogo } from './SadipLogo';

interface ProfileViewProps {
  school: School | null;
  currentUser: UserProfile;
  classrooms: Classroom[];
  teachers: TeacherRecord[];
  onSaveProfile: (input: { displayName: string; nip: string; phone: string }) => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  school,
  currentUser,
  classrooms,
  teachers,
  onSaveProfile,
}) => {
  const linkedTeacher =
    teachers.find((t) => t.id === currentUser.teacherId || t.linkedUid === currentUser.uid) ||
    null;

  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [nip, setNip] = useState(linkedTeacher?.nip || '');
  const [phone, setPhone] = useState(linkedTeacher?.phone || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setDisplayName(currentUser.displayName);
    setNip(linkedTeacher?.nip || '');
    setPhone(linkedTeacher?.phone || '');
  }, [currentUser.displayName, linkedTeacher?.nip, linkedTeacher?.phone]);

  const managedClasses =
    currentUser.role === 'teacher'
      ? classrooms
          .filter(
            (c) =>
              c.teacherEmails.includes(currentUser.email.toLowerCase()) ||
              currentUser.assignedClassIds.includes(c.id) ||
              currentUser.assignedClasses.includes(c.name)
          )
          .map((c) => c.name)
      : classrooms.map((c) => c.name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeText(displayName, LIMITS.DISPLAY_NAME_MAX);
    if (cleanName.length < LIMITS.DISPLAY_NAME_MIN) {
      setNotice({ type: 'error', text: 'Nama lengkap wajib diisi.' });
      return;
    }
    if (nip.trim().length > LIMITS.NIP_MAX) {
      setNotice({ type: 'error', text: `NIP maksimal ${LIMITS.NIP_MAX} karakter.` });
      return;
    }
    if (phone.trim().length > LIMITS.PHONE_MAX) {
      setNotice({ type: 'error', text: `Nomor telepon maksimal ${LIMITS.PHONE_MAX} karakter.` });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      await onSaveProfile({ displayName: cleanName, nip: nip.trim(), phone: phone.trim() });
      setNotice({ type: 'success', text: 'Profil akun dan data guru berhasil disimpan.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memperbarui profil.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="bg-gradient-to-r from-slate-100/85 via-white to-sky-50/80 border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex items-center gap-3.5">
        <SadipLogo className="w-12 h-12 sm:w-14 sm:h-14" />
        <div>
          <p className="text-xs font-semibold text-slate-700">
            SADIP · {school ? school.name : 'Sistem Absensi Digital Praktis'} ·{' '}
            {getRoleLabelIndonesia(currentUser.role)}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
            Profil Akun &amp; Aplikasi SADIP
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Absensi Mudah, Cepat, dan Praktis.
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-sm flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-orange-50 border-orange-200 text-orange-900'
          }`}
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
        >
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900">
              Informasi Profil Pribadi
            </h2>
            <p className="text-xs text-slate-500">
              Nama tampilan Anda akan tercatat sebagai petugas saat melakukan absensi dan pengesahan laporan.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Lengkap *
            </label>
            <input
              type="text"
              required
              maxLength={LIMITS.DISPLAY_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Akun Login (Terverifikasi)
            </label>
            <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600">
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="truncate">{currentUser.email}</span>
            </div>
          </div>

          {currentUser.teacherId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  NIP / NUPTK
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.NIP_MAX}
                  value={nip}
                  onChange={(e) => setNip(e.target.value)}
                  placeholder="Opsional"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomor HP / WhatsApp
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    maxLength={LIMITS.PHONE_MAX}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812..."
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
          >
            {saving ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
          </button>
        </form>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4.5 h-4.5 text-sky-600" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Hak Akses &amp; Penugasan
              </h2>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Peran Akun</span>
                <span className="font-semibold text-slate-900">
                  {getRoleLabelIndonesia(currentUser.role)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Status Keaktifan</span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
                    currentUser.active
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {currentUser.active ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Buat Kelas Mandiri</span>
                <span className="font-semibold text-slate-900">
                  {currentUser.role === 'principal'
                    ? 'Tidak (Hanya Baca)'
                    : currentUser.role === 'super_admin' ||
                        currentUser.role === 'school_admin' ||
                        (school?.allowTeacherCreateClass && currentUser.canCreateClass)
                      ? 'Diizinkan'
                      : 'Dibatasi Sekolah'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-500">Koreksi Absensi Lampau</span>
                <span className="font-semibold text-slate-900">
                  {currentUser.role === 'principal'
                    ? 'Tidak'
                    : currentUser.role === 'super_admin' ||
                        currentUser.role === 'school_admin' ||
                        currentUser.canEditPastAttendance
                      ? 'Diizinkan'
                      : 'Hanya Hari Ini / < 24 Jam'}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center gap-4">
            <SadipLogo className="w-16 h-16 sm:w-20 sm:h-20" />
            <div className="min-w-0 space-y-1">
              <h2 className="font-display text-base font-bold text-slate-900">SADIP</h2>
              <p className="text-xs font-semibold text-emerald-700">
                Sistem Absensi Digital Praktis
              </p>
              <p className="text-xs text-slate-600">Absensi Mudah, Cepat, dan Praktis.</p>
            </div>
          </div>

          {school && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4.5 h-4.5 text-emerald-600" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Afiliasi Sekolah &amp; Kelas
                </h2>
              </div>
              <div className="text-xs space-y-1.5">
                <p className="font-semibold text-slate-900">{school.name}</p>
                <p className="text-slate-500 font-mono">ID Sekolah: {school.id}</p>
                <p className="text-slate-600">
                  Kepala Sekolah: <span className="font-semibold">{school.principalName || '-'}</span>
                </p>
              </div>
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  Kelas yang Dapat Diakses ({managedClasses.length})
                </p>
                {managedClasses.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada kelas ditugaskan.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {managedClasses.map((cls) => (
                      <span
                        key={cls}
                        className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-800 text-xs font-semibold"
                      >
                        {cls}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-400 flex items-center gap-1 pt-1">
                <KeyRound className="w-3 h-3" />
                Autentikasi dilindungi oleh Firebase Authentication.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
