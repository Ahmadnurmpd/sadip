import React, { useEffect, useState } from 'react';
import {
  Building2,
  CalendarOff,
  CalendarRange,
  Check,
  CheckCircle2,
  Edit3,
  Link2,
  Plus,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  HOLIDAY_TYPES,
  SCHOOL_LEVELS,
  type AcademicYearRecord,
  type Classroom,
  type Holiday,
  type HolidayType,
  type School,
  type SchoolLevel,
  type StaffRole,
  type TeacherRecord,
  type UserProfile,
} from '../types';
import { formatTanggalIndonesia } from '../utils/attendanceLogic';
import {
  compressSchoolLogo,
  LIMITS,
  validateAcademicYearInput,
  validateHolidayInput,
  validateSchoolInput,
  validateTeacherRecordInput,
} from '../utils/validation';

interface SchoolSettingsViewProps {
  school: School;
  currentUser: UserProfile;
  classrooms: Classroom[];
  teachers: TeacherRecord[];
  academicYears: AcademicYearRecord[];
  holidays: Holiday[];
  onAddHoliday: (input: { date: string; name: string; type: HolidayType }) => Promise<void>;
  onDeleteHoliday: (holidayIdOrDate: string) => Promise<void>;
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
  onSaveAcademicYear: (input: {
    id?: string;
    name: string;
    startDate: string;
    endDate: string;
    isActive: boolean;
  }) => Promise<void>;
  onDeleteAcademicYear: (academicYearId: string) => Promise<void>;
  onSaveTeacher: (input: {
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
  }) => Promise<void>;
  onDeleteTeacher: (teacher: TeacherRecord) => Promise<void>;
}

export const SchoolSettingsView: React.FC<SchoolSettingsViewProps> = ({
  school,
  currentUser,
  classrooms,
  teachers,
  academicYears,
  holidays,
  onAddHoliday,
  onDeleteHoliday,
  onUpdateSchool,
  onSaveAcademicYear,
  onDeleteAcademicYear,
  onSaveTeacher,
  onDeleteTeacher,
}) => {
  const isAdmin = currentUser.role === 'super_admin' || currentUser.role === 'school_admin';
  const isPrincipal = currentUser.role === 'principal';
  const isManager = isAdmin || isPrincipal;

  const [activeTab, setActiveTab] = useState<'school' | 'years' | 'teachers' | 'holidays'>(
    isManager ? 'years' : 'holidays'
  );

  // School identity state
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
  const [schoolBusy, setSchoolBusy] = useState(false);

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

  // Academic Year state
  const [ayName, setAyName] = useState('');
  const [ayStartDate, setAyStartDate] = useState('');
  const [ayEndDate, setAyEndDate] = useState('');
  const [aySetActive, setAySetActive] = useState(true);
  const [ayBusy, setAyBusy] = useState(false);

  // Holiday state
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayName, setHolidayName] = useState('');
  const [holidayType, setHolidayType] = useState<HolidayType>('Libur Nasional');
  const [holidayBusy, setHolidayBusy] = useState(false);

  // Teacher & Principal modal CRUD state
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherRecord | null>(null);
  const [tchName, setTchName] = useState('');
  const [tchNip, setTchNip] = useState('');
  const [tchPhone, setTchPhone] = useState('');
  const [tchEmail, setTchEmail] = useState('');
  const [tchRole, setTchRole] = useState<StaffRole>('teacher');
  const [tchClassIds, setTchClassIds] = useState<string[]>([]);
  const [tchCanEditPast, setTchCanEditPast] = useState(false);
  const [tchCanCreateClass, setTchCanCreateClass] = useState(true);
  const [tchActive, setTchActive] = useState(true);
  const [teacherBusy, setTeacherBusy] = useState(false);
  const [togglingTeacherId, setTogglingTeacherId] = useState<string | null>(null);
  const [teacherError, setTeacherError] = useState<string | null>(null);
  const [deleteTeacherTarget, setDeleteTeacherTarget] = useState<TeacherRecord | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const sortedHolidays = [...holidays].sort((a, b) => b.date.localeCompare(a.date));
  const sortedTeachers = [...teachers].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  const sortedClasses = [...classrooms].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  const sortedAcademicYears = [...academicYears].sort((a, b) =>
    Number(b.isActive) - Number(a.isActive) || b.name.localeCompare(a.name, 'id')
  );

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
        text: 'Logo siap disimpan. Klik "Simpan Identitas Sekolah" untuk menyimpan permanen ke Firebase.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memproses gambar logo.',
      });
    }
    e.target.value = '';
  };

  const handleSaveSchoolProfile = async (e: React.FormEvent) => {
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
    setSchoolBusy(true);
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
        text: 'Identitas sekolah, kepala sekolah, dan logo berhasil disimpan permanen.',
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal menyimpan pengaturan sekolah.',
      });
    } finally {
      setSchoolBusy(false);
    }
  };

  const handleAddAcademicYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const err = validateAcademicYearInput({
      name: ayName,
      startDate: ayStartDate,
      endDate: ayEndDate,
    });
    if (err) {
      setNotice({ type: 'error', text: err });
      return;
    }
    setAyBusy(true);
    setNotice(null);
    try {
      await onSaveAcademicYear({
        name: ayName,
        startDate: ayStartDate,
        endDate: ayEndDate,
        isActive: aySetActive,
      });
      setAyName('');
      setAyStartDate('');
      setAyEndDate('');
      setNotice({
        type: 'success',
        text: 'Tahun ajaran berhasil ditambahkan ke database sekolah.',
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal menyimpan tahun ajaran.',
      });
    } finally {
      setAyBusy(false);
    }
  };

  const handleActivateAcademicYear = async (ay: AcademicYearRecord) => {
    if (!isAdmin) return;
    setAyBusy(true);
    setNotice(null);
    try {
      await onSaveAcademicYear({
        id: ay.id,
        name: ay.name,
        startDate: ay.startDate || '',
        endDate: ay.endDate || '',
        isActive: true,
      });
      setNotice({
        type: 'success',
        text: `Tahun ajaran aktif diubah menjadi "${ay.name}".`,
      });
    } finally {
      setAyBusy(false);
    }
  };

  const openAddTeacher = () => {
    setEditingTeacher(null);
    setTchName('');
    setTchNip('');
    setTchPhone('');
    setTchEmail('');
    setTchRole('teacher');
    setTchClassIds([]);
    setTchCanEditPast(false);
    setTchCanCreateClass(true);
    setTchActive(true);
    setTeacherError(null);
    setTeacherModalOpen(true);
  };

  const openEditTeacher = (t: TeacherRecord) => {
    setEditingTeacher(t);
    setTchName(t.name);
    setTchNip(t.nip || '');
    setTchPhone(t.phone || '');
    setTchEmail(t.email || '');
    setTchRole(t.role || 'teacher');
    setTchClassIds(t.assignedClassIds || []);
    setTchCanEditPast(t.canEditPastAttendance);
    setTchCanCreateClass(t.canCreateClass);
    setTchActive(t.active);
    setTeacherError(null);
    setTeacherModalOpen(true);
  };

  const toggleTeacherClass = (classId: string) => {
    setTchClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  const handleSaveTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateTeacherRecordInput({
      name: tchName,
      nip: tchNip,
      phone: tchPhone,
      email: tchEmail,
    });
    if (err) {
      setTeacherError(err);
      return;
    }

    setTeacherBusy(true);
    setTeacherError(null);
    try {
      await onSaveTeacher({
        id: editingTeacher?.id,
        name: tchName,
        nip: tchNip,
        phone: tchPhone,
        email: tchEmail,
        role: tchRole,
        assignedClassIds: tchRole === 'principal' ? [] : tchClassIds,
        canEditPastAttendance: tchRole === 'principal' ? false : tchCanEditPast,
        canCreateClass: tchRole === 'principal' ? false : tchCanCreateClass,
        active: tchActive,
      });
      setTeacherModalOpen(false);
      setNotice({
        type: 'success',
        text: editingTeacher
          ? 'Data guru/staf dan hak akses berhasil diperbarui.'
          : 'Data guru/staf baru berhasil ditambahkan.',
      });
    } catch (error) {
      setTeacherError(error instanceof Error ? error.message : 'Gagal menyimpan data guru/staf.');
    } finally {
      setTeacherBusy(false);
    }
  };

  const handleConfirmDeleteTeacher = async () => {
    if (!deleteTeacherTarget) return;
    setTeacherBusy(true);
    try {
      await onDeleteTeacher(deleteTeacherTarget);
      setDeleteTeacherTarget(null);
      setNotice({ type: 'success', text: 'Data guru/staf berhasil dihapus.' });
    } finally {
      setTeacherBusy(false);
    }
  };

  const handleToggleTeacherActive = async (t: TeacherRecord) => {
    if (!isAdmin) return;
    setTogglingTeacherId(t.id);
    setNotice(null);
    try {
      await onSaveTeacher({
        id: t.id,
        name: t.name,
        nip: t.nip || '',
        phone: t.phone || '',
        email: t.email || '',
        role: t.role || 'teacher',
        assignedClassIds: t.assignedClassIds || [],
        canEditPastAttendance: t.canEditPastAttendance,
        canCreateClass: t.canCreateClass,
        active: !t.active,
      });
      setNotice({
        type: 'success',
        text: `Akun ${t.name} berhasil ${!t.active ? 'diaktifkan kembali' : 'dinonaktifkan'}.`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal mengubah status akun guru/staf.',
      });
    } finally {
      setTogglingTeacherId(null);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const err = validateHolidayInput({ date: holidayDate, name: holidayName, type: holidayType });
    if (err) {
      setNotice({ type: 'error', text: err });
      return;
    }
    setHolidayBusy(true);
    setNotice(null);
    try {
      await onAddHoliday({ date: holidayDate, name: holidayName, type: holidayType });
      setHolidayDate('');
      setHolidayName('');
      setNotice({ type: 'success', text: 'Hari libur berhasil disimpan.' });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal menyimpan hari libur.',
      });
    } finally {
      setHolidayBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-slate-100/85 via-white to-sky-50/80 border border-slate-200/90 rounded-2xl p-4 sm:p-5">
        <p className="text-xs font-semibold text-slate-700">
          SADIP · {school.name} ·{' '}
          {isAdmin
            ? 'Panel Admin Sekolah'
            : isPrincipal
              ? 'Pemantauan Kepala Sekolah (Hanya Baca)'
              : 'Informasi Sekolah & Hari Libur'}
        </p>
        <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
          Pengaturan Tahun Ajaran, Kebijakan &amp; Hari Libur
        </h1>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 bg-slate-200/70 border border-slate-300/60 rounded-xl w-fit">
        {isManager && (
          <>
            <button
              type="button"
              onClick={() => {
                setActiveTab('school');
                setNotice(null);
              }}
              className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'school'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Identitas Sekolah</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('years');
                setNotice(null);
              }}
              className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'years'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>Tahun Ajaran ({sortedAcademicYears.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('teachers');
                setNotice(null);
              }}
              className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'teachers'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Guru &amp; Kepsek ({sortedTeachers.length})</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => {
            setActiveTab('holidays');
            setNotice(null);
          }}
          className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'holidays'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CalendarOff className="w-3.5 h-3.5" />
          <span>Hari Libur &amp; Efektif</span>
        </button>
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

      {/* TAB 1: SCHOOL IDENTITY & LOGO */}
      {activeTab === 'school' && isManager && (
        <form
          onSubmit={handleSaveSchoolProfile}
          className="bg-white border border-slate-200 rounded-2xl p-6 max-w-3xl space-y-5"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-semibold text-emerald-700">
              SADIP · Sistem Absensi Digital Praktis — Absensi Mudah, Cepat, dan Praktis.
            </p>
            <h2 className="font-display text-base font-bold text-slate-900">
              Identitas Resmi Sekolah &amp; Logo
            </h2>
            <p className="text-xs text-slate-500">
              Nama sekolah, nama kepala sekolah, dan logo akan tampil otomatis pada dasbor dan pengesahan laporan PDF/Excel.
              {isPrincipal && ' (Hanya Admin Sekolah yang dapat mengubah identitas resmi sekolah).'}
            </p>
          </div>

          {/* Logo Upload */}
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
              {isAdmin && (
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
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Sekolah TK *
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

          <div className="space-y-3 pt-1">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Pengaturan Hari Sekolah (Senin – Minggu)
                </label>
                {isAdmin && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setWeekendDays([0, 6])}
                      className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Senin–Jumat
                    </button>
                    <button
                      type="button"
                      onClick={() => setWeekendDays([0])}
                      className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Senin–Sabtu
                    </button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {[
                  { dow: 1, label: 'Sen' },
                  { dow: 2, label: 'Sel' },
                  { dow: 3, label: 'Rab' },
                  { dow: 4, label: 'Kam' },
                  { dow: 5, label: 'Jum' },
                  { dow: 6, label: 'Sab' },
                  { dow: 0, label: 'Min' },
                ].map((d) => {
                  const isOff = weekendDays.includes(d.dow);
                  return (
                    <button
                      key={d.dow}
                      type="button"
                      disabled={!isAdmin}
                      onClick={() =>
                        setWeekendDays((prev) =>
                          prev.includes(d.dow)
                            ? prev.filter((x) => x !== d.dow)
                            : [...prev, d.dow].sort((a, b) => a - b)
                        )
                      }
                      className={`py-2 px-1 rounded-xl border text-center transition-colors cursor-pointer disabled:cursor-default ${
                        isOff
                          ? 'bg-slate-100 border-slate-200 text-slate-500'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                      }`}
                    >
                      <span className="block text-xs font-bold">{d.label}</span>
                      <span className="block text-[10px] mt-0.5">{isOff ? 'Libur' : 'Aktif'}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={allowTeacherCreateClass}
                onChange={(e) => setAllowTeacherCreateClass(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <span>
                Izinkan guru membuat kelas baru secara mandiri di menu Manajemen Kelas
              </span>
            </label>
          </div>

          {isAdmin && (
            <button
              type="submit"
              disabled={schoolBusy}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
            >
              {schoolBusy ? 'Menyimpan...' : 'Simpan Identitas Sekolah'}
            </button>
          )}
        </form>
      )}

      {/* TAB 2: CUSTOM ACADEMIC YEARS */}
      {activeTab === 'years' && isManager && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {isAdmin && (
            <form
              onSubmit={handleAddAcademicYear}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 h-fit"
            >
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Buat Tahun Ajaran Kustom
                </h2>
                <p className="text-xs text-slate-500">
                  Buat tahun ajaran sendiri sesuai kalender sekolah (misal: 2026/2027 atau 2026/2027 Semester 1).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Tahun Ajaran *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.ACADEMIC_YEAR_MAX}
                  value={ayName}
                  onChange={(e) => setAyName(e.target.value)}
                  placeholder="Contoh: 2026/2027 atau TA 2026-2027 Ganjil"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Mulai (Opsional)
                  </label>
                  <input
                    type="date"
                    value={ayStartDate}
                    onChange={(e) => setAyStartDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Selesai (Opsional)
                  </label>
                  <input
                    type="date"
                    value={ayEndDate}
                    onChange={(e) => setAyEndDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aySetActive}
                  onChange={(e) => setAySetActive(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-sky-600"
                />
                <span>Langsung jadikan tahun ajaran aktif sekolah</span>
              </label>

              <button
                type="submit"
                disabled={ayBusy}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                <span>{ayBusy ? 'Menyimpan...' : 'Simpan Tahun Ajaran'}</span>
              </button>
            </form>
          )}

          <div
            className={`${
              isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'
            } bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs`}
          >
            <div className="p-4 bg-slate-700 text-white flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Daftar Tahun Ajaran Sekolah
                </h2>
                <p className="text-xs text-slate-200 mt-0.5">
                  Tahun ajaran aktif saat ini: <span className="font-semibold text-white">{school.academicYear}</span>
                </p>
              </div>
              <span className="text-xs font-mono text-white bg-white/15 border border-white/20 px-2.5 py-1 rounded-lg tabular-nums">
                {sortedAcademicYears.length} periode
              </span>
            </div>

            {sortedAcademicYears.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada daftar tahun ajaran tersimpan. Tambahkan di sebelah kiri.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/80">
                {sortedAcademicYears.map((ay) => (
                  <div key={ay.id} className="p-4 flex items-center justify-between gap-3 odd:bg-white even:bg-slate-50/75 hover:bg-sky-50/50 transition-colors">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">{ay.name}</p>
                        {ay.isActive && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                            Aktif
                          </span>
                        )}
                      </div>
                      {(ay.startDate || ay.endDate) && (
                        <p className="text-xs text-slate-500 mt-0.5 font-mono">
                          {ay.startDate ? formatTanggalIndonesia(ay.startDate) : '—'} s.d.{' '}
                          {ay.endDate ? formatTanggalIndonesia(ay.endDate) : '—'}
                        </p>
                      )}
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-2 shrink-0">
                        {!ay.isActive && (
                          <button
                            type="button"
                            disabled={ayBusy}
                            onClick={() => handleActivateAcademicYear(ay)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aktifkan</span>
                          </button>
                        )}
                        {!ay.isActive && (
                          <button
                            type="button"
                            disabled={ayBusy}
                            onClick={() => onDeleteAcademicYear(ay.id)}
                            aria-label={`Hapus tahun ajaran ${ay.name}`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TEACHERS & PRINCIPAL DIRECTORY */}
      {activeTab === 'teachers' && isManager && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-emerald-50/80 via-white to-teal-50/70 border border-emerald-200/80 rounded-2xl p-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Daftar Guru, Kepala Sekolah &amp; Tautan Akun Login
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {isAdmin
                  ? 'Kelola guru dan akun Kepala Sekolah, tentukan kelas yang diampu, aktif/nonaktifkan akun, serta kirim undangan melalui email.'
                  : 'Daftar guru dan staf yang terdaftar pada sekolah ini.'}
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={openAddTeacher}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors shrink-0 cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Guru / Kepsek</span>
              </button>
            )}
          </div>

          {sortedTeachers.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="font-display text-base font-bold text-slate-900">
                Belum Ada Data Guru / Kepala Sekolah Terdaftar
              </p>
              <p className="text-sm text-slate-500">
                {isAdmin
                  ? 'Klik "Tambah Guru / Kepsek" untuk menambahkan guru atau kepala sekolah, menentukan kelas yang diampu, dan menyiapkan undangan email.'
                  : 'Belum ada data guru yang tercatat.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sortedTeachers.map((t) => (
                <div
                  key={t.id}
                  className={`bg-white border rounded-2xl overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-sm ${
                    t.active ? 'border-emerald-200/85' : 'border-slate-200'
                  }`}
                >
                  <div
                    className={`h-1.5 w-full ${
                      !t.active
                        ? 'bg-slate-300'
                        : t.role === 'principal'
                          ? 'bg-gradient-to-r from-amber-500 to-teal-500'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-400'
                    }`}
                  />
                  <div className="p-5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="font-display text-base font-bold text-slate-900 truncate">
                            {t.name}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${
                              t.role === 'principal'
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-teal-50 border-teal-200 text-teal-800'
                            }`}
                          >
                            {t.role === 'principal' ? 'Kepala Sekolah' : 'Guru Kelas'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${
                              t.active
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : 'bg-slate-100 border-slate-200 text-slate-600'
                            }`}
                          >
                            {t.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {t.nip ? `NIP ${t.nip}` : 'Tanpa NIP'}
                          {t.phone ? ` · ${t.phone}` : ''}
                        </p>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={togglingTeacherId === t.id}
                            onClick={() => handleToggleTeacherActive(t)}
                            className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                              t.active
                                ? 'border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-800'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            {togglingTeacherId === t.id
                              ? '...'
                              : t.active
                                ? 'Nonaktifkan'
                                : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditTeacher(t)}
                            aria-label={`Edit ${t.name}`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTeacherTarget(t)}
                            aria-label={`Hapus ${t.name}`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="text-xs space-y-1.5 pt-1">
                      {t.role === 'principal' ? (
                        <p className="text-slate-600">
                          <span className="text-slate-500">Hak Akses:</span>{' '}
                          <span className="font-semibold text-slate-900">
                            Pantau Semua Kelas, Guru &amp; Laporan Sekolah
                          </span>
                        </p>
                      ) : (
                        <p className="text-slate-600">
                          <span className="text-slate-500">Kelas Diampu:</span>{' '}
                          <span className="font-semibold text-slate-900">
                            {t.assignedClassNames.length > 0
                              ? t.assignedClassNames.join(', ')
                              : 'Belum ada kelas ditugaskan'}
                          </span>
                        </p>
                      )}
                      <p className="flex items-center gap-1.5">
                        <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {!t.active ? (
                          <span className="text-orange-700 font-semibold">
                            Akun Dinonaktifkan{t.email ? ` (${t.email})` : ''}
                          </span>
                        ) : t.linkedUid ? (
                          <span className="text-emerald-700 font-semibold">
                            Akun Login Terhubung ({t.email})
                          </span>
                        ) : t.email ? (
                          <span className="text-sky-700 font-semibold">
                            Undangan Email Siap · Menunggu Aktivasi Guru ({t.email})
                          </span>
                        ) : (
                          <span className="text-slate-500">Belum dihubungkan ke akun login</span>
                        )}
                      </p>
                      {t.role === 'teacher' && (
                        <p className="text-slate-500">
                          Izin: {t.canEditPastAttendance ? 'Edit Absensi Lampau' : 'Hanya Hari Ini'} ·{' '}
                          {t.canCreateClass ? 'Boleh Buat Kelas' : 'Tidak Buat Kelas'}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HOLIDAYS */}
      {activeTab === 'holidays' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {isAdmin && (
            <form
              onSubmit={handleAddHoliday}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 h-fit"
            >
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Tambah Hari Libur Sekolah / Nasional
                </h2>
                <p className="text-xs text-slate-500">
                  Tanggal libur otomatis dikecualikan dari perhitungan hari efektif dan persentase laporan bulanan.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal *</label>
                <input
                  type="date"
                  required
                  value={holidayDate}
                  onChange={(e) => setHolidayDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Hari Libur *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.HOLIDAY_NAME_MAX}
                  value={holidayName}
                  onChange={(e) => setHolidayName(e.target.value)}
                  placeholder="Contoh: Hari Kemerdekaan RI"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Libur</label>
                <select
                  value={holidayType}
                  onChange={(e) => setHolidayType(e.target.value as HolidayType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                >
                  {HOLIDAY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={holidayBusy}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>{holidayBusy ? 'Menyimpan...' : 'Simpan Hari Libur'}</span>
              </button>
            </form>
          )}

          <div
            className={`${
              isAdmin ? 'lg:col-span-7' : 'lg:col-span-12'
            } bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs`}
          >
            <div className="p-4 bg-slate-700 text-white flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Daftar Hari Libur Terdaftar
                </h2>
                <p className="text-xs text-slate-200 mt-0.5">
                  Hari non-sekolah mingguan:{' '}
                  {school.weekendDays.length === 0
                    ? 'Semua hari aktif'
                    : [
                        { dow: 1, label: 'Senin' },
                        { dow: 2, label: 'Selasa' },
                        { dow: 3, label: 'Rabu' },
                        { dow: 4, label: 'Kamis' },
                        { dow: 5, label: 'Jumat' },
                        { dow: 6, label: 'Sabtu' },
                        { dow: 0, label: 'Minggu' },
                      ]
                        .filter((d) => school.weekendDays.includes(d.dow))
                        .map((d) => d.label)
                        .join(', ')}
                </p>
              </div>
              <span className="text-xs font-mono text-white bg-white/15 border border-white/20 px-2.5 py-1 rounded-lg tabular-nums">
                {sortedHolidays.length} tanggal
              </span>
            </div>

            {sortedHolidays.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada hari libur tambahan yang didaftarkan.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/80">
                {sortedHolidays.map((h) => (
                  <div key={h.id} className="p-4 flex items-center justify-between gap-3 odd:bg-white even:bg-slate-50/75 hover:bg-orange-50/45 transition-colors">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{h.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatTanggalIndonesia(h.date)} · {h.type}
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onDeleteHoliday(h.id)}
                        aria-label={`Hapus libur ${h.name}`}
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Teacher or Principal Modal */}
      {teacherModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingTeacher ? 'Edit Data Guru / Kepala Sekolah' : 'Tambah Guru / Kepala Sekolah'}
              </h2>
              <button
                type="button"
                onClick={() => setTeacherModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {teacherError && (
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-800">
                {teacherError}
              </div>
            )}

            <form onSubmit={handleSaveTeacherSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Peran Akun *
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setTchRole('teacher')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      tchRole === 'teacher'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Guru Kelas
                  </button>
                  <button
                    type="button"
                    onClick={() => setTchRole('principal')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      tchRole === 'principal'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Kepala Sekolah
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.TEACHER_NAME_MAX}
                  value={tchName}
                  onChange={(e) => setTchName(e.target.value)}
                  placeholder="Contoh: Ibu Sari Wulandari, S.Pd"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NIP / NUPTK (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.NIP_MAX}
                    value={tchNip}
                    onChange={(e) => setTchNip(e.target.value)}
                    placeholder="Contoh: 19880512..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor HP (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.PHONE_MAX}
                    value={tchPhone}
                    onChange={(e) => setTchPhone(e.target.value)}
                    placeholder="0812..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Undangan &amp; Akun Login (Opsional)
                </label>
                <input
                  type="email"
                  maxLength={LIMITS.EMAIL_MAX}
                  value={tchEmail}
                  onChange={(e) => setTchEmail(e.target.value)}
                  placeholder="guru@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {tchRole === 'principal'
                    ? 'Kepala Sekolah dapat membuat password sendiri via "Daftar Akun Guru" (atau login Google) dengan email ini, lalu menerima undangan sekolah untuk memantau seluruh kelas.'
                    : 'Guru dapat membuat password sendiri via "Daftar Akun Guru" (atau login Google) dengan email ini, memverifikasi email, lalu otomatis menerima undangan kelas yang diampu.'}
                </p>
              </div>

              {tchRole === 'teacher' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tentukan Kelas yang Diampu (Bisa Lebih dari Satu)
                    </label>
                    {sortedClasses.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Belum ada kelas. Buat kelas di menu Manajemen Kelas terlebih dahulu.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-0.5">
                        {sortedClasses.map((cls) => {
                          const checked = tchClassIds.includes(cls.id);
                          return (
                            <button
                              key={cls.id}
                              type="button"
                              onClick={() => toggleTeacherClass(cls.id)}
                              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold text-left truncate transition-colors cursor-pointer ${
                                checked
                                  ? 'bg-sky-50 border-sky-400 text-sky-900'
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {checked ? '✓ ' : ''}
                              {cls.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tchCanEditPast}
                        onChange={(e) => setTchCanEditPast(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-sky-600"
                      />
                      <span>Izinkan guru mengubah absensi tanggal lampau</span>
                    </label>
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tchCanCreateClass}
                        onChange={(e) => setTchCanCreateClass(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-sky-600"
                      />
                      <span>Izinkan guru membuat kelas baru sendiri</span>
                    </label>
                  </div>
                </>
              )}

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={tchActive}
                  onChange={(e) => setTchActive(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-sky-600"
                />
                <span>Status Akun Aktif</span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={teacherBusy}
                  onClick={() => setTeacherModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={teacherBusy}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {teacherBusy ? 'Menyimpan...' : editingTeacher ? 'Simpan Perubahan' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Teacher Confirmation Modal */}
      {deleteTeacherTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Hapus Data {deleteTeacherTarget.role === 'principal' ? 'Kepala Sekolah' : 'Guru'}?
            </h3>
            <p className="text-sm text-slate-600">
              Anda akan menghapus <span className="font-semibold text-slate-900">{deleteTeacherTarget.name}</span>. Akses akun login terkait (jika ada) akan dicabut dari sekolah.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={teacherBusy}
                onClick={() => setDeleteTeacherTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={teacherBusy}
                onClick={handleConfirmDeleteTeacher}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {teacherBusy ? 'Menghapus...' : 'Ya, Hapus Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
