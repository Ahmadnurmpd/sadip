import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  MailCheck,
  QrCode,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  getRoleLabelIndonesia,
  SCHOOL_LEVELS,
  type SchoolJoinRequest,
  type SchoolLevel,
  type SchoolRegistration,
  type TeacherInvitation,
} from '../types';
import { LIMITS, validateSchoolRegistrationInput } from '../utils/validation';
import { OfficialFooterNotice } from './OfficialFooterNotice';
import { SadipLogo } from './SadipLogo';
import heroIllustrationJpg from '../assets/images/kindergarten_welcome_illustration_1796012752577.jpg';
import heroIllustrationWebp from '../assets/images/kindergarten_welcome_illustration_1796012752577.webp';

interface AuthScreenProps {
  user: User | null;
  authLoading: boolean;
  pendingInvites: TeacherInvitation[];
  myJoinRequests: SchoolJoinRequest[];
  myRegistrations: SchoolRegistration[];
  onGoogleLogin: () => Promise<void>;
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onEmailRegister: (displayName: string, email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onCheckVerification: () => Promise<void>;
  onSubmitNewSchoolRegistration: (input: {
    schoolName: string;
    level: SchoolLevel;
    address: string;
    principalName: string;
    adminName: string;
    adminEmail: string;
    whatsapp: string;
    password?: string;
  }) => Promise<void>;
  onAcceptInvite: (invite: TeacherInvitation) => Promise<void>;
  onJoinByInviteCode: (code: string) => Promise<void>;
  onSubmitJoinRequest: (
    schoolId: string,
    input: { displayName: string; nip: string; phone: string; message: string }
  ) => Promise<void>;
  onSignOut: () => Promise<void>;
  errorMessage: string | null;
}

function formatRegistrationDate(reg: SchoolRegistration): string {
  const ts = reg.createdAt;
  if (!ts || typeof ts.toDate !== 'function') return 'Baru saja';
  return ts.toDate().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  user,
  authLoading,
  pendingInvites,
  myJoinRequests,
  myRegistrations,
  onGoogleLogin,
  onEmailLogin,
  onEmailRegister,
  onResetPassword,
  onResendVerification,
  onCheckVerification,
  onSubmitNewSchoolRegistration,
  onAcceptInvite,
  onJoinByInviteCode,
  onSubmitJoinRequest,
  onSignOut,
  errorMessage,
}) => {
  // Public Front Page view mode when signed out: landing | login | register_school
  const [publicView, setPublicView] = useState<'landing' | 'login' | 'register_school'>('landing');
  const [welcomeBannerFailed, setWelcomeBannerFailed] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  // Email & Password auth state (Login / Teacher Register / Reset)
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'reset'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authSuccessMsg, setAuthSuccessMsg] = useState<string | null>(null);

  // School Registration 8-field form state
  const [regSchoolName, setRegSchoolName] = useState('');
  const [regLevel, setRegLevel] = useState<SchoolLevel>('TK');
  const [regAddress, setRegAddress] = useState('');
  const [regPrincipalName, setRegPrincipalName] = useState('');
  const [regAdminName, setRegAdminName] = useState('');
  const [regAdminEmail, setRegAdminEmail] = useState('');
  const [regWhatsapp, setRegWhatsapp] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [resubmittingRejected, setResubmittingRejected] = useState(false);

  // Authenticated onboarding mode (for verified users without a school or registration)
  const [onboardingTab, setOnboardingTab] = useState<'create_school' | 'invite_code' | 'join_request'>(
    'create_school'
  );
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [joinSchoolId, setJoinSchoolId] = useState('');
  const [joinDisplayName, setJoinDisplayName] = useState('');
  const [joinNip, setJoinNip] = useState('');
  const [joinPhone, setJoinPhone] = useState('');
  const [joinMessage, setJoinMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.email) {
      setRegAdminEmail(user.email);
    }
    if (user?.displayName && !regAdminName) {
      setRegAdminName(user.displayName);
    }
  }, [user?.email, user?.displayName]); // eslint-disable-line react-hooks/exhaustive-deps

  const sortedRegistrations = [...myRegistrations].sort((a, b) => {
    const ta = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
    return tb - ta;
  });
  const latestPendingReg = sortedRegistrations.find((r) => r.status === 'pending') || null;
  const latestRejectedReg =
    !latestPendingReg && sortedRegistrations[0]?.status === 'rejected'
      ? sortedRegistrations[0]
      : null;

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setAuthSuccessMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Masukkan alamat email yang valid.');
      return;
    }

    if (authTab === 'reset') {
      setSubmitting(true);
      try {
        await onResetPassword(trimmedEmail);
        setAuthSuccessMsg(
          `Tautan atur ulang kata sandi telah dikirim ke ${trimmedEmail}. Periksa kotak masuk atau folder spam Anda.`
        );
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Gagal mengirim email reset kata sandi.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setLocalError('Kata sandi minimal 6 karakter.');
      return;
    }

    if (authTab === 'register') {
      if (fullName.trim().length < 2) {
        setLocalError('Nama lengkap minimal 2 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
      setSubmitting(true);
      try {
        await onEmailRegister(fullName.trim(), trimmedEmail, password);
        setAuthSuccessMsg(
          'Akun berhasil dibuat. Silakan cek email Anda untuk memverifikasi alamat email sebelum melanjutkan.'
        );
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Gagal mendaftarkan akun.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      await onEmailLogin(trimmedEmail, password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal masuk dengan email dan kata sandi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSchoolRegistrationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setAuthSuccessMsg(null);

    const effectiveEmail = user?.email || regAdminEmail;
    const validationErr = validateSchoolRegistrationInput({
      schoolName: regSchoolName,
      level: regLevel,
      address: regAddress,
      principalName: regPrincipalName,
      adminName: regAdminName,
      adminEmail: effectiveEmail,
      whatsapp: regWhatsapp,
    });
    if (validationErr) {
      setLocalError(validationErr);
      return;
    }

    if (!user) {
      if (regPassword.length < 6) {
        setLocalError('Password akun admin minimal 6 karakter.');
        return;
      }
      if (regPassword !== regConfirmPassword) {
        setLocalError('Konfirmasi password akun admin tidak cocok.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await onSubmitNewSchoolRegistration({
        schoolName: regSchoolName,
        level: regLevel,
        address: regAddress,
        principalName: regPrincipalName,
        adminName: regAdminName,
        adminEmail: effectiveEmail,
        whatsapp: regWhatsapp,
        password: user ? undefined : regPassword,
      });
      setResubmittingRejected(false);
      setRegPassword('');
      setRegConfirmPassword('');
      setAuthSuccessMsg(
        user
          ? 'Pendaftaran sekolah berhasil dikirim dengan status MENUNGGU PERSETUJUAN Super Admin.'
          : 'Akun admin berhasil dibuat! Silakan cek kotak masuk email Anda untuk memverifikasi email agar pendaftaran sekolah diteruskan ke Super Admin.'
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran sekolah.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = inviteCodeInput.trim();
    if (!code) {
      setLocalError('Masukkan Kode Undangan yang diberikan Admin / Kepala Sekolah.');
      return;
    }
    setLocalError(null);
    setAuthSuccessMsg(null);
    setSubmitting(true);
    try {
      await onJoinByInviteCode(code);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Kode undangan tidak valid atau kedaluwarsa.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSchoolId = joinSchoolId.trim();
    if (!targetSchoolId) {
      setLocalError('Masukkan ID Sekolah (schoolId) tujuan.');
      return;
    }
    setLocalError(null);
    setAuthSuccessMsg(null);
    setSubmitting(true);
    try {
      await onSubmitJoinRequest(targetSchoolId, {
        displayName: joinDisplayName.trim() || user?.displayName || '',
        nip: joinNip.trim(),
        phone: joinPhone.trim(),
        message: joinMessage.trim(),
      });
      setJoinMessage('');
      setAuthSuccessMsg(
        'Permintaan bergabung berhasil dikirim. Menunggu persetujuan Admin Sekolah atau Kepala Sekolah.'
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal mengirim permintaan bergabung.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccept = async (invite: TeacherInvitation) => {
    setLocalError(null);
    setSubmitting(true);
    try {
      await onAcceptInvite(invite);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal menerima undangan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerificationCheck = async () => {
    setLocalError(null);
    setAuthSuccessMsg(null);
    setSubmitting(true);
    try {
      await onCheckVerification();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal memeriksa status verifikasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    setLocalError(null);
    setAuthSuccessMsg(null);
    setSubmitting(true);
    try {
      await onResendVerification();
      setAuthSuccessMsg('Email verifikasi baru telah dikirim. Periksa kotak masuk atau spam Anda.');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal mengirim ulang email verifikasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartResubmitFromRejected = (reg: SchoolRegistration) => {
    setRegSchoolName(reg.schoolName);
    setRegLevel(reg.level);
    setRegAddress(reg.address);
    setRegPrincipalName(reg.principalName);
    setRegAdminName(reg.adminName);
    setRegAdminEmail(user?.email || reg.adminEmail);
    setRegWhatsapp(reg.whatsapp);
    setResubmittingRejected(true);
    setLocalError(null);
    setAuthSuccessMsg(null);
  };

  // =========================================================================
  // A. HALAMAN DEPAN (LANDING PAGE) WHEN SIGNED OUT
  // =========================================================================
  if (!user && publicView === 'landing') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {/* Top Navbar */}
        <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
            <div className="flex items-center gap-2.5 shrink-0">
              <SadipLogo className="w-10 h-10" />
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
                SADIP
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  setAuthSuccessMsg(null);
                  setAuthTab('login');
                  setPublicView('login');
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-600 bg-white hover:bg-emerald-50 text-emerald-800 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4 text-emerald-700" />
                <span>Login</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  setAuthSuccessMsg(null);
                  setPublicView('register_school');
                }}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Building2 className="w-4 h-4" />
                <span>Daftar Sekolah</span>
              </button>
            </div>
          </div>
        </header>

        {/* Hero Welcome Banner Section */}
        <main className="flex-1">
          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-8 sm:pb-10">
            <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl overflow-hidden">
              {/* Full uncropped responsive welcome banner */}
              <div className="w-full bg-sky-50">
                {!welcomeBannerFailed ? (
                  <picture className="block w-full">
                    <source
                      srcSet={`${import.meta.env.BASE_URL}assets/aistudio/Colorful_SADIP_School_Welcome_Banner_0d2957d3.webp`}
                      type="image/webp"
                    />
                    <img
                      src={`${import.meta.env.BASE_URL}assets/aistudio/Colorful_SADIP_School_Welcome_Banner_0d2957d3.png`}
                      alt="Selamat Datang di SADIP â€” Sistem Absensi Digital Praktis, Absensi Mudah, Cepat, dan Praktis."
                      width={1672}
                      height={941}
                      decoding="async"
                      fetchPriority="high"
                      referrerPolicy="no-referrer"
                      onError={() => setWelcomeBannerFailed(true)}
                      className="w-full h-auto block"
                    />
                  </picture>
                ) : (
                  <div className="w-full aspect-[16/9] bg-gradient-to-br from-emerald-50 via-white to-sky-50 flex flex-col items-center justify-center p-6 text-center gap-3">
                    <SadipLogo className="w-16 h-16" />
                    <p className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                      Selamat Datang di SADIP
                    </p>
                    <p className="text-sm font-semibold text-emerald-700">
                      Sistem Absensi Digital Praktis Â· Absensi Mudah, Cepat, dan Praktis.
                    </p>
                  </div>
                )}
              </div>

              {/* Action bar neatly placed below the banner */}
              <div className="border-t border-slate-200 bg-white px-5 py-5 sm:px-8 sm:py-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
                <div className="space-y-1 max-w-2xl">
                  <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 text-balance">
                    Selamat Datang di SADIP â€” Sistem Absensi Digital Praktis
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Kelola kehadiran siswa TK, PAUD, KB, dan RA secara manual maupun pemindaian QR Code, lengkapi kalender hari efektif, serta unduh rekap otomatis dalam hitungan detik.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setAuthSuccessMsg(null);
                      setAuthTab('login');
                      setPublicView('login');
                    }}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border-2 border-emerald-600 bg-white hover:bg-emerald-50 text-emerald-800 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <LogIn className="w-4 h-4 text-emerald-700" />
                    <span>Login</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setAuthSuccessMsg(null);
                      setPublicView('register_school');
                    }}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Building2 className="w-4 h-4" />
                    <span>Daftar Sekolah</span>
                  </button>
                </div>
              </div>

              {/* Invitation activation strip */}
              <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 sm:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
                <p>
                  Sudah diundang Admin Sekolah sebagai Guru atau Kepala Sekolah?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setAuthSuccessMsg(null);
                      setAuthTab('register');
                      setPublicView('login');
                    }}
                    className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                  >
                    Aktivasi Akun Undangan
                  </button>
                </p>
                <p className="text-slate-500">
                  Data Sekolah Terisolasi Â· Verifikasi Email &amp; Persetujuan Super Admin
                </p>
              </div>
            </div>
          </section>

          {/* Benefits / Info Section */}
          <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-emerald-700">SADIP Â· Sistem Absensi Digital Praktis</p>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 text-balance">
                  Dirancang Ramah Guru dan Pengelola Sekolah TK &amp; PAUD
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Absensi Mudah, Cepat, dan Praktis.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <QrCode className="w-5 h-5" />
                </div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Absensi Manual &amp; QR Code
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Catat Hadir, Sakit, Izin, dan Alpa secara cepat dari kelas atau pindai kartu QR siswa.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Rekap Otomatis PDF &amp; Excel
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Rekap per siswa, per kelas, dan laporan seluruh sekolah lengkap dengan pengesahan kepala sekolah.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Kalender Akademik Efektif
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Atur tahun ajaran, hari masuk sekolah, dan hari libur agar persentase kehadiran akurat.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Monitoring Kepala Sekolah
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Pantau progres absensi seluruh kelas dan guru secara real-time dalam satu layar.
                </p>
              </div>
            </div>
          </section>
        </main>

        {/* Quiet Footer */}
        <footer className="bg-white border-t border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <SadipLogo className="w-5 h-5 shrink-0" />
              <span className="font-display font-bold text-slate-900">SADIP</span>
              <span aria-hidden="true">Â·</span>
              <span className="font-semibold text-emerald-700">Sistem Absensi Digital Praktis</span>
            </div>
            <OfficialFooterNotice className="sm:ml-auto" />
          </div>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // B. SHARED TWO-COLUMN SHELL FOR LOGIN / SCHOOL REGISTRATION / ONBOARDING
  // =========================================================================
  const renderSchoolRegistrationForm = (requirePassword: boolean) => (
    <form onSubmit={handleSchoolRegistrationSubmit} className="space-y-3.5">
      <div className="space-y-1">
        {!user && (
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              setAuthSuccessMsg(null);
              setPublicView('landing');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 mb-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Halaman Depan</span>
          </button>
        )}
        <div className="flex items-center gap-2.5">
          <SadipLogo className="w-9 h-9 sm:w-10 sm:h-10" />
          <h2 className="font-display text-xl font-bold text-slate-900">
            Formulir Pendaftaran Sekolah Baru
          </h2>
        </div>
        <p className="text-xs text-slate-600">
          <span className="font-semibold text-emerald-700">SADIP (Sistem Absensi Digital Praktis)</span> â€” Absensi Mudah, Cepat, dan Praktis. Lengkapi data resmi sekolah Anda; setelah verifikasi email, pendaftaran akan ditinjau Super Admin sebelum diaktifkan.
        </p>
      </div>

      {(errorMessage || localError) && (
        <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-xs sm:text-sm text-orange-800">
          {localError || errorMessage}
        </div>
      )}

      {authSuccessMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900">
          {authSuccessMsg}
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          1. Nama Lengkap Sekolah *
        </label>
        <input
          type="text"
          required
          maxLength={LIMITS.SCHOOL_NAME_MAX}
          value={regSchoolName}
          onChange={(e) => setRegSchoolName(e.target.value)}
          placeholder="Contoh: TK Islam Harapan Bangsa"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          2. Jenjang Pendidikan *
        </label>
        <div className="grid grid-cols-4 gap-2 p-1 bg-slate-100 rounded-xl">
          {SCHOOL_LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setRegLevel(lvl)}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                regLevel === lvl
                  ? 'bg-white text-emerald-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          3. Alamat Sekolah *
        </label>
        <input
          type="text"
          required
          maxLength={LIMITS.ADDRESS_MAX}
          value={regAddress}
          onChange={(e) => setRegAddress(e.target.value)}
          placeholder="Contoh: Jl. Melati No. 12, Kec. Kebayoran Baru, Jakarta Selatan"
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            4. Nama Kepala Sekolah *
          </label>
          <input
            type="text"
            required
            maxLength={LIMITS.PRINCIPAL_NAME_MAX}
            value={regPrincipalName}
            onChange={(e) => setRegPrincipalName(e.target.value)}
            placeholder="Dra. Hj. Ratna Dewi, M.Pd"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            5. Nama Penanggung Jawab / Admin *
          </label>
          <input
            type="text"
            required
            maxLength={LIMITS.DISPLAY_NAME_MAX}
            value={regAdminName}
            onChange={(e) => setRegAdminName(e.target.value)}
            placeholder="Ibu Siti Aminah, S.Pd"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            6. Email Admin *
          </label>
          <input
            type="email"
            required
            readOnly={Boolean(user?.email)}
            maxLength={LIMITS.EMAIL_MAX}
            value={user?.email || regAdminEmail}
            onChange={(e) => setRegAdminEmail(e.target.value)}
            placeholder="admin@tkharapan.sch.id"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 read-only:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            7. Nomor WhatsApp *
          </label>
          <input
            type="tel"
            required
            maxLength={LIMITS.WHATSAPP_MAX}
            value={regWhatsapp}
            onChange={(e) => setRegWhatsapp(e.target.value)}
            placeholder="081234567890"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      {requirePassword && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              8. Password Akun Admin *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ulangi Password *
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={regConfirmPassword}
              onChange={(e) => setRegConfirmPassword(e.target.value)}
              placeholder="Ulangi password"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>
      )}

      <p className="text-[11px] text-slate-500 leading-relaxed">
        Akun dibuat melalui Firebase Authentication tanpa menyimpan password di database. Status pendaftaran awal adalah{' '}
        <span className="font-semibold text-slate-700">MENUNGGU PERSETUJUAN</span> Super Admin.
      </p>

      <button
        type="submit"
        disabled={submitting}
        className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
      >
        {submitting ? 'Memproses Pendaftaran...' : 'Daftarkan Sekolah & Kirim Verifikasi Email'}
      </button>
    </form>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto bg-white border border-slate-200 rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Visual Column */}
        <div className="lg:col-span-5 bg-emerald-50/60 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-slate-200">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <SadipLogo className="w-16 h-16 sm:w-20 sm:h-20" />
              <div>
                <span className="font-display text-xl font-bold tracking-tight text-slate-900 block leading-none">
                  SADIP
                </span>
                <span className="text-xs font-semibold text-emerald-700 block mt-1">
                  Sistem Absensi Digital Praktis
                </span>
              </div>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 leading-tight text-balance">
              Absensi Mudah, Cepat, dan Praktis.
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Setiap sekolah memiliki ruang data terisolasi untuk Admin Sekolah, Kepala Sekolah, dan Guru Kelas secara terintegrasi.
            </p>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-white aspect-[4/3]">
            {!imgFailed ? (
              <picture className="block w-full h-full">
                <source srcSet={heroIllustrationWebp} type="image/webp" />
                <img
                  src={heroIllustrationJpg}
                  alt="Ilustrasi ruang kelas sekolah SADIP Sistem Absensi Digital Praktis"
                  width={960}
                  height={717}
                  decoding="async"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              </picture>
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-emerald-50 via-white to-sky-50 flex flex-col items-center justify-center p-6 text-center gap-3">
                <SadipLogo className="w-24 h-24" />
                <p className="text-sm font-semibold text-slate-800">SADIP Â· Sistem Absensi Digital Praktis</p>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-600">
                Data siswa dan absensi hanya dapat diakses oleh sekolah masing-masing.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <Users className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <p className="text-xs text-slate-600">
                Guru yang diundang dapat mendaftar menggunakan email undangan dan mengatur password sendiri.
              </p>
            </div>
          </div>
        </div>

        {/* Right Action Column */}
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
          {!user ? (
            publicView === 'register_school' ? (
              renderSchoolRegistrationForm(true)
            ) : (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setAuthSuccessMsg(null);
                      setPublicView('landing');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 mb-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali ke Halaman Depan</span>
                  </button>
                  <p className="text-xs font-semibold text-emerald-700">
                    SADIP Â· Sistem Absensi Digital Praktis Â· Portal Admin, Kepala Sekolah &amp; Guru
                  </p>
                  <h2 className="font-display text-2xl font-bold text-slate-900">
                    Masuk atau Aktivasi Akun
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Masuk ke sekolah Anda atau buat akun baru untuk menerima undangan guru dari sekolah.
                  </p>
                </div>

                {/* Auth Mode Tabs */}
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setLocalError(null);
                      setAuthSuccessMsg(null);
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      authTab === 'login'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('register');
                      setLocalError(null);
                      setAuthSuccessMsg(null);
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      authTab === 'register'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Daftar Akun Guru
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('reset');
                      setLocalError(null);
                      setAuthSuccessMsg(null);
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      authTab === 'reset'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Lupa Sandi
                  </button>
                </div>

                {(errorMessage || localError) && (
                  <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-xs sm:text-sm text-orange-800">
                    {localError || errorMessage}
                  </div>
                )}

                {authSuccessMsg && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-900">
                    {authSuccessMsg}
                  </div>
                )}

                <form onSubmit={handleEmailAuthSubmit} className="space-y-3">
                  {authTab === 'register' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Lengkap Guru / Staf *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={LIMITS.DISPLAY_NAME_MAX}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Contoh: Ibu Sari Wulandari, S.Pd"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Alamat Email *
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@sekolah.sch.id"
                        className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  {authTab !== 'reset' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Kata Sandi *
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                    </div>
                  )}

                  {authTab === 'register' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Konfirmasi Kata Sandi *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || authLoading}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {submitting
                      ? 'Memproses...'
                      : authTab === 'register'
                        ? 'Buat Akun & Atur Password Saya'
                        : authTab === 'reset'
                          ? 'Kirim Tautan Atur Ulang Sandi'
                          : 'Masuk dengan Email & Kata Sandi'}
                  </button>
                </form>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="shrink mx-3 text-xs text-slate-400">atau</span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={onGoogleLogin}
                  disabled={authLoading || submitting}
                  className="w-full min-h-[46px] flex items-center justify-center gap-3 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white font-semibold text-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                    />
                  </svg>
                  <span>{authLoading ? 'Memproses Masuk...' : 'Masuk dengan Google'}</span>
                </button>

                <div className="pt-2 border-t border-slate-200 text-center">
                  <p className="text-xs text-slate-600">
                    Ingin mendaftarkan sekolah baru?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setLocalError(null);
                        setAuthSuccessMsg(null);
                        setPublicView('register_school');
                      }}
                      className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                    >
                      Daftar Sekolah di sini
                    </button>
                  </p>
                </div>
              </div>
            )
          ) : !user.emailVerified ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Masuk sebagai</p>
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {user.displayName || user.email}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar
                </button>
              </div>

              <div className="p-5 rounded-2xl border border-amber-200 bg-amber-50/70 space-y-3">
                <div className="flex items-start gap-3">
                  <MailCheck className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Verifikasi Alamat Email Anda
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      Kami telah mengirimkan tautan verifikasi ke{' '}
                      <span className="font-semibold">{user.email}</span>. Klik tautan pada email Anda, lalu tekan tombol{' '}
                      <span className="font-semibold">&quot;Saya Sudah Verifikasi Email&quot;</span> agar sistem melanjutkan proses akun/pendaftaran sekolah Anda.
                    </p>
                  </div>
                </div>
              </div>

              {(errorMessage || localError) && (
                <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-sm text-orange-800">
                  {localError || errorMessage}
                </div>
              )}

              {authSuccessMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                  {authSuccessMsg}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleVerificationCheck}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{submitting ? 'Memeriksa...' : 'Saya Sudah Verifikasi Email'}</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleResend}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                  <span>Kirim Ulang Email Verifikasi</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Masuk sebagai</p>
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {user.displayName || user.email}
                  </p>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar
                </button>
              </div>

              {(errorMessage || localError) && (
                <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-sm text-orange-800">
                  {localError || errorMessage}
                </div>
              )}

              {authSuccessMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
                  {authSuccessMsg}
                </div>
              )}

              {/* Pending Invites ALWAYS prioritized if found */}
              {pendingInvites.length > 0 && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Undangan Akun Sekolah Ditemukan
                    </h2>
                    <p className="text-xs text-slate-600">
                      Administrator atau Kepala Sekolah telah menautkan email Anda ke sekolah berikut.
                    </p>
                  </div>

                  {pendingInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 space-y-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">{inv.schoolName}</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Peran:{' '}
                          <span className="font-semibold">{getRoleLabelIndonesia(inv.role)}</span> Â·
                          Nama: {inv.teacherName}
                        </p>
                        {inv.role === 'teacher' && (
                          <p className="text-xs text-slate-600 mt-0.5">
                            Kelas:{' '}
                            {inv.assignedClasses.length > 0
                              ? inv.assignedClasses.join(', ')
                              : 'Dapat membuat kelas baru'}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleAccept(inv)}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {submitting ? 'Memproses...' : 'Hubungkan Akun & Masuk Sekolah'}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Pending School Registration Approval Screen */}
              {latestPendingReg ? (
                <div className="space-y-4">
                  <div className="p-5 rounded-2xl border border-orange-200 bg-orange-50/75 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Clock className="w-6 h-6 text-orange-600 shrink-0" />
                        <div>
                          <span className="inline-block px-2.5 py-0.5 rounded-md bg-orange-100 border border-orange-200 text-orange-800 text-[11px] font-bold tracking-wide">
                            MENUNGGU PERSETUJUAN
                          </span>
                          <h2 className="font-display text-lg font-bold text-slate-900 mt-1">
                            {latestPendingReg.schoolName} ({latestPendingReg.level})
                          </h2>
                        </div>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      Pendaftaran sekolah Anda telah diterima dan sedang ditinjau oleh{' '}
                      <span className="font-semibold">Super Admin</span>. Akses dashboard produksi sekolah akan aktif otomatis setelah pendaftaran disetujui.
                    </p>
                    <div className="bg-white border border-orange-200/80 rounded-xl p-3.5 text-xs space-y-1.5 text-slate-700">
                      <p>
                        <span className="text-slate-500">Kepala Sekolah:</span>{' '}
                        <span className="font-semibold text-slate-900">
                          {latestPendingReg.principalName}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-500">Penanggung Jawab:</span>{' '}
                        <span className="font-semibold text-slate-900">
                          {latestPendingReg.adminName}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-500">WhatsApp:</span>{' '}
                        <span className="font-mono font-semibold text-slate-900">
                          {latestPendingReg.whatsapp}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-500">Alamat:</span> {latestPendingReg.address}
                      </p>
                      <p>
                        <span className="text-slate-500">Tanggal Pengajuan:</span>{' '}
                        {formatRegistrationDate(latestPendingReg)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : latestRejectedReg && !resubmittingRejected ? (
                <div className="space-y-4">
                  <div className="p-5 rounded-2xl border border-rose-200 bg-rose-50/75 space-y-3">
                    <div className="flex items-start gap-3">
                      <XCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-rose-100 border border-rose-200 text-rose-800 text-[11px] font-bold">
                          PENDAFTARAN DITOLAK
                        </span>
                        <h2 className="font-display text-lg font-bold text-slate-900">
                          {latestRejectedReg.schoolName} ({latestRejectedReg.level})
                        </h2>
                        <p className="text-xs sm:text-sm text-rose-900 pt-1">
                          <span className="font-semibold">Alasan Penolakan:</span>{' '}
                          {latestRejectedReg.rejectionReason || 'Data pendaftaran perlu diperbaiki.'}
                        </p>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStartResubmitFromRejected(latestRejectedReg)}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    Perbaiki &amp; Ajukan Ulang Pendaftaran Sekolah
                  </button>
                </div>
              ) : (
                <>
                  {myJoinRequests.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-700">
                        Status Pengajuan Bergabung Anda:
                      </p>
                      {myJoinRequests.map((req) => (
                        <div
                          key={req.id}
                          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                            req.status === 'approved'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : req.status === 'rejected'
                                ? 'bg-rose-50 border-rose-200 text-rose-900'
                                : 'bg-orange-50 border-orange-200 text-orange-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold truncate">{req.schoolName || req.schoolId}</p>
                            <p className="text-[11px] opacity-85 truncate">ID: {req.schoolId}</p>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-white/80 font-semibold shrink-0">
                            {req.status === 'approved'
                              ? 'Disetujui (Klik undangan di atas)'
                              : req.status === 'rejected'
                                ? 'Ditolak'
                                : 'Menunggu Persetujuan'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Onboarding Option Switcher */}
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setOnboardingTab('create_school');
                        setLocalError(null);
                        setAuthSuccessMsg(null);
                      }}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        onboardingTab === 'create_school'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Daftar Sekolah
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOnboardingTab('invite_code');
                        setLocalError(null);
                        setAuthSuccessMsg(null);
                      }}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        onboardingTab === 'invite_code'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Kode Undangan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOnboardingTab('join_request');
                        setLocalError(null);
                        setAuthSuccessMsg(null);
                      }}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        onboardingTab === 'join_request'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Ajukan Gabung
                    </button>
                  </div>

                  {onboardingTab === 'create_school' && renderSchoolRegistrationForm(false)}

                  {onboardingTab === 'invite_code' && (
                    <form onSubmit={handleJoinCodeSubmit} className="space-y-3.5">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-emerald-600" />
                          <h2 className="font-display text-lg font-bold text-slate-900">
                            Gabung dengan Kode Undangan Guru
                          </h2>
                        </div>
                        <p className="text-xs text-slate-600">
                          Masukkan Kode Undangan yang dibuat Admin atau Kepala Sekolah dari menu Data Guru.
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Kode Undangan Sekolah *
                        </label>
                        <input
                          type="text"
                          required
                          value={inviteCodeInput}
                          onChange={(e) => setInviteCodeInput(e.target.value)}
                          placeholder="Contoh: KODE_AB12CD34"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {submitting ? 'Memverifikasi Kode...' : 'Gabung Sekolah dengan Kode'}
                      </button>
                    </form>
                  )}

                  {onboardingTab === 'join_request' && (
                    <form onSubmit={handleJoinRequestSubmit} className="space-y-3.5">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <UserPlus className="w-4 h-4 text-sky-600" />
                          <h2 className="font-display text-lg font-bold text-slate-900">
                            Ajukan Persetujuan Bergabung
                          </h2>
                        </div>
                        <p className="text-xs text-slate-600">
                          Masukkan ID Sekolah (schoolId) untuk mengajukan akses guru. Admin Sekolah atau Kepala Sekolah akan menyetujui akun Anda.
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          ID Sekolah (schoolId) *
                        </label>
                        <input
                          type="text"
                          required
                          value={joinSchoolId}
                          onChange={(e) => setJoinSchoolId(e.target.value)}
                          placeholder="Contoh: tk_e30714edd287424d"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nama Lengkap Guru
                        </label>
                        <input
                          type="text"
                          maxLength={LIMITS.DISPLAY_NAME_MAX}
                          value={joinDisplayName}
                          onChange={(e) => setJoinDisplayName(e.target.value)}
                          placeholder={user.displayName || 'Contoh: Ibu Rina Kartika, S.Pd'}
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
                            value={joinNip}
                            onChange={(e) => setJoinNip(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            No. HP (Opsional)
                          </label>
                          <input
                            type="text"
                            maxLength={LIMITS.PHONE_MAX}
                            value={joinPhone}
                            onChange={(e) => setJoinPhone(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono text-slate-900"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Catatan untuk Admin / Kepsek (Opsional)
                        </label>
                        <input
                          type="text"
                          maxLength={LIMITS.NOTES_MAX}
                          value={joinMessage}
                          onChange={(e) => setJoinMessage(e.target.value)}
                          placeholder="Contoh: Wali kelas TK A Melati"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {submitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan Bergabung'}
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
      <footer className="max-w-5xl w-full mx-auto mt-5 px-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <SadipLogo className="w-4 h-4 shrink-0" />
          <span className="font-display font-bold text-slate-700">SADIP</span>
          <span aria-hidden="true">Â·</span>
          <span className="font-semibold text-emerald-700">Sistem Absensi Digital Praktis</span>
        </div>
        <OfficialFooterNotice className="sm:ml-auto" />
      </footer>
    </div>
  );
};

