import {
  ALL_STATUSES,
  HOLIDAY_TYPES,
  SCHOOL_LEVELS,
  type AttendanceStatus,
  type HolidayType,
  type SchoolLevel,
} from '../types';

// Constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  ID_MAX: 128,
  ATTENDANCE_ID_MAX: 150,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 100,
  SCHOOL_NAME_MIN: 2,
  SCHOOL_NAME_MAX: 120,
  PRINCIPAL_NAME_MAX: 100,
  LOGO_DATA_URL_MAX: 80000,
  NPSN_MAX: 30,
  ADDRESS_MAX: 250,
  WHATSAPP_MAX: 30,
  REJECTION_REASON_MAX: 300,
  EMAIL_MIN: 3,
  EMAIL_MAX: 200,
  CLASS_NAME_MIN: 1,
  CLASS_NAME_MAX: 80,
  TEACHER_NAME_MIN: 1,
  TEACHER_NAME_MAX: 100,
  NIP_MAX: 30,
  PHONE_MAX: 30,
  STUDENT_NAME_MIN: 2,
  STUDENT_NAME_MAX: 100,
  STUDENT_NUMBER_MIN: 1,
  STUDENT_NUMBER_MAX: 30,
  PARENT_NAME_MAX: 100,
  NOTES_MAX: 300,
  HOLIDAY_NAME_MIN: 2,
  HOLIDAY_NAME_MAX: 100,
  ACADEMIC_YEAR_MIN: 4,
  ACADEMIC_YEAR_MAX: 50,
  DATE_LEN: 10,
  MAX_MANAGER_EMAILS: 50,
  MAX_TEACHER_EMAILS: 100,
  MAX_MEMBER_EMAILS: 500,
} as const;

export const PATTERNS = {
  ID: /^[a-zA-Z0-9_-]+$/,
  DATE: /^\d{4}-\d{2}-\d{2}$/,
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
} as const;

export function sanitizeText(value: string, maxLength: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function sanitizeEmail(value: string): string {
  return value.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'id';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${cleanPrefix}_${rand}`.slice(0, LIMITS.ID_MAX);
}

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const len = 14;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    let code = '';
    for (let i = 0; i < len; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    return `KODE_${code}`;
  }
  return `KODE_${Math.random().toString(36).slice(2, 10).toUpperCase()}${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export function validateAcademicYearValue(value: string): string | null {
  const clean = sanitizeText(value, LIMITS.ACADEMIC_YEAR_MAX);
  if (clean.length < LIMITS.ACADEMIC_YEAR_MIN) {
    return `Tahun ajaran minimal ${LIMITS.ACADEMIC_YEAR_MIN} karakter (contoh: 2026/2027).`;
  }
  return null;
}

export function validateAcademicYearInput(input: {
  name: string;
  startDate: string;
  endDate: string;
}): string | null {
  const nameErr = validateAcademicYearValue(input.name);
  if (nameErr) return nameErr;
  if (input.startDate && !PATTERNS.DATE.test(input.startDate)) {
    return 'Format tanggal mulai tahun ajaran harus YYYY-MM-DD.';
  }
  if (input.endDate && !PATTERNS.DATE.test(input.endDate)) {
    return 'Format tanggal selesai tahun ajaran harus YYYY-MM-DD.';
  }
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    return 'Tanggal selesai tahun ajaran tidak boleh lebih awal dari tanggal mulai.';
  }
  return null;
}

export function validateSchoolInput(input: {
  name: string;
  principalName?: string;
  npsn: string;
  address: string;
  academicYear: string;
  logoDataUrl?: string;
  whatsapp?: string;
}): string | null {
  const name = sanitizeText(input.name, LIMITS.SCHOOL_NAME_MAX);
  if (name.length < LIMITS.SCHOOL_NAME_MIN) {
    return 'Nama sekolah minimal 2 karakter.';
  }
  if ((input.principalName || '').trim().length > LIMITS.PRINCIPAL_NAME_MAX) {
    return `Nama kepala sekolah maksimal ${LIMITS.PRINCIPAL_NAME_MAX} karakter.`;
  }
  if (input.npsn.trim().length > LIMITS.NPSN_MAX) {
    return `NPSN maksimal ${LIMITS.NPSN_MAX} karakter.`;
  }
  if (input.address.trim().length > LIMITS.ADDRESS_MAX) {
    return `Alamat sekolah maksimal ${LIMITS.ADDRESS_MAX} karakter.`;
  }
  if ((input.whatsapp || '').trim().length > LIMITS.WHATSAPP_MAX) {
    return `Nomor WhatsApp maksimal ${LIMITS.WHATSAPP_MAX} karakter.`;
  }
  const ayErr = validateAcademicYearValue(input.academicYear);
  if (ayErr) return ayErr;
  if ((input.logoDataUrl || '').length > LIMITS.LOGO_DATA_URL_MAX) {
    return 'Ukuran logo sekolah terlalu besar setelah kompresi. Gunakan gambar lebih kecil.';
  }
  return null;
}

export function validateSchoolRegistrationInput(input: {
  schoolName: string;
  level: string;
  address: string;
  principalName: string;
  adminName: string;
  adminEmail: string;
  whatsapp: string;
}): string | null {
  const schoolName = sanitizeText(input.schoolName, LIMITS.SCHOOL_NAME_MAX);
  if (schoolName.length < LIMITS.SCHOOL_NAME_MIN) {
    return 'Nama lengkap sekolah wajib diisi (minimal 2 karakter).';
  }
  if (!SCHOOL_LEVELS.includes(input.level as SchoolLevel)) {
    return 'Pilih jenjang sekolah yang valid (TK, PAUD, KB, atau RA).';
  }
  const address = sanitizeText(input.address, LIMITS.ADDRESS_MAX);
  if (address.length < 4) {
    return 'Alamat lengkap sekolah wajib diisi (minimal 4 karakter).';
  }
  const principalName = sanitizeText(input.principalName, LIMITS.PRINCIPAL_NAME_MAX);
  if (principalName.length < 2) {
    return 'Nama kepala sekolah wajib diisi (minimal 2 karakter).';
  }
  const adminName = sanitizeText(input.adminName, LIMITS.DISPLAY_NAME_MAX);
  if (adminName.length < 2) {
    return 'Nama penanggung jawab / admin wajib diisi (minimal 2 karakter).';
  }
  const adminEmail = sanitizeEmail(input.adminEmail);
  if (!PATTERNS.EMAIL.test(adminEmail)) {
    return 'Format email admin tidak valid.';
  }
  const whatsapp = sanitizeText(input.whatsapp, LIMITS.WHATSAPP_MAX);
  const waDigits = whatsapp.replace(/\D/g, '');
  if (waDigits.length < 8) {
    return 'Nomor WhatsApp aktif wajib diisi (minimal 8 digit angka).';
  }
  return null;
}

export function validateClassroomInput(input: {
  name: string;
  academicYear: string;
  teacherName: string;
}): string | null {
  const name = sanitizeText(input.name, LIMITS.CLASS_NAME_MAX);
  if (name.length < LIMITS.CLASS_NAME_MIN) {
    return 'Nama kelas wajib diisi.';
  }
  const ayErr = validateAcademicYearValue(input.academicYear);
  if (ayErr) return ayErr;
  if (input.teacherName.trim().length > LIMITS.TEACHER_NAME_MAX) {
    return `Nama guru kelas maksimal ${LIMITS.TEACHER_NAME_MAX} karakter.`;
  }
  return null;
}

export function validateTeacherRecordInput(input: {
  name: string;
  nip: string;
  phone: string;
  email: string;
}): string | null {
  const name = sanitizeText(input.name, LIMITS.TEACHER_NAME_MAX);
  if (name.length < LIMITS.TEACHER_NAME_MIN) {
    return 'Nama lengkap wajib diisi.';
  }
  if (input.nip.trim().length > LIMITS.NIP_MAX) {
    return `NIP maksimal ${LIMITS.NIP_MAX} karakter.`;
  }
  if (input.phone.trim().length > LIMITS.PHONE_MAX) {
    return `Nomor telepon maksimal ${LIMITS.PHONE_MAX} karakter.`;
  }
  const email = sanitizeEmail(input.email);
  if (email && !PATTERNS.EMAIL.test(email)) {
    return 'Format email akun Google tidak valid.';
  }
  return null;
}

export function validateStudentInput(input: {
  name: string;
  studentNumber: string;
  className: string;
  academicYear: string;
  parentName: string;
}): string | null {
  const name = sanitizeText(input.name, LIMITS.STUDENT_NAME_MAX);
  const studentNumber = sanitizeText(input.studentNumber, LIMITS.STUDENT_NUMBER_MAX);
  const className = sanitizeText(input.className, LIMITS.CLASS_NAME_MAX);

  if (name.length < LIMITS.STUDENT_NAME_MIN) {
    return 'Nama siswa minimal 2 karakter.';
  }
  if (studentNumber.length < LIMITS.STUDENT_NUMBER_MIN) {
    return 'Nomor induk siswa (NIS) wajib diisi.';
  }
  if (className.length < LIMITS.CLASS_NAME_MIN) {
    return 'Kelas siswa wajib dipilih.';
  }
  const ayErr = validateAcademicYearValue(input.academicYear);
  if (ayErr) return ayErr;
  if (input.parentName.trim().length > LIMITS.PARENT_NAME_MAX) {
    return `Nama orang tua maksimal ${LIMITS.PARENT_NAME_MAX} karakter.`;
  }
  return null;
}

export function validateAttendanceInput(input: {
  date: string;
  status: string;
  notes: string;
}): string | null {
  if (!PATTERNS.DATE.test(input.date)) {
    return 'Format tanggal tidak valid (YYYY-MM-DD).';
  }
  if (!ALL_STATUSES.includes(input.status as AttendanceStatus)) {
    return 'Status absensi tidak valid.';
  }
  if (input.notes.trim().length > LIMITS.NOTES_MAX) {
    return `Catatan maksimal ${LIMITS.NOTES_MAX} karakter.`;
  }
  return null;
}

const VALID_HOLIDAY_TYPES: ReadonlyArray<string> = [
  ...HOLIDAY_TYPES,
  'Libur Sekolah',
];

export function validateHolidayInput(input: {
  date: string;
  name: string;
  type: string;
}): string | null {
  if (!PATTERNS.DATE.test(input.date)) {
    return 'Format tanggal libur harus YYYY-MM-DD.';
  }
  const name = sanitizeText(input.name, LIMITS.HOLIDAY_NAME_MAX);
  if (name.length < LIMITS.HOLIDAY_NAME_MIN) {
    return 'Nama hari libur minimal 2 karakter.';
  }
  if (!VALID_HOLIDAY_TYPES.includes(input.type as HolidayType)) {
    return 'Jenis hari libur tidak valid.';
  }
  return null;
}

/**
 * Resizes and compresses a school logo image file into a compact base64 Data URL
 * suitable for permanent Firestore storage and jsPDF embedding.
 */
export async function compressSchoolLogo(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) {
    throw new Error('Format logo harus PNG, JPG, atau WebP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran file logo maksimal 5 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file logo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar logo tidak valid.'));
      img.onload = () => {
        const maxDim = 220;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let dataUrl = canvas.toDataURL('image/png');
        if (dataUrl.length > 72000) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        if (dataUrl.length > LIMITS.LOGO_DATA_URL_MAX) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (dataUrl.length > LIMITS.LOGO_DATA_URL_MAX) {
          reject(new Error('Logo tetap terlalu besar setelah kompresi. Gunakan gambar lebih sederhana.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
