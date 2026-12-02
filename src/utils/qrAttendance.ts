import type { School, Student } from '../types';

export const QR_PREFIX = 'ABSEK:v1:';

export function buildStudentQrPayload(student: Student): string {
  return `${QR_PREFIX}${student.schoolId}:${student.id}:${student.studentNumber}`;
}

export type ParsedQrPayload =
  | {
      kind: 'structured';
      schoolId: string;
      studentId: string;
      studentNumber?: string;
    }
  | {
      kind: 'plain';
      code: string;
    }
  | {
      kind: 'invalid';
    };

export function parseStudentQrPayload(rawText: string): ParsedQrPayload {
  const trimmed = rawText.trim();
  if (!trimmed) return { kind: 'invalid' };

  if (trimmed.startsWith(QR_PREFIX)) {
    const rest = trimmed.slice(QR_PREFIX.length);
    const parts = rest.split(':');
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return {
        kind: 'structured',
        schoolId: parts[0].trim(),
        studentId: parts[1].trim(),
        studentNumber: parts.slice(2).join(':').trim() || undefined,
      };
    }
    return { kind: 'invalid' };
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const schoolId = typeof obj.sid === 'string' ? obj.sid : typeof obj.schoolId === 'string' ? obj.schoolId : '';
      const studentId = typeof obj.stid === 'string' ? obj.stid : typeof obj.studentId === 'string' ? obj.studentId : '';
      const studentNumber = typeof obj.nis === 'string' ? obj.nis : typeof obj.studentNumber === 'string' ? obj.studentNumber : undefined;
      if (schoolId && studentId) {
        return { kind: 'structured', schoolId, studentId, studentNumber };
      }
    } catch {
      return { kind: 'invalid' };
    }
  }

  if (trimmed.length <= 128) {
    return { kind: 'plain', code: trimmed };
  }

  return { kind: 'invalid' };
}

export async function generateStudentQrDataUrl(student: Student, width = 260): Promise<string> {
  const { default: QRCode } = await import('qrcode');
  const payload = buildStudentQrPayload(student);
  return QRCode.toDataURL(payload, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

export async function exportStudentQrCardsToPDF(
  school: School,
  students: Student[],
  titleLabel: string
): Promise<void> {
  if (students.length === 0) return;

  const { default: jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const marginX = 12;
  const marginY = 14;
  const cols = 2;
  const rows = 4;
  const gapX = 8;
  const gapY = 6;
  const cardWidth = (pageWidth - marginX * 2 - gapX * (cols - 1)) / cols;
  const cardHeight = (pageHeight - marginY * 2 - gapY * (rows - 1)) / rows;
  const perPage = cols * rows;

  const qrImages = await Promise.all(
    students.map((stu) => generateStudentQrDataUrl(stu, 320))
  );

  students.forEach((stu, idx) => {
    if (idx > 0 && idx % perPage === 0) {
      doc.addPage();
    }

    const posInPage = idx % perPage;
    const col = posInPage % cols;
    const row = Math.floor(posInPage / cols);
    const x = marginX + col * (cardWidth + gapX);
    const y = marginY + row * (cardHeight + gapY);

    // Card frame
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, cardWidth, cardHeight, 3, 3, 'FD');

    // Header band
    doc.setFillColor(240, 249, 255);
    doc.roundedRect(x + 0.3, y + 0.3, cardWidth - 0.6, 12.5, 2.5, 2.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(school.name.slice(0, 34), x + 4, y + 5.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(`Kartu Absensi QR · TA ${school.academicYear}`, x + 4, y + 10.3);

    // QR Code
    const qrSize = 36;
    const qrX = x + 4;
    const qrY = y + 16;
    doc.addImage(qrImages[idx], 'PNG', qrX, qrY, qrSize, qrSize);

    // Student details beside QR
    const infoX = qrX + qrSize + 4;
    const maxTextWidth = x + cardWidth - infoX - 3;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    const nameLines = doc.splitTextToSize(stu.name, maxTextWidth) as string[];
    doc.text(nameLines.slice(0, 2), infoX, y + 23);

    const afterNameY = y + 23 + Math.min(2, nameLines.length) * 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`NIS: ${stu.studentNumber}`, infoX, afterNameY + 2);
    doc.text(`Kelas: ${stu.className}`, infoX, afterNameY + 7);
    if (stu.parentName) {
      const parentLines = doc.splitTextToSize(`Wali: ${stu.parentName}`, maxTextWidth) as string[];
      doc.text(parentLines.slice(0, 1), infoX, afterNameY + 12);
    }

    // Bottom helper line
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text('Arahkan QR ke kamera saat absensi masuk', x + 4, y + cardHeight - 3.5);
  });

  const safeTitle = titleLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Kartu_QR_${safeTitle}.pdf`);
}

export function playScanFeedbackSound(kind: 'success' | 'duplicate' | 'error'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(1046.5, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === 'duplicate') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.setValueAtTime(180, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    }

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Ignore audio restrictions if browser blocks autoplay audio
  }
}
