import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Timestamp } from 'firebase/firestore';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  PauseCircle,
  Phone,
  PlayCircle,
  Plus,
  Search,
  Shield,
  X,
  XCircle,
} from 'lucide-react';
import { SCHOOL_LEVELS, type School, type SchoolLevel, type SchoolRegistration } from '../types';
import { LIMITS, PATTERNS, sanitizeEmail, validateSchoolInput } from '../utils/validation';
import { SadipLogo } from './SadipLogo';

interface SuperAdminViewProps {
  schools: School[];
  registrations: SchoolRegistration[];
  activeSchoolId: string | null;
  onEnterSchool: (school: School) => void;
  onCreateTenantSchool: (input: {
    name: string;
    level?: SchoolLevel;
    principalName: string;
    adminName?: string;
    whatsapp?: string;
    npsn: string;
    address: string;
    academicYear: string;
    weekendDays: number[];
    adminEmail?: string;
  }) => Promise<void>;
  onToggleSchoolStatus: (schoolId: string, nextStatus: 'active' | 'suspended') => Promise<void>;
  onApproveRegistration: (reg: SchoolRegistration) => Promise<void>;
  onRejectRegistration: (reg: SchoolRegistration, reason: string) => Promise<void>;
}

function formatTs(ts?: Timestamp): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return ts.toDate().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const SuperAdminView: React.FC<SuperAdminViewProps> = ({
  schools,
  registrations,
  activeSchoolId,
  onEnterSchool,
  onCreateTenantSchool,
  onToggleSchoolStatus,
  onApproveRegistration,
  onRejectRegistration,
}) => {
  const pendingRegistrations = useMemo(
    () =>
      [...registrations]
        .filter((r) => r.status === 'pending')
        .sort((a, b) => {
          const ta = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
          return tb - ta;
        }),
    [registrations]
  );

  const rejectedRegistrations = useMemo(
    () => registrations.filter((r) => r.status === 'rejected'),
    [registrations]
  );

  const [activeTab, setActiveTab] = useState<'schools' | 'registrations'>(
    pendingRegistrations.length > 0 ? 'registrations' : 'schools'
  );
  const userSelectedTabRef = useRef(false);

  useEffect(() => {
    if (!userSelectedTabRef.current && pendingRegistrations.length > 0) {
      setActiveTab('registrations');
    }
  }, [pendingRegistrations.length]);

  const schoolById = useMemo(() => {
    const map = new Map<string, School>();
    for (const s of schools) {
      map.set(s.id, s);
    }
    return map;
  }, [schools]);

  const [regStatusFilter, setRegStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Create Tenant School Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [level, setLevel] = useState<SchoolLevel>('TK');
  const [principalName, setPrincipalName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [npsn, setNpsn] = useState('');
  const [address, setAddress] = useState('');
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [adminEmail, setAdminEmail] = useState('');
  const [schoolDaysMode, setSchoolDaysMode] = useState<'mon_fri' | 'mon_sat'>('mon_fri');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Action states
  const [busySchoolId, setBusySchoolId] = useState<string | null>(null);
  const [busyRegId, setBusyRegId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<SchoolRegistration | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [inspectSchool, setInspectSchool] = useState<School | null>(null);
  const [inspectReg, setInspectReg] = useState<SchoolRegistration | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const filteredSchools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...schools]
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.npsn.toLowerCase().includes(q) ||
          (s.level || '').toLowerCase().includes(q) ||
          (s.principalName || '').toLowerCase().includes(q) ||
          (s.adminName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [schools, searchQuery]);

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...registrations]
      .filter((r) => {
        if (regStatusFilter !== 'all' && r.status !== regStatusFilter) return false;
        if (!q) return true;
        return (
          r.schoolName.toLowerCase().includes(q) ||
          r.level.toLowerCase().includes(q) ||
          r.principalName.toLowerCase().includes(q) ||
          r.adminName.toLowerCase().includes(q) ||
          r.adminEmail.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const order = { pending: 0, rejected: 1, approved: 2 };
        if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
        const ta = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
  }, [registrations, regStatusFilter, searchQuery]);

  const activeCount = schools.filter((s) => s.status === 'active').length;

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateSchoolInput({
      name,
      principalName,
      npsn,
      address,
      academicYear,
      whatsapp,
    });
    if (err) {
      setFormError(err);
      return;
    }
    const cleanAdminEmail = sanitizeEmail(adminEmail);
    if (cleanAdminEmail && !PATTERNS.EMAIL.test(cleanAdminEmail)) {
      setFormError('Format email Admin Sekolah tidak valid.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await onCreateTenantSchool({
        name,
        level,
        principalName,
        adminName,
        whatsapp,
        npsn,
        address,
        academicYear,
        weekendDays: schoolDaysMode === 'mon_fri' ? [0, 6] : [0],
        adminEmail: cleanAdminEmail || undefined,
      });
      setModalOpen(false);
      setName('');
      setPrincipalName('');
      setAdminName('');
      setWhatsapp('');
      setNpsn('');
      setAddress('');
      setAdminEmail('');
      setNotice({ type: 'success', text: 'Tenant sekolah baru berhasil dibuat.' });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Gagal membuat sekolah baru.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (school: School) => {
    setBusySchoolId(school.id);
    setNotice(null);
    try {
      const next = school.status === 'active' ? 'suspended' : 'active';
      await onToggleSchoolStatus(school.id, next);
      setNotice({
        type: 'success',
        text:
          next === 'suspended'
            ? `Sekolah ${school.name} berhasil dinonaktifkan sementara.`
            : `Sekolah ${school.name} berhasil diaktifkan kembali.`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal mengubah status sekolah.',
      });
    } finally {
      setBusySchoolId(null);
    }
  };

  const handleApprove = async (reg: SchoolRegistration) => {
    setBusyRegId(reg.id);
    setNotice(null);
    try {
      await onApproveRegistration(reg);
      setNotice({
        type: 'success',
        text: `Pendaftaran ${reg.schoolName} (${reg.level}) disetujui. Akun ${reg.adminEmail} kini aktif sebagai Admin Sekolah.`,
      });
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal menyetujui pendaftaran sekolah.',
      });
    } finally {
      setBusyRegId(null);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 3) {
      setRejectError('Tuliskan alasan penolakan minimal 3 karakter.');
      return;
    }
    setBusyRegId(rejectTarget.id);
    setRejectError(null);
    try {
      await onRejectRegistration(rejectTarget, rejectReason.trim());
      setNotice({
        type: 'success',
        text: `Pendaftaran ${rejectTarget.schoolName} ditolak.`,
      });
      setRejectTarget(null);
      setRejectReason('');
    } catch (error) {
      setRejectError(error instanceof Error ? error.message : 'Gagal menolak pendaftaran.');
    } finally {
      setBusyRegId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-indigo-50/90 via-white to-violet-50/80 border border-indigo-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <SadipLogo className="w-12 h-12 sm:w-14 sm:h-14" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-indigo-700 inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              <span>SADIP · Konsol Super Admin</span>
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-0.5">
              Manajemen Sekolah &amp; Persetujuan Pendaftaran
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Sistem Absensi Digital Praktis — Absensi Mudah, Cepat, dan Praktis.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setModalOpen(true);
          }}
          className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Sekolah</span>
        </button>
      </div>

      {/* Platform KPI Summary (4 Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-indigo-50/90 to-white border border-indigo-200/90 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-indigo-700">Total Sekolah Terdaftar</p>
          <p className="font-display text-3xl font-bold text-indigo-950 tabular-nums">
            {schools.length}
          </p>
          <p className="text-xs text-indigo-700/80">Ruang data terisolasi per schoolId</p>
        </div>
        <div className="bg-gradient-to-br from-emerald-50/90 to-white border border-emerald-200/90 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-emerald-700">Sekolah Aktif</p>
          <p className="font-display text-3xl font-bold text-emerald-700 tabular-nums">
            {activeCount}
          </p>
          <p className="text-xs text-emerald-700/80">Operasional absensi &amp; rekap</p>
        </div>
        <div className="bg-gradient-to-br from-orange-50/95 to-white border border-orange-200/90 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-orange-800">Menunggu Persetujuan</p>
          <p className="font-display text-3xl font-bold text-orange-700 tabular-nums">
            {pendingRegistrations.length}
          </p>
          <p className="text-xs text-orange-700/80">Pendaftaran sekolah baru</p>
        </div>
        <div className="bg-gradient-to-br from-rose-50/90 to-white border border-rose-200/90 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-semibold text-rose-700">Pendaftaran Ditolak</p>
          <p className="font-display text-3xl font-bold text-rose-700 tabular-nums">
            {rejectedRegistrations.length}
          </p>
          <p className="text-xs text-rose-700/80">Perlu perbaikan pendaftar</p>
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

      {/* Navigation Tabs & Search */}
      <div className="bg-white border border-indigo-200/75 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 p-1 bg-indigo-100/60 border border-indigo-200/60 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => {
              userSelectedTabRef.current = true;
              setActiveTab('registrations');
            }}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'registrations'
                ? 'bg-white text-indigo-950 shadow-sm'
                : 'text-indigo-900/75 hover:text-indigo-950'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-orange-600" />
            <span>Pendaftaran Sekolah ({registrations.length})</span>
            {pendingRegistrations.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-orange-100 border border-orange-200 text-orange-800 text-[10px] font-bold">
                {pendingRegistrations.length} Baru
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              userSelectedTabRef.current = true;
              setActiveTab('schools');
            }}
            className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'schools'
                ? 'bg-white text-indigo-950 shadow-sm'
                : 'text-indigo-900/75 hover:text-indigo-950'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-indigo-600" />
            <span>Sekolah Terdaftar ({schools.length})</span>
          </button>
        </div>

        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'registrations'
                ? 'Cari sekolah, jenjang, kepala sekolah, admin...'
                : 'Cari nama sekolah, jenjang, NPSN, kepala sekolah...'
            }
            className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      {/* TAB 1: SCHOOL REGISTRATIONS APPROVAL QUEUE */}
      {activeTab === 'registrations' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `Semua (${registrations.length})` },
                { id: 'pending', label: `Menunggu Persetujuan (${pendingRegistrations.length})` },
                {
                  id: 'approved',
                  label: `Disetujui (${registrations.filter((r) => r.status === 'approved').length})`,
                },
                { id: 'rejected', label: `Ditolak (${rejectedRegistrations.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRegStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  regStatusFilter === f.id
                    ? 'bg-sky-50 border-sky-300 text-sky-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredRegistrations.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
              <Clock className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="font-display text-base font-bold text-slate-900">
                Belum Ada Data Pendaftaran Sekolah
              </p>
              <p className="text-sm text-slate-500">
                Pendaftaran sekolah baru dari halaman depan akan tampil di sini untuk disetujui atau ditolak.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-indigo-200/80 rounded-2xl overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-indigo-600 text-white text-[11px] font-bold uppercase tracking-wider">
                      <th className="py-3.5 px-4">Sekolah &amp; Jenjang</th>
                      <th className="py-3.5 px-4">Kepala Sekolah</th>
                      <th className="py-3.5 px-4">Admin &amp; WhatsApp</th>
                      <th className="py-3.5 px-4">Tanggal Daftar</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-indigo-100 text-xs sm:text-sm">
                    {filteredRegistrations.map((reg) => (
                      <tr key={reg.id} className="odd:bg-white even:bg-indigo-50/45 hover:bg-indigo-100/50 transition-colors">
                        <td className="py-3.5 px-4 align-top">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold">
                              {reg.level}
                            </span>
                            <span className="font-semibold text-slate-900">{reg.schoolName}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{reg.address}</p>
                        </td>
                        <td className="py-3.5 px-4 align-top text-slate-800">
                          {reg.principalName}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <p className="font-medium text-slate-900">{reg.adminName}</p>
                          <p className="text-xs text-slate-500">{reg.adminEmail}</p>
                          <p className="text-xs font-mono text-slate-600 inline-flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-emerald-600" />
                            {reg.whatsapp}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 align-top text-xs text-slate-600 whitespace-nowrap">
                          {formatTs(reg.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          {reg.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-orange-50 border border-orange-200 text-orange-800 text-xs font-semibold">
                              <Clock className="w-3 h-3" />
                              Menunggu Persetujuan
                            </span>
                          )}
                          {reg.status === 'approved' && (() => {
                            const linkedSchool = reg.schoolId ? schoolById.get(reg.schoolId) : undefined;
                            const isSuspended = linkedSchool?.status === 'suspended';
                            return (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold ${
                                  isSuspended
                                    ? 'bg-slate-100 border-slate-200 text-slate-600'
                                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                }`}
                              >
                                {isSuspended ? (
                                  <PauseCircle className="w-3 h-3" />
                                ) : (
                                  <CheckCircle2 className="w-3 h-3" />
                                )}
                                {isSuspended ? 'DISETUJUI · NONAKTIF' : 'DISETUJUI · AKTIF'}
                              </span>
                            );
                          })()}
                          {reg.status === 'rejected' && (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                                <XCircle className="w-3 h-3" />
                                Ditolak
                              </span>
                              {reg.rejectionReason && (
                                <p className="text-[11px] text-rose-700 max-w-xs">
                                  Alasan: {reg.rejectionReason}
                                </p>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectReg(reg)}
                              className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Info</span>
                            </button>
                            {reg.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyRegId === reg.id}
                                  onClick={() => handleApprove(reg)}
                                  className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>{busyRegId === reg.id ? 'Memproses...' : 'Setujui'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyRegId === reg.id}
                                  onClick={() => {
                                    setRejectTarget(reg);
                                    setRejectReason('');
                                    setRejectError(null);
                                  }}
                                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Tolak</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REGISTERED SCHOOLS DIRECTORY */}
      {activeTab === 'schools' && (
        <>
          {filteredSchools.length === 0 ? (
            <div className="bg-white border border-indigo-200/80 rounded-2xl p-10 text-center space-y-3">
              <Building2 className="w-10 h-10 text-indigo-300 mx-auto" />
              <p className="font-display text-base font-bold text-slate-900">
                Belum Ada Sekolah Terdaftar
              </p>
              <p className="text-sm text-slate-500">
                Setujui pendaftaran sekolah baru atau klik &quot;Tambah Sekolah&quot; untuk menambahkan sekolah ke sistem SADIP (Sistem Absensi Digital Praktis).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSchools.map((sch) => {
                const isSelected = sch.id === activeSchoolId;
                return (
                  <div
                    key={sch.id}
                    className={`bg-white border rounded-2xl overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-sm ${
                      isSelected
                        ? 'border-indigo-400 ring-2 ring-indigo-200/80'
                        : sch.status === 'active'
                          ? 'border-indigo-200/80'
                          : 'border-slate-200'
                    }`}
                  >
                    <div
                      className={`h-1.5 w-full ${
                        sch.status === 'active'
                          ? 'bg-gradient-to-r from-indigo-500 to-violet-500'
                          : 'bg-slate-300'
                      }`}
                    />
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {sch.logoDataUrl ? (
                            <img
                              src={sch.logoDataUrl}
                              alt={`Logo ${sch.name}`}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-xl object-contain border border-slate-200 bg-white p-0.5 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                              <Building2 className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {sch.level && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold shrink-0">
                                  {sch.level}
                                </span>
                              )}
                              <h2 className="font-display text-base font-bold text-slate-900 truncate">
                                {sch.name}
                              </h2>
                            </div>
                            <p className="text-xs text-slate-500 font-mono truncate">
                              {sch.npsn ? `NPSN ${sch.npsn}` : sch.id}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${
                            sch.status === 'active'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-100 border-slate-200 text-slate-600'
                          }`}
                        >
                          {sch.status === 'active' ? 'AKTIF' : 'NONAKTIF'}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 space-y-1">
                        <p className="truncate">
                          <span className="text-slate-400">Kepala Sekolah:</span>{' '}
                          <span className="font-medium text-slate-800">
                            {sch.principalName || 'Belum diisi'}
                          </span>
                        </p>
                        {sch.managerEmails.length > 0 && (
                          <p className="truncate">
                            <span className="text-slate-400">Email Admin:</span>{' '}
                            <span className="font-medium text-slate-800">
                              {sch.managerEmails[0]}
                            </span>
                          </p>
                        )}
                        <p className="truncate">
                          <span className="text-slate-400">Tanggal Terdaftar:</span>{' '}
                          <span className="font-medium text-slate-800">
                            {formatTs(sch.createdAt)}
                          </span>
                        </p>
                        <p className="truncate">
                          <span className="text-slate-400">Tahun Ajaran:</span>{' '}
                          <span className="font-mono font-semibold text-slate-800">
                            {sch.academicYear}
                          </span>
                        </p>
                        <p className="truncate">
                          <span className="text-slate-400">Akun Anggota:</span>{' '}
                          <span className="font-mono font-semibold text-slate-800">
                            {sch.memberEmails.length} akun
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => onEnterSchool(sch)}
                        className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {isSelected ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Buka Ruang</span>
                          </>
                        ) : (
                          <>
                            <span>Masuk</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectSchool(sch)}
                        title="Lihat informasi sekolah"
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 transition-colors inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Info</span>
                      </button>
                      <button
                        type="button"
                        disabled={busySchoolId === sch.id}
                        onClick={() => handleToggleStatus(sch)}
                        title={sch.status === 'active' ? 'Nonaktifkan sekolah' : 'Aktifkan sekolah'}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {sch.status === 'active' ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5 text-rose-600" />
                            <span>Nonaktifkan</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Aktifkan</span>
                          </>
                        )}
                      </button>
                    </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Reject Registration Reason Modal */}
      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Tolak Pendaftaran Sekolah
              </h2>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-0.5">
              <p className="font-bold text-slate-900">
                {rejectTarget.schoolName} ({rejectTarget.level})
              </p>
              <p className="text-slate-600">
                Admin: {rejectTarget.adminName} ({rejectTarget.adminEmail})
              </p>
            </div>
            {rejectError && (
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-800">
                {rejectError}
              </div>
            )}
            <form onSubmit={handleRejectSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alasan Penolakan *
                </label>
                <textarea
                  required
                  rows={3}
                  maxLength={LIMITS.REJECTION_REASON_MAX}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Contoh: Alamat sekolah belum lengkap atau nomor WhatsApp tidak aktif."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busyRegId === rejectTarget.id}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {busyRegId === rejectTarget.id ? 'Menyimpan...' : 'Kirim Penolakan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect School Info Modal */}
      {inspectSchool && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Informasi Lengkap Sekolah
              </h2>
              <button
                type="button"
                onClick={() => setInspectSchool(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl p-4">
              <p>
                <span className="text-slate-500">Nama Sekolah:</span>{' '}
                <span className="font-bold text-slate-900">
                  {inspectSchool.name}
                  {inspectSchool.level ? ` (${inspectSchool.level})` : ''}
                </span>
              </p>
              <p>
                <span className="text-slate-500">ID Tenant (schoolId):</span>{' '}
                <span className="font-mono font-semibold text-slate-900">{inspectSchool.id}</span>
              </p>
              <p>
                <span className="text-slate-500">Status:</span>{' '}
                <span className="font-semibold text-slate-900">
                  {inspectSchool.status === 'active' ? 'Aktif' : 'Ditangguhkan'}
                </span>
              </p>
              <p>
                <span className="text-slate-500">Kepala Sekolah:</span>{' '}
                <span className="font-semibold text-slate-900">
                  {inspectSchool.principalName || '—'}
                </span>
              </p>
              {inspectSchool.adminName && (
                <p>
                  <span className="text-slate-500">Penanggung Jawab / Admin:</span>{' '}
                  <span className="font-semibold text-slate-900">{inspectSchool.adminName}</span>
                </p>
              )}
              {inspectSchool.whatsapp && (
                <p>
                  <span className="text-slate-500">Nomor WhatsApp:</span>{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {inspectSchool.whatsapp}
                  </span>
                </p>
              )}
              <p>
                <span className="text-slate-500">NPSN:</span>{' '}
                <span className="font-mono text-slate-900">{inspectSchool.npsn || '—'}</span>
              </p>
              <p>
                <span className="text-slate-500">Tahun Ajaran Aktif:</span>{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {inspectSchool.academicYear}
                </span>
              </p>
              <p>
                <span className="text-slate-500">Alamat:</span>{' '}
                <span className="text-slate-900">{inspectSchool.address || '—'}</span>
              </p>
              <p>
                <span className="text-slate-500">Email Pengelola:</span>{' '}
                <span className="text-slate-900">
                  {inspectSchool.managerEmails.join(', ') || '—'}
                </span>
              </p>
              <p>
                <span className="text-slate-500">Tanggal Terdaftar:</span>{' '}
                <span className="text-slate-900">{formatTs(inspectSchool.createdAt)}</span>
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInspectSchool(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inspect Registration Modal */}
      {inspectReg && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Detail Pendaftaran Sekolah
              </h2>
              <button
                type="button"
                onClick={() => setInspectReg(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl p-4">
              <p>
                <span className="text-slate-500">Nama Sekolah:</span>{' '}
                <span className="font-bold text-slate-900">
                  {inspectReg.schoolName} ({inspectReg.level})
                </span>
              </p>
              <p>
                <span className="text-slate-500">Alamat Sekolah:</span>{' '}
                <span className="text-slate-900">{inspectReg.address}</span>
              </p>
              <p>
                <span className="text-slate-500">Nama Kepala Sekolah:</span>{' '}
                <span className="font-semibold text-slate-900">{inspectReg.principalName}</span>
              </p>
              <p>
                <span className="text-slate-500">Penanggung Jawab / Admin:</span>{' '}
                <span className="font-semibold text-slate-900">{inspectReg.adminName}</span>
              </p>
              <p>
                <span className="text-slate-500">Email Admin:</span>{' '}
                <span className="text-slate-900">{inspectReg.adminEmail}</span>
              </p>
              <p>
                <span className="text-slate-500">Nomor WhatsApp:</span>{' '}
                <span className="font-mono font-semibold text-slate-900">{inspectReg.whatsapp}</span>
              </p>
              <p>
                <span className="text-slate-500">Tanggal Pengajuan:</span>{' '}
                <span className="text-slate-900">{formatTs(inspectReg.createdAt)}</span>
              </p>
              <p>
                <span className="text-slate-500">Status:</span>{' '}
                <span className="font-semibold text-slate-900">
                  {inspectReg.status === 'pending'
                    ? 'Menunggu Persetujuan'
                    : inspectReg.status === 'approved'
                      ? `Disetujui (${inspectReg.schoolId})`
                      : 'Ditolak'}
                </span>
              </p>
              {inspectReg.rejectionReason && (
                <p className="text-orange-800">
                  <span className="font-semibold">Alasan Penolakan:</span>{' '}
                  {inspectReg.rejectionReason}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              {inspectReg.status === 'pending' && (
                <button
                  type="button"
                  disabled={busyRegId === inspectReg.id}
                  onClick={async () => {
                    const target = inspectReg;
                    setInspectReg(null);
                    await handleApprove(target);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Setujui Pendaftaran
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectReg(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Tenant School Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Tambah Sekolah Baru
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

            <form onSubmit={handleCreateSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Sekolah *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.SCHOOL_NAME_MAX}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: TK Ceria Nusantara"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jenjang</label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value as SchoolLevel)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {SCHOOL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Kepala Sekolah
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.PRINCIPAL_NAME_MAX}
                    value={principalName}
                    onChange={(e) => setPrincipalName(e.target.value)}
                    placeholder="Dra. Hj. Ratna Dewi, M.Pd"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Admin Sekolah
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.DISPLAY_NAME_MAX}
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Ibu Siti Aminah"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NPSN</label>
                  <input
                    type="text"
                    maxLength={LIMITS.NPSN_MAX}
                    value={npsn}
                    onChange={(e) => setNpsn(e.target.value)}
                    placeholder="20109988"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tahun Ajaran Awal *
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
                    Email Admin Sekolah (Opsional)
                  </label>
                  <input
                    type="email"
                    maxLength={LIMITS.EMAIL_MAX}
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin.tk@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nomor WhatsApp (Opsional)
                  </label>
                  <input
                    type="tel"
                    maxLength={LIMITS.WHATSAPP_MAX}
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="081234567890"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alamat Sekolah
                </label>
                <input
                  type="text"
                  maxLength={LIMITS.ADDRESS_MAX}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Jl. Melati No. 12"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Hari Sekolah Efektif
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSchoolDaysMode('mon_fri')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      schoolDaysMode === 'mon_fri'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Senin – Jumat
                  </button>
                  <button
                    type="button"
                    onClick={() => setSchoolDaysMode('mon_sat')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      schoolDaysMode === 'mon_sat'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Senin – Sabtu
                  </button>
                </div>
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
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Menyimpan...' : 'Buat Sekolah Tenant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
