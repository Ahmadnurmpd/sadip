import React, { useEffect, useState } from 'react';
import { Building2, Check, Copy, Upload } from 'lucide-react';
import {
  getRoleLabelIndonesia,
  SCHOOL_LEVELS,
  type School,
  type SchoolLevel,
  type UserProfile,
} from '../types';
import { compressSchoolLogo, LIMITS, validateSchoolInput } from '../utils/validation';
import { SadipLogo } from './SadipLogo';

interface SchoolDataViewProps {
  school: School;
  currentUser: UserProfile;
  onUpdateSchool: (input: {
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
  }) => Promise<void>;
}

export const SchoolDataView: React.FC<SchoolDataViewProps> = ({
  school,
  currentUser,
  onUpdateSchool,
}) => {
  const isAdmin = currentUser.role === 'super_admin' || currentUser.role === 'school_admin';
  const [schoolName, setSchoolName] = useState(school.name);
  const [level, setLevel] = useState<SchoolLevel>(school.level || 'TK');
  const [principalName, setPrincipalName] = useState(school.principalName || '');
  const [adminName, setAdminName] = useState(school.adminName || '');
  const [whatsapp, setWhatsapp] = useState(school.whatsapp || '');
  const [npsn, setNpsn] = useState(school.npsn);
  const [address, setAddress] = useState(school.address);
  const [academicYear, setAcademicYear] = useState(school.academicYear);
  const [logoDataUrl, setLogoDataUrl] = useState(school.logoDataUrl || '');
  const [allowTeacherCreateClass, setAllowTeacherCreateClass] = useState(
    school.allowTeacherCreateClass
  );
  const [weekendDays, setWeekendDays] = useState<number[]>(school.weekendDays);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setSchoolName(school.name);
    setLevel(school.level || 'TK');
    setPrincipalName(school.principalName || '');
    setAdminName(school.adminName || '');
    setWhatsapp(school.whatsapp || '');
    setNpsn(school.npsn);
    setAddress(school.address);
    setAcademicYear(school.academicYear);
    setLogoDataUrl(school.logoDataUrl || '');
    setAllowTeacherCreateClass(school.allowTeacherCreateClass);
    setWeekendDays(school.weekendDays);
  }, [school]);

  const handleCopySchoolId = async () => {
    try {
      await navigator.clipboard.writeText(school.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setNotice({ type: 'error', text: `Salin ID Sekolah secara manual: ${school.id}` });
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isAdmin) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const compressed = await compressSchoolLogo(file);
      setLogoDataUrl(compressed);
      setNotice({
        type: 'success',
        text: 'Logo siap disimpan. Klik "Simpan Data Sekolah" untuk menyimpan ke database.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses gambar logo.',
      });
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const err = validateSchoolInput({
      name: schoolName,
      principalName,
      whatsapp,
      npsn,
      address,
      academicYear,
      logoDataUrl,
    });
    if (err) {
      setNotice({ type: 'error', text: err });
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      await onUpdateSchool({
        name: schoolName,
        level,
        principalName,
        adminName,
        whatsapp,
        npsn,
        address,
        academicYear,
        logoDataUrl,
        allowTeacherCreateClass,
        weekendDays,
      });
      setNotice({
        type: 'success',
        text: 'Identitas dan data sekolah berhasil diperbarui permanen.',
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal menyimpan data sekolah.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-slate-100/85 via-white to-sky-50/80 border border-slate-200/90 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-700">
            SADIP · {school.name} · {getRoleLabelIndonesia(currentUser.role)}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
            Profil &amp; Data Sekolah
          </h1>
        </div>

        <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500">ID Sekolah (schoolId)</p>
            <p className="text-xs font-mono font-bold text-slate-900">{school.id}</p>
          </div>
          <button
            type="button"
            onClick={handleCopySchoolId}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            {copiedId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedId ? 'Disalin' : 'Salin ID'}</span>
          </button>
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
          className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
        >
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-slate-900">
              Identitas Resmi Sekolah &amp; Logo
            </h2>
            <p className="text-xs text-slate-500">
              {isAdmin
                ? 'Perbarui nama sekolah, logo, nama kepala sekolah, NPSN, alamat, dan tahun ajaran aktif.'
                : 'Informasi resmi sekolah Anda (hanya Admin Sekolah yang dapat mengubah identitas sekolah).'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl border border-slate-200 bg-slate-50/70">
            <div className="w-20 h-20 rounded-2xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
              {logoDataUrl ? (
                <img
                  src={logoDataUrl}
                  alt="Logo Sekolah"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain p-1.5"
                />
              ) : (
                <Building2 className="w-8 h-8 text-slate-300" />
              )}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-900">Logo Sekolah (PNG / JPG / WebP)</p>
              {isAdmin ? (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[38px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{logoDataUrl ? 'Ganti Logo' : 'Unggah Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                  </label>
                  {logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoDataUrl('')}
                      className="min-h-[38px] px-3 py-2 rounded-xl border border-rose-200 bg-rose-50/70 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      Hapus Logo
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Logo ditampilkan pada laporan resmi.</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Sekolah TK / PAUD *
              </label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                maxLength={LIMITS.SCHOOL_NAME_MAX}
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jenjang Pendidikan
              </label>
              <select
                disabled={!isAdmin}
                value={level}
                onChange={(e) => setLevel(e.target.value as SchoolLevel)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
              >
                {SCHOOL_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Kepala Sekolah
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={LIMITS.PRINCIPAL_NAME_MAX}
                value={principalName}
                onChange={(e) => setPrincipalName(e.target.value)}
                placeholder="Contoh: Dra. Hj. Ratna Dewi, M.Pd"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Penanggung Jawab / Admin
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={LIMITS.DISPLAY_NAME_MAX}
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="Nama admin pengelola sekolah"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nomor WhatsApp Sekolah
              </label>
              <input
                type="tel"
                disabled={!isAdmin}
                maxLength={LIMITS.WHATSAPP_MAX}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NPSN</label>
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={LIMITS.NPSN_MAX}
                value={npsn}
                onChange={(e) => setNpsn(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tahun Ajaran Aktif *
              </label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                maxLength={LIMITS.ACADEMIC_YEAR_MAX}
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Sekolah</label>
            <input
              type="text"
              disabled={!isAdmin}
              maxLength={LIMITS.ADDRESS_MAX}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500 disabled:bg-slate-50"
            />
          </div>

          {isAdmin && (
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
            >
              {busy ? 'Menyimpan...' : 'Simpan Data Sekolah'}
            </button>
          )}
        </form>

        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-3">
              <SadipLogo className="w-12 h-12 sm:w-14 sm:h-14" />
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  SADIP — Sistem Absensi Digital Praktis
                </h3>
                <p className="text-[11px] text-slate-500">
                  Absensi Mudah, Cepat, dan Praktis.
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Seluruh data guru, kelas, siswa, absensi, dan laporan sekolah Anda terisolasi khusus dengan{' '}
              <span className="font-mono font-semibold text-slate-900">{school.id}</span>.
            </p>
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 space-y-1">
              <p className="text-xs font-semibold text-sky-900">Cara Guru Bergabung:</p>
              <p className="text-xs text-sky-800 leading-relaxed">
                Guru dapat mendaftar akun lalu memasukkan{' '}
                <span className="font-mono font-semibold">{school.id}</span> untuk mengajukan persetujuan, atau memakai Kode Undangan dari menu Data Guru.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
