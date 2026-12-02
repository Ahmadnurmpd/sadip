import React, { useState } from 'react';
import {
  Activity,
  Building2,
  CalendarCheck2,
  CalendarDays,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { getRoleLabelIndonesia, type AppView, type School, type UserProfile } from '../types';
import { OfficialFooterNotice } from './OfficialFooterNotice';
import { SadipLogo } from './SadipLogo';

interface LayoutProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  school: School | null;
  currentUser: UserProfile;
  accessibleClassNames: string[];
  onSignOut: () => Promise<void>;
  children: React.ReactNode;
}

interface NavItemConfig {
  id: AppView;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  managersOnly?: boolean;
}

const ALL_SCHOOL_NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'monitoring', label: 'Monitoring', shortLabel: 'Monitoring', icon: Activity },
  { id: 'school_data', label: 'Data Sekolah', shortLabel: 'Sekolah', icon: Building2 },
  { id: 'teachers', label: 'Data Guru', shortLabel: 'Guru', icon: GraduationCap, managersOnly: true },
  { id: 'classes', label: 'Data Kelas', shortLabel: 'Kelas', icon: FolderKanban },
  { id: 'students', label: 'Data Siswa', shortLabel: 'Siswa', icon: Users },
  { id: 'attendance', label: 'Absensi', shortLabel: 'Absensi', icon: CalendarCheck2 },
  { id: 'calendar', label: 'Kalender Akademik', shortLabel: 'Kalender', icon: CalendarDays },
  { id: 'reports', label: 'Rekap', shortLabel: 'Rekap', icon: FileSpreadsheet },
  { id: 'settings', label: 'Pengaturan', shortLabel: 'Atur', icon: Settings },
];

const MOBILE_BOTTOM_IDS_TEACHER: AppView[] = ['dashboard', 'attendance', 'classes', 'students', 'reports'];
const MOBILE_BOTTOM_IDS_PRINCIPAL: AppView[] = ['dashboard', 'monitoring', 'classes', 'students', 'reports'];
const MOBILE_BOTTOM_IDS_ADMIN: AppView[] = ['dashboard', 'monitoring', 'attendance', 'students', 'reports'];
const MOBILE_BOTTOM_IDS_SUPER_ADMIN: AppView[] = ['super_admin', 'dashboard', 'school_data', 'teachers', 'classes'];

const getViewBackgroundClass = (view: AppView): string => {
  switch (view) {
    case 'students':
      return 'bg-gradient-to-br from-sky-50/90 via-white to-cyan-50/80';
    case 'teachers':
      return 'bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/80';
    case 'classes':
      return 'bg-gradient-to-br from-violet-50/80 via-white to-sky-50/75';
    case 'attendance':
    case 'monitoring':
      return 'bg-gradient-to-br from-sky-50/85 via-white to-emerald-50/85';
    case 'reports':
      return 'bg-gradient-to-br from-teal-50/85 via-white to-sky-50/85';
    case 'calendar':
      return 'bg-gradient-to-br from-orange-50/75 via-white to-amber-50/75';
    case 'settings':
    case 'school_data':
    case 'profile':
      return 'bg-gradient-to-br from-slate-100/80 via-white to-sky-50/70';
    case 'super_admin':
      return 'bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/75';
    case 'dashboard':
    default:
      return 'bg-gradient-to-br from-sky-50/85 via-white to-emerald-50/85';
  }
};

const getActiveNavBadgeClass = (view: AppView): { btn: string; icon: string } => {
  switch (view) {
    case 'teachers':
      return {
        btn: 'bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-800 border border-emerald-200/80 font-semibold',
        icon: 'text-emerald-600',
      };
    case 'classes':
      return {
        btn: 'bg-gradient-to-r from-violet-50 to-purple-50 text-violet-800 border border-violet-200/80 font-semibold',
        icon: 'text-violet-600',
      };
    case 'reports':
      return {
        btn: 'bg-gradient-to-r from-teal-50 to-sky-50 text-teal-800 border border-teal-200/80 font-semibold',
        icon: 'text-teal-600',
      };
    case 'calendar':
      return {
        btn: 'bg-gradient-to-r from-orange-50 to-amber-50 text-orange-800 border border-orange-200/80 font-semibold',
        icon: 'text-orange-600',
      };
    case 'settings':
    case 'school_data':
      return {
        btn: 'bg-gradient-to-r from-slate-100 to-sky-50 text-slate-800 border border-slate-200 font-semibold',
        icon: 'text-slate-700',
      };
    case 'super_admin':
      return {
        btn: 'bg-gradient-to-r from-indigo-50 to-sky-50 text-indigo-800 border border-indigo-200/80 font-semibold',
        icon: 'text-indigo-600',
      };
    case 'attendance':
      return {
        btn: 'bg-gradient-to-r from-sky-50 to-emerald-50 text-emerald-800 border border-emerald-200/80 font-semibold',
        icon: 'text-emerald-600',
      };
    default:
      return {
        btn: 'bg-gradient-to-r from-sky-50 to-emerald-50 text-sky-800 border border-sky-200/80 font-semibold',
        icon: 'text-sky-600',
      };
  }
};

export const Layout: React.FC<LayoutProps> = ({
  activeView,
  onSelectView,
  school,
  currentUser,
  accessibleClassNames,
  onSignOut,
  children,
}) => {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const isSuperAdmin = currentUser.role === 'super_admin';
  const isManager =
    currentUser.role === 'super_admin' ||
    currentUser.role === 'school_admin' ||
    currentUser.role === 'principal';
  const roleLabel = getRoleLabelIndonesia(currentUser.role);

  const hasStudentAuthority = !isSuperAdmin;

  const roleFilteredSchoolItems = ALL_SCHOOL_NAV_ITEMS.filter((item) => {
    if (item.managersOnly && !isManager) return false;
    if (
      !hasStudentAuthority &&
      (item.id === 'monitoring' ||
        item.id === 'students' ||
        item.id === 'attendance' ||
        item.id === 'reports')
    ) {
      return false;
    }
    return true;
  });

  const navItems: NavItemConfig[] = isSuperAdmin
    ? [
        {
          id: 'super_admin',
          label: 'Semua Sekolah',
          shortLabel: 'Sekolah',
          icon: Shield,
        },
        ...(school ? roleFilteredSchoolItems : []),
      ]
    : roleFilteredSchoolItems;

  const activeMobileIds = isSuperAdmin
    ? MOBILE_BOTTOM_IDS_SUPER_ADMIN
    : currentUser.role === 'principal'
      ? MOBILE_BOTTOM_IDS_PRINCIPAL
      : currentUser.role === 'school_admin'
        ? MOBILE_BOTTOM_IDS_ADMIN
        : MOBILE_BOTTOM_IDS_TEACHER;

  const mobileBottomItems = school
    ? navItems.filter((item) => activeMobileIds.includes(item.id))
    : navItems;

  const handleNavClick = (view: AppView) => {
    onSelectView(view);
    setMobileDrawerOpen(false);
  };

  const viewBackgroundClass = getViewBackgroundClass(activeView);

  return (
    <div className={`min-h-screen ${viewBackgroundClass} flex flex-col lg:flex-row transition-colors duration-200`}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white/95 backdrop-blur-sm border-r border-sky-100 z-30">
        <div className="p-5 border-b border-sky-100 bg-gradient-to-br from-sky-50/70 via-white to-emerald-50/70 space-y-3">
          <div className="flex items-center gap-2.5">
            <SadipLogo className="w-10 h-10 sm:w-11 sm:h-11" />
            <div className="min-w-0">
              <span className="font-display text-base font-bold tracking-tight text-slate-900 block leading-none whitespace-nowrap">
                SADIP
              </span>
              <span className="text-[10px] font-bold tracking-wide text-emerald-700 block mt-1 truncate">
                Sistem Absensi Digital Praktis
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2.5 text-xs text-slate-600 bg-white/85 border border-sky-100 rounded-xl p-2.5">
            {school?.logoDataUrl && (
              <img
                src={school.logoDataUrl}
                alt={`Logo ${school.name}`}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-contain border border-slate-200 bg-white p-0.5 shrink-0"
              />
            )}
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-slate-900 truncate">
                {school ? school.name : 'Konsol Multi-Sekolah'}
              </p>
              <p className="truncate">
                {school ? `TA ${school.academicYear} · ` : ''}
                {roleLabel}
              </p>
              {school?.principalName && (
                <p className="text-[11px] text-slate-500 truncate">
                  Kepsek: {school.principalName}
                </p>
              )}
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            const activeStyles = getActiveNavBadgeClass(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? activeStyles.btn
                    : 'text-slate-600 border border-transparent hover:bg-sky-50/70 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4.5 h-4.5 shrink-0 ${
                    isActive ? activeStyles.icon : 'text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-sky-100 bg-gradient-to-t from-sky-50/50 to-white space-y-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {currentUser.displayName}
            </p>
            <p className="text-xs text-slate-500 truncate">{currentUser.email}</p>
            {school ? (
              <p className="text-[11px] text-slate-500 mt-1 truncate">
                Kelas: {accessibleClassNames.length > 0 ? accessibleClassNames.join(', ') : '-'}
              </p>
            ) : (
              <p className="text-[11px] text-sky-700 mt-1 inline-flex items-center gap-1">
                <Building2 className="w-3 h-3" /> Pilih sekolah untuk kelola
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleNavClick('profile')}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                activeView === 'profile'
                  ? 'border-sky-300 bg-sky-50 text-sky-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-sky-50'
              }`}
            >
              <UserCircle2 className="w-3.5 h-3.5" />
              Profil
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-rose-200 bg-rose-50/60 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-sky-100 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <SadipLogo className="w-9 h-9" />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-slate-900 truncate whitespace-nowrap leading-tight">
              SADIP · <span className="text-emerald-700 font-semibold">Sistem Absensi Digital Praktis</span>
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {school ? school.name : 'Konsol Multi-Sekolah'} · {roleLabel}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick('profile')}
            aria-label="Profil saya"
            className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
              activeView === 'profile'
                ? 'border-sky-300 bg-sky-50 text-sky-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-sky-50'
            }`}
          >
            <UserCircle2 className="w-3.5 h-3.5" />
            <span>Profil</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Buka semua menu"
            className="min-h-[40px] min-w-[40px] px-2.5 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
            <span>Menu</span>
          </button>
        </div>
      </header>

      {/* Mobile Full Navigation Drawer */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-900/40 flex justify-end"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-72 max-w-[85vw] bg-white h-full border-l border-sky-100 flex flex-col justify-between">
            <div className="p-4 border-b border-sky-100 bg-gradient-to-r from-sky-50 to-emerald-50 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-slate-900 truncate">
                  {school ? school.name : 'Menu Navigasi'}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{roleLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Tutup menu"
                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Menu lengkap mobile">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                const activeStyles = getActiveNavBadgeClass(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                      isActive
                        ? activeStyles.btn
                        : 'text-slate-700 border border-transparent hover:bg-sky-50/70'
                    }`}
                  >
                    <Icon
                      className={`w-4.5 h-4.5 shrink-0 ${
                        isActive ? activeStyles.icon : 'text-slate-500'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-sky-100 bg-slate-50/70 space-y-2.5">
              <div className="text-xs">
                <p className="font-semibold text-slate-900 truncate">{currentUser.displayName}</p>
                <p className="text-slate-500 truncate">{currentUser.email}</p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar Akun</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-8 flex flex-col min-h-screen">
        <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
          {children}
        </div>
        <footer className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 border-t border-sky-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <SadipLogo className="w-4 h-4 shrink-0" />
            <span className="font-display font-bold text-slate-700">SADIP</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-emerald-700">Sistem Absensi Digital Praktis</span>
          </div>
          <OfficialFooterNotice className="sm:ml-auto" />
        </footer>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi bawah"
        className={`lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-sky-100 grid ${
          mobileBottomItems.length <= 1
            ? 'grid-cols-1'
            : mobileBottomItems.length === 2
              ? 'grid-cols-2'
              : mobileBottomItems.length === 3
                ? 'grid-cols-3'
                : mobileBottomItems.length === 4
                  ? 'grid-cols-4'
                  : 'grid-cols-5'
        }`}
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          const activeStyles = getActiveNavBadgeClass(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[10px] font-medium transition-colors cursor-pointer ${
                isActive ? 'text-sky-700 font-semibold bg-sky-50/70' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? activeStyles.icon : 'text-slate-500'}`} />
              <span className="truncate max-w-full whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
