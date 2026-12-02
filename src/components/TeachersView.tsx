import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  KeyRound,
  Link2,
  Plus,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Classroom,
  School,
  SchoolJoinRequest,
  StaffRole,
  TeacherInvitation,
  TeacherRecord,
  UserProfile,
} from '../types';
import { LIMITS, validateTeacherRecordInput } from '../utils/validation';

interface TeachersViewProps {
  school: School;
  currentUser: UserProfile;
  classrooms: Classroom[];
  teachers: TeacherRecord[];
  invitations: TeacherInvitation[];
  joinRequests: SchoolJoinRequest[];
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
  onCreateInviteCode: (input: {
    teacherName: string;
    email?: string;
    role?: StaffRole;
    assignedClassIds: string[];
    canEditPastAttendance: boolean;
    canCreateClass: boolean;
  }) => Promise<TeacherInvitation>;
  onRevokeInvite: (inviteId: string) => Promise<void>;
  onApproveJoinRequest: (
    req: SchoolJoinRequest,
    options: {
      assignedClassIds: string[];
      canEditPastAttendance: boolean;
      canCreateClass: boolean;
    }
  ) => Promise<void>;
  onRejectJoinRequest: (req: SchoolJoinRequest) => Promise<void>;
}

export const TeachersView: React.FC<TeachersViewProps> = ({
  school,
  currentUser,
  classrooms,
  teachers,
  invitations,
  joinRequests,
  onSaveTeacher,
  onDeleteTeacher,
  onCreateInviteCode,
  onRevokeInvite,
  onApproveJoinRequest,
  onRejectJoinRequest,
}) => {
  const isAdmin = currentUser.role === 'super_admin' || currentUser.role === 'school_admin';
  const isPrincipal = currentUser.role === 'principal';
  const canManageTeachers = isAdmin || isPrincipal;

  const sortedTeachers = [...teachers].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  const sortedClasses = [...classrooms].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  const pendingRequests = joinRequests.filter((r) => r.status === 'pending');
  const pendingInvites = invitations.filter((inv) => inv.status === 'pending');

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedGuideId, setCopiedGuideId] = useState<string | null>(null);

  // Teacher modal CRUD state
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
  const [teacherError, setTeacherError] = useState<string | null>(null);
  const [deleteTeacherTarget, setDeleteTeacherTarget] = useState<TeacherRecord | null>(null);

  // Invite code generator modal
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [invTeacherName, setInvTeacherName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invRole, setInvRole] = useState<StaffRole>('teacher');
  const [invClassIds, setInvClassIds] = useState<string[]>([]);
  const [invCanEditPast, setInvCanEditPast] = useState(false);
  const [invCanCreateClass, setInvCanCreateClass] = useState(true);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [togglingTeacherId, setTogglingTeacherId] = useState<string | null>(null);

  // Join Request approval modal
  const [approveTarget, setApproveTarget] = useState<SchoolJoinRequest | null>(null);
  const [appClassIds, setAppClassIds] = useState<string[]>([]);
  const [appCanEditPast, setAppCanEditPast] = useState(false);
  const [appCanCreateClass, setAppCanCreateClass] = useState(true);
  const [approveBusy, setApproveBusy] = useState(false);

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
    if (isPrincipal && t.role === 'principal') return;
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

  const toggleIdInList = (
    id: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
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
      const effectiveRole: StaffRole = isAdmin ? tchRole : 'teacher';
      await onSaveTeacher({
        id: editingTeacher?.id,
        name: tchName,
        nip: tchNip,
        phone: tchPhone,
        email: tchEmail,
        role: effectiveRole,
        assignedClassIds: effectiveRole === 'principal' ? [] : tchClassIds,
        canEditPastAttendance: effectiveRole === 'principal' ? false : tchCanEditPast,
        canCreateClass: effectiveRole === 'principal' ? false : tchCanCreateClass,
        active: tchActive,
      });
      setTeacherModalOpen(false);
      setNotice({
        type: 'success',
        text: editingTeacher
          ? 'Data guru dan hak akses berhasil diperbarui.'
          : 'Data guru baru berhasil ditambahkan.',
      });
    } catch (error) {
      setTeacherError(error instanceof Error ? error.message : 'Gagal menyimpan data guru.');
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
      setNotice({ type: 'success', text: 'Data guru berhasil dihapus.' });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal menghapus data guru.',
      });
    } finally {
      setTeacherBusy(false);
    }
  };

  const handleToggleTeacherActive = async (t: TeacherRecord) => {
    if (isPrincipal && t.role === 'principal') return;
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
        text: `Akses ${t.name} berhasil ${!t.active ? 'diaktifkan kembali' : 'dinonaktifkan'}.`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal mengubah status akses guru.',
      });
    } finally {
      setTogglingTeacherId(null);
    }
  };

  const handleCreateInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteBusy(true);
    setNotice(null);
    try {
      const effectiveRole: StaffRole = isAdmin ? invRole : 'teacher';
      const created = await onCreateInviteCode({
        teacherName:
          invTeacherName.trim() ||
          (effectiveRole === 'principal' ? 'Kepala Sekolah' : 'Guru Kelas'),
        email: invEmail.trim(),
        role: effectiveRole,
        assignedClassIds: effectiveRole === 'principal' ? [] : invClassIds,
        canEditPastAttendance: effectiveRole === 'principal' ? false : invCanEditPast,
        canCreateClass: effectiveRole === 'principal' ? false : invCanCreateClass,
      });
      setInviteModalOpen(false);
      setInvTeacherName('');
      setInvEmail('');
      setInvRole('teacher');
      setInvClassIds([]);
      setNotice({
        type: 'success',
        text: `Kode undangan ${created.id} berhasil dibuat. Bagikan kepada ${effectiveRole === 'principal' ? 'Kepala Sekolah' : 'guru'} untuk bergabung.`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal membuat kode undangan.',
      });
    } finally {
      setInviteBusy(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setNotice({ type: 'error', text: `Salin kode undangan secara manual: ${code}` });
    }
  };

  const handleCopyGuide = async (inv: TeacherInvitation) => {
    const roleLabel = inv.role === 'principal' ? 'Kepala Sekolah' : 'Guru Kelas';
    const classInfo =
      inv.role === 'teacher' && inv.assignedClasses.length > 0
        ? `\nKelas yang diampu: ${inv.assignedClasses.join(', ')}`
        : '';
    const emailLine = inv.email
      ? `Email terdaftar: ${inv.email}\n1. Buka aplikasi SADIP (Sistem Absensi Digital Praktis) dan pilih tab "Daftar Akun Guru".\n2. Daftarkan email ${inv.email} dan buat password Anda sendiri.\n3. Buka kotak masuk email untuk verifikasi, lalu klik "Cek Status Verifikasi" dan terima undangan dari ${school.name}.`
      : `1. Buka aplikasi SADIP (Sistem Absensi Digital Praktis) dan pilih tab "Daftar Akun Guru" (atau login Google).\n2. Verifikasi email Anda, lalu masukkan Kode Undangan: ${inv.id}`;
    const guideText = `Undangan Akun ${roleLabel} - ${school.name}\nNama: ${inv.teacherName}${classInfo}\nKode Undangan: ${inv.id}\n\nCara Aktivasi:\n${emailLine}`;

    try {
      await navigator.clipboard.writeText(guideText);
      setCopiedGuideId(inv.id);
      setTimeout(() => setCopiedGuideId(null), 2200);
      setNotice({
        type: 'success',
        text: `Panduan undangan untuk ${inv.teacherName} berhasil disalin. Silakan kirimkan ke guru melalui WhatsApp atau email.`,
      });
    } catch {
      setNotice({
        type: 'error',
        text: `Gagal menyalin otomatis. Kode undangan: ${inv.id}`,
      });
    }
  };

  const openApproveModal = (req: SchoolJoinRequest) => {
    setApproveTarget(req);
    setAppClassIds([]);
    setAppCanEditPast(false);
    setAppCanCreateClass(true);
  };

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setApproveBusy(true);
    setNotice(null);
    try {
      await onApproveJoinRequest(approveTarget, {
        assignedClassIds: appClassIds,
        canEditPastAttendance: appCanEditPast,
        canCreateClass: appCanCreateClass,
      });
      setApproveTarget(null);
      setNotice({
        type: 'success',
        text: `Permintaan ${approveTarget.displayName} disetujui. Akun guru kini dapat langsung masuk ke sekolah.`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal menyetujui permintaan bergabung.',
      });
    } finally {
      setApproveBusy(false);
    }
  };

  const handleReject = async (req: SchoolJoinRequest) => {
    setNotice(null);
    try {
      await onRejectJoinRequest(req);
      setNotice({ type: 'success', text: `Permintaan ${req.displayName} ditolak.` });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal menolak permintaan.',
      });
    }
  };

  if (!canManageTeachers) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <Users className="w-10 h-10 text-slate-300 mx-auto" />
        <h2 className="font-display text-lg font-bold text-slate-900">Akses Terbatas</h2>
        <p className="text-sm text-slate-600">
          Menu Data Guru hanya dapat diakses oleh Admin Sekolah dan Kepala Sekolah.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/80 border border-emerald-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-emerald-700">
            SADIP · {school.name} ·{' '}
            {isPrincipal ? 'Pengelolaan Guru & Hak Akses oleh Kepala Sekolah' : 'Direktori Guru & Kepala Sekolah'}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-0.5">
            Data Guru, Undangan &amp; Hak Akses
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setInvTeacherName('');
              setInvEmail('');
              setInvRole('teacher');
              setInvClassIds([]);
              setInvCanEditPast(false);
              setInvCanCreateClass(true);
              setInviteModalOpen(true);
            }}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>Buat Kode Undangan</span>
          </button>
          <button
            type="button"
            onClick={openAddTeacher}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>{isAdmin ? 'Tambah Guru / Kepsek' : 'Tambah Guru'}</span>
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

      {/* Pending Join Requests Section */}
      {pendingRequests.length > 0 && (
        <div className="bg-orange-50/80 border border-orange-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-orange-600" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Permintaan Bergabung ({pendingRequests.length})
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-orange-100 border border-orange-200 text-orange-800 text-[11px] font-semibold">
                    Menunggu Persetujuan
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Guru berikut mengajukan bergabung ke {school.name} menggunakan ID Sekolah.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="bg-white border border-orange-200 rounded-xl p-4 space-y-3"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">{req.displayName}</p>
                  <p className="text-xs text-slate-600">{req.email}</p>
                  {(req.nip || req.phone) && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      {req.nip ? `NIP ${req.nip}` : ''}
                      {req.nip && req.phone ? ' · ' : ''}
                      {req.phone}
                    </p>
                  )}
                  {req.message && (
                    <p className="text-xs text-slate-600 mt-1.5 italic">"{req.message}"</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openApproveModal(req)}
                    className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Setujui &amp; Atur Kelas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(req)}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Tolak</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active Invite Codes & Email Invitations */}
      {pendingInvites.length > 0 && (
        <div className="bg-white border border-emerald-200/80 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Undangan Email &amp; Kode Aktivasi Aktif ({pendingInvites.length})
              </h2>
              <p className="text-xs text-slate-500">
                Guru dengan email terdaftar otomatis melihat undangan ini setelah mendaftar/membuat password sendiri &amp; verifikasi email, atau dapat memasukkan kode undangan di bawah.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-3.5 rounded-xl border border-emerald-200/80 bg-emerald-50/45 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md">
                      {inv.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(inv.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                    >
                      {copiedCode === inv.id ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedCode === inv.id ? 'Disalin' : 'Salin Kode'}</span>
                    </button>
                  </div>
                  <p className="text-xs font-semibold text-slate-900">
                    {inv.teacherName}{' '}
                    <span className="text-[11px] font-medium text-slate-500">
                      ({inv.role === 'principal' ? 'Kepala Sekolah' : 'Guru Kelas'})
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {inv.email
                      ? `Undangan Email: ${inv.email}`
                      : 'Kode umum (siapa saja dengan kode)'}
                  </p>
                  {inv.role !== 'principal' && (
                    <p className="text-[11px] text-slate-600">
                      Kelas:{' '}
                      {inv.assignedClasses.length > 0
                        ? inv.assignedClasses.join(', ')
                        : 'Belum ditentukan'}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => handleCopyGuide(inv)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    {copiedGuideId === inv.id ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedGuideId === inv.id ? 'Panduan Disalin' : 'Salin Panduan'}</span>
                  </button>
                  {(isAdmin || inv.role === 'teacher') && (
                    <button
                      type="button"
                      onClick={() => onRevokeInvite(inv.id)}
                      className="text-[11px] font-semibold text-orange-700 hover:underline cursor-pointer"
                    >
                      Batalkan
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Teachers Directory */}
      {sortedTeachers.length === 0 ? (
        <div className="bg-white border border-emerald-200/80 rounded-2xl p-10 text-center space-y-2">
          <Users className="w-10 h-10 text-emerald-300 mx-auto" />
          <p className="font-display text-base font-bold text-slate-900">
            Belum Ada Data Guru Terdaftar
          </p>
          <p className="text-sm text-slate-500">
            Tambahkan guru baru atau buat Kode Undangan agar guru dapat bergabung ke sekolah ini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sortedTeachers.map((t) => {
            const canEditThis = isAdmin || (isPrincipal && t.role === 'teacher');
            return (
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
                    {canEditThis && (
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
                          Pantau Semua Kelas, Laporan &amp; Kelola Hak Akses Guru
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
            );
          })}
        </div>
      )}

      {/* Teacher Add/Edit Modal */}
      {teacherModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                {editingTeacher ? 'Edit Data Guru & Hak Akses' : 'Tambah Guru / Staf Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setTeacherModalOpen(false)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {teacherError && (
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-800">
                {teacherError}
              </div>
            )}

            <form onSubmit={handleSaveTeacherSubmit} className="space-y-3.5">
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
                    NIP / NUPTK
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.NIP_MAX}
                    value={tchNip}
                    onChange={(e) => setTchNip(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. HP / WhatsApp
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.PHONE_MAX}
                    value={tchPhone}
                    onChange={(e) => setTchPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Undangan &amp; Akun Login Guru
                </label>
                <input
                  type="email"
                  maxLength={LIMITS.EMAIL_MAX}
                  value={tchEmail}
                  onChange={(e) => setTchEmail(e.target.value)}
                  placeholder="guru@sekolah.sch.id"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Guru dapat membuat password sendiri melalui menu &quot;Daftar Akun Guru&quot; (atau login Google) menggunakan email ini, memverifikasi email, lalu menerima undangan sekolah secara otomatis.
                </p>
              </div>

              {isAdmin && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Peran Akun
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setTchRole('teacher')}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        tchRole === 'teacher'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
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
                          : 'text-slate-600'
                      }`}
                    >
                      Kepala Sekolah
                    </button>
                  </div>
                </div>
              )}

              {(isAdmin ? tchRole : 'teacher') === 'teacher' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kelas yang Diampu (Bisa Pilih Lebih dari Satu)
                    </label>
                    {sortedClasses.length === 0 ? (
                      <p className="text-xs text-slate-500">Belum ada kelas terdaftar.</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2 rounded-xl border border-slate-200 bg-slate-50/50">
                        {sortedClasses.map((cls) => {
                          const checked = tchClassIds.includes(cls.id);
                          return (
                            <label
                              key={cls.id}
                              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                                checked
                                  ? 'bg-sky-50 border-sky-300 text-sky-900 font-semibold'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleIdInList(cls.id, setTchClassIds)}
                                className="rounded border-slate-300 text-sky-600"
                              />
                              <span className="truncate">{cls.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tchCanEditPast}
                        onChange={(e) => setTchCanEditPast(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-sky-600"
                      />
                      <span>Izinkan mengubah absensi tanggal lampau (&gt; 24 jam)</span>
                    </label>
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tchCanCreateClass}
                        onChange={(e) => setTchCanCreateClass(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-sky-600"
                      />
                      <span>Izinkan membuat dan mengelola kelas sendiri</span>
                    </label>
                  </div>
                </>
              )}

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tchActive}
                  onChange={(e) => setTchActive(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <span>Status Akun Aktif</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTeacherModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={teacherBusy}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {teacherBusy ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Code Creation Modal */}
      {inviteModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Buat Kode Undangan Guru
              </h2>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateInviteSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama / Label Undangan *
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.TEACHER_NAME_MAX}
                  value={invTeacherName}
                  onChange={(e) => setInvTeacherName(e.target.value)}
                  placeholder="Contoh: Guru Kelas Melati"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Guru (Opsional - kosongkan untuk kode umum)
                </label>
                <input
                  type="email"
                  maxLength={LIMITS.EMAIL_MAX}
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  placeholder="Opsional: nama@sekolah.sch.id"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900"
                />
              </div>
              {isAdmin && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Peran Akun
                  </label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setInvRole('teacher')}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        invRole === 'teacher'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Guru Kelas
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvRole('principal')}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        invRole === 'principal'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      Kepala Sekolah
                    </button>
                  </div>
                </div>
              )}

              {(isAdmin ? invRole : 'teacher') === 'teacher' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tugaskan ke Kelas
                    </label>
                    <div className="grid grid-cols-2 gap-2 max-h-32 overflow-y-auto p-2 rounded-xl border border-slate-200 bg-slate-50/50">
                      {sortedClasses.map((cls) => (
                        <label
                          key={cls.id}
                          className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={invClassIds.includes(cls.id)}
                            onChange={() => toggleIdInList(cls.id, setInvClassIds)}
                            className="rounded border-slate-300 text-sky-600"
                          />
                          <span className="truncate">{cls.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={invCanEditPast}
                        onChange={(e) => setInvCanEditPast(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-sky-600"
                      />
                      <span>Boleh edit absensi tanggal lampau</span>
                    </label>
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={invCanCreateClass}
                        onChange={(e) => setInvCanCreateClass(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-sky-600"
                      />
                      <span>Boleh membuat kelas sendiri</span>
                    </label>
                  </div>
                </>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={inviteBusy}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {inviteBusy ? 'Membuat...' : 'Generate Kode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Approve Join Request Modal */}
      {approveTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Setujui Guru Bergabung
              </h2>
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-0.5">
              <p className="font-bold text-slate-900">{approveTarget.displayName}</p>
              <p className="text-slate-600">{approveTarget.email}</p>
            </div>
            <form onSubmit={handleApproveSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pilih Kelas yang Diampu
                </label>
                <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2 rounded-xl border border-slate-200 bg-slate-50/50">
                  {sortedClasses.map((cls) => (
                    <label
                      key={cls.id}
                      className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={appClassIds.includes(cls.id)}
                        onChange={() => toggleIdInList(cls.id, setAppClassIds)}
                        className="rounded border-slate-300 text-sky-600"
                      />
                      <span className="truncate">{cls.name}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={appCanEditPast}
                    onChange={(e) => setAppCanEditPast(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-sky-600"
                  />
                  <span>Izinkan edit absensi lampau</span>
                </label>
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={appCanCreateClass}
                    onChange={(e) => setAppCanCreateClass(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-sky-600"
                  />
                  <span>Izinkan guru membuat kelas sendiri</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApproveTarget(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={approveBusy}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {approveBusy ? 'Menyetujui...' : 'Setujui Guru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Teacher Confirmation */}
      {deleteTeacherTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Hapus Data Guru?</h2>
            <p className="text-sm text-slate-600">
              Data <span className="font-semibold text-slate-900">{deleteTeacherTarget.name}</span>{' '}
              akan dihapus dari direktori sekolah.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTeacherTarget(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={teacherBusy}
                onClick={handleConfirmDeleteTeacher}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
              >
                {teacherBusy ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
