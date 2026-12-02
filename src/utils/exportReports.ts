import type {
  AttendanceRecord,
  Holiday,
  School,
  StudentMonthlySummary,
  TeacherRecord,
} from '../types';
import {
  deduplicateAttendanceRecords,
  formatTanggalIndonesia,
  formatTanggalPendek,
  getEffectiveSchoolDays,
  getMonthNameIndonesia,
  getTodayLocalDateStr,
  type MonthlyReportResult,
  type YearlyReportResult,
} from './attendanceLogic';

interface ExportParams {
  school: School;
  report: MonthlyReportResult;
  attendanceRecords: AttendanceRecord[];
  year: number;
  month: number;
  selectedClass: string | 'ALL';
  classTeacherName?: string;
  exportedBy: string;
  teachers?: TeacherRecord[];
  reportScopeTitle?: string;
  filePrefix?: string;
}

export async function exportMonthlyReportToPDF({
  school,
  report,
  year,
  month,
  selectedClass,
  classTeacherName,
  exportedBy,
  teachers,
  reportScopeTitle,
  filePrefix,
}: ExportParams): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const monthName = getMonthNameIndonesia(month);
  const classLabel = selectedClass === 'ALL' ? 'Semua Kelas' : selectedClass;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  let headerTextX = 14;
  if (school.logoDataUrl) {
    try {
      const format = school.logoDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(school.logoDataUrl, format, 14, 11, 14, 14);
      headerTextX = 32;
    } catch {
      headerTextX = 14;
    }
  }

  // School Identity Header
  doc.setFontSize(14.5);
  doc.setFont('helvetica', 'bold');
  doc.text(school.name.toUpperCase(), headerTextX, 16);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const subline = [
    school.npsn ? `NPSN: ${school.npsn}` : null,
    school.address ? school.address : null,
  ]
    .filter(Boolean)
    .join(' · ');
  if (subline) {
    doc.text(subline, headerTextX, 21);
  }
  if (school.principalName) {
    doc.text(`Kepala Sekolah: ${school.principalName}`, headerTextX, 25.5);
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(14, 28.5, 196, 28.5);

  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  const titleText =
    reportScopeTitle || `LAPORAN ABSENSI BULANAN — ${monthName.toUpperCase()} ${year}`;
  doc.text(titleText, 14, 35.5);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const classLineParts = [
    `Kelas: ${classLabel}`,
    selectedClass !== 'ALL' && classTeacherName ? `Guru Kelas: ${classTeacherName}` : null,
    `Tahun Ajaran: ${school.academicYear}`,
    `Hari Efektif: ${report.effectiveInfo.effectiveCount} hari`,
  ].filter(Boolean);
  doc.text(classLineParts.join('   |   '), 14, 41);
  doc.text(
    `Hari Kalender: ${report.effectiveInfo.totalCalendarDays}   |   Akhir Pekan: ${report.effectiveInfo.weekendCount}   |   Hari Libur: ${report.effectiveInfo.holidayCount}`,
    14,
    46
  );

  // Class Summary Table (includes Guru Kelas column)
  autoTable(doc, {
    startY: 50,
    head: [['Kelas', 'Guru Kelas', 'Siswa', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Efektif', 'Kehadiran']],
    body: report.classSummaries.map((c) => [
      c.className,
      c.teacherName || '-',
      String(c.totalStudents),
      String(c.hadir),
      String(c.sakit),
      String(c.izin),
      String(c.alpa),
      String(c.effectiveDays),
      `${c.attendancePercentage.toFixed(1)}%`,
    ]),
    foot: [
      [
        'Total / Rata-rata',
        '',
        String(report.totals.totalStudents),
        String(report.totals.hadir),
        String(report.totals.sakit),
        String(report.totals.izin),
        String(report.totals.alpa),
        String(report.totals.effectiveDays),
        `${report.totals.averagePercentage.toFixed(1)}%`,
      ],
    ],
    styles: { fontSize: 8.2, cellPadding: 2.3 },
    headStyles: { fillColor: [2, 132, 199], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    theme: 'grid',
  });

  const afterClassY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 85;

  let currentY = afterClassY;
  if (selectedClass === 'ALL' && teachers && teachers.length > 0) {
    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'bold');
    doc.text(`Daftar Guru & Wali Kelas (${teachers.length})`, 14, currentY + 8);

    autoTable(doc, {
      startY: currentY + 11,
      head: [['No', 'Nama Guru', 'Peran', 'Kelas Diampu', 'Status']],
      body: teachers.map((t, idx) => [
        String(idx + 1),
        t.name,
        t.role === 'principal' ? 'Kepala Sekolah' : 'Guru',
        t.assignedClassNames.length > 0 ? t.assignedClassNames.join(', ') : '-',
        t.active ? 'Aktif' : 'Nonaktif',
      ]),
      styles: { fontSize: 8.1, cellPadding: 2.1 },
      headStyles: { fillColor: [51, 65, 85], textColor: 255, fontStyle: 'bold' },
      columnStyles: { 0: { halign: 'center', cellWidth: 9 } },
      theme: 'grid',
    });

    currentY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
      currentY + 35;
  }

  // Individual Student Table
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Rekap Kehadiran Per Siswa', 14, currentY + 8);

  autoTable(doc, {
    startY: currentY + 11,
    head: [['No', 'NIS', 'Nama Siswa', 'Kelas', 'H', 'S', 'I', 'A', 'Efektif', 'Kehadiran']],
    body: report.studentSummaries.map((s, idx) => [
      String(idx + 1),
      s.studentNumber,
      s.studentName,
      s.className,
      String(s.hadir),
      String(s.sakit),
      String(s.izin),
      String(s.alpa),
      String(s.effectiveDays),
      `${s.attendancePercentage.toFixed(1)}%`,
    ]),
    styles: { fontSize: 8.1, cellPadding: 2.1 },
    headStyles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
      9: { halign: 'right' },
    },
    theme: 'grid',
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;
  const pageHeight = doc.internal.pageSize.getHeight();
  let footerY = finalY + 9;
  if (footerY + 48 > pageHeight) {
    doc.addPage();
    footerY = 20;
  }

  if (report.effectiveInfo.holidaysInMonth.length > 0) {
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text('Daftar Hari Libur Dikecualikan:', 14, footerY);
    doc.setFont('helvetica', 'normal');
    report.effectiveInfo.holidaysInMonth.slice(0, 5).forEach((h, i) => {
      doc.text(`- ${formatTanggalPendek(h.date)}: ${h.name} (${h.type})`, 14, footerY + 4.5 + i * 4);
    });
    footerY += 8 + Math.min(5, report.effectiveInfo.holidaysInMonth.length) * 4;
  }

  // Official Approval / Signature Block
  const datePrinted = new Date().toLocaleDateString('id-ID', { dateStyle: 'long' });
  const signY = footerY + 6;

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Mengetahui,', 14, signY);
  doc.text(`Kepala ${school.name}`, 14, signY + 5);

  const rightTeacherLabel =
    selectedClass !== 'ALL' ? `Guru Kelas ${selectedClass}` : 'Petugas / Guru Pengelola';
  const rightTeacherName =
    selectedClass !== 'ALL' && classTeacherName && classTeacherName !== '-'
      ? classTeacherName
      : exportedBy;

  doc.text(`${datePrinted}`, 132, signY);
  doc.text(rightTeacherLabel, 132, signY + 5);

  doc.setFont('helvetica', 'bold');
  doc.text(school.principalName || '__________________________', 14, signY + 24);
  doc.text(rightTeacherName || '__________________________', 132, signY + 24);

  const safeClass = (filePrefix || classLabel).replace(/\s+/g, '_');
  doc.save(`Laporan_Absensi_${safeClass}_${monthName}_${year}.pdf`);
}

export async function exportMonthlyReportToExcel({
  school,
  report,
  attendanceRecords,
  year,
  month,
  selectedClass,
  classTeacherName,
  teachers,
  filePrefix,
}: ExportParams): Promise<void> {
  const XLSX = await import('xlsx');
  const monthName = getMonthNameIndonesia(month);
  const classLabel = selectedClass === 'ALL' ? 'Semua Kelas' : selectedClass;
  const workbook = XLSX.utils.book_new();

  // Sheet 1: Ringkasan Kelas
  const classSheetRows = [
    ['LAPORAN ABSENSI BULANAN - SADIP (Sistem Absensi Digital Praktis)'],
    ['Nama Sekolah', school.name],
    ['Kepala Sekolah', school.principalName || '-'],
    ['NPSN', school.npsn || '-'],
    ['Alamat', school.address || '-'],
    ['Tahun Ajaran', school.academicYear],
    ['Periode', `${monthName} ${year}`],
    ['Kelas', classLabel],
    ...(selectedClass !== 'ALL' ? [['Guru Kelas', classTeacherName || '-']] : []),
    ['Hari Efektif Sekolah', report.effectiveInfo.effectiveCount],
    ['Hari Libur Terdaftar', report.effectiveInfo.holidayCount],
    [],
    [
      'Kelas',
      'Guru Kelas',
      'Total Siswa',
      'Hadir',
      'Sakit',
      'Izin',
      'Alpa',
      'Hari Efektif',
      'Persentase Kehadiran (%)',
    ],
    ...report.classSummaries.map((c) => [
      c.className,
      c.teacherName || '-',
      c.totalStudents,
      c.hadir,
      c.sakit,
      c.izin,
      c.alpa,
      c.effectiveDays,
      Number(c.attendancePercentage.toFixed(1)),
    ]),
    [
      'Total / Rata-rata',
      '',
      report.totals.totalStudents,
      report.totals.hadir,
      report.totals.sakit,
      report.totals.izin,
      report.totals.alpa,
      report.totals.effectiveDays,
      Number(report.totals.averagePercentage.toFixed(1)),
    ],
    [],
    ['Pengesahan', `Kepala Sekolah: ${school.principalName || '-'}`],
    ...(selectedClass !== 'ALL'
      ? [['Guru Kelas', `${selectedClass}: ${classTeacherName || '-'}`]]
      : []),
  ];

  const wsClass = XLSX.utils.aoa_to_sheet(classSheetRows);
  XLSX.utils.book_append_sheet(workbook, wsClass, 'Ringkasan Kelas');

  // Sheet 2: Rekap Per Siswa
  const studentSheetRows = [
    [
      'No',
      'NIS',
      'Nama Siswa',
      'Kelas',
      'Tahun Ajaran',
      'Tanggal Terdaftar',
      'Hadir',
      'Sakit',
      'Izin',
      'Alpa',
      'Belum Diisi',
      'Hari Efektif',
      'Persentase (%)',
    ],
    ...report.studentSummaries.map((s, idx) => [
      idx + 1,
      s.studentNumber,
      s.studentName,
      s.className,
      s.academicYear,
      s.registeredDate || '-',
      s.hadir,
      s.sakit,
      s.izin,
      s.alpa,
      s.unrecorded,
      s.effectiveDays,
      Number(s.attendancePercentage.toFixed(1)),
    ]),
  ];
  const wsStudents = XLSX.utils.aoa_to_sheet(studentSheetRows);
  XLSX.utils.book_append_sheet(workbook, wsStudents, 'Rekap Per Siswa');

  // Optional Sheet: Daftar Guru (for school-wide reports)
  if (selectedClass === 'ALL' && teachers && teachers.length > 0) {
    const teacherRows = [
      ['No', 'Nama Guru', 'NIP', 'Email', 'Peran', 'Kelas Diampu', 'Status'],
      ...teachers.map((t, idx) => [
        idx + 1,
        t.name,
        t.nip || '-',
        t.email || '-',
        t.role === 'principal' ? 'Kepala Sekolah' : 'Guru',
        t.assignedClassNames.length > 0 ? t.assignedClassNames.join(', ') : '-',
        t.active ? 'Aktif' : 'Nonaktif',
      ]),
    ];
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(teacherRows), 'Daftar Guru');
  }

  // Sheet 3: Rincian Harian (deduplicated)
  const effectiveSet = new Set(report.effectiveInfo.effectiveDates);
  const studentSet = new Set(report.studentSummaries.map((s) => s.studentId));
  const filteredDaily = deduplicateAttendanceRecords(attendanceRecords)
    .filter((r) => effectiveSet.has(r.date) && studentSet.has(r.studentId))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.className.localeCompare(b.className, 'id') ||
        a.studentName.localeCompare(b.studentName, 'id')
    );

  const dailyRows = [
    ['Tanggal', 'NIS', 'Nama Siswa', 'Kelas', 'Status', 'Catatan', 'Dicatat Oleh'],
    ...filteredDaily.map((r) => [
      r.date,
      r.studentNumber,
      r.studentName,
      r.className,
      r.status,
      r.notes || '-',
      r.recordedByName,
    ]),
  ];
  const wsDaily = XLSX.utils.aoa_to_sheet(dailyRows);
  XLSX.utils.book_append_sheet(workbook, wsDaily, 'Rincian Harian');

  const safeClass = (filePrefix || classLabel).replace(/\s+/g, '_');
  XLSX.writeFile(workbook, `Laporan_Absensi_${safeClass}_${monthName}_${year}.xlsx`);
}

interface YearlyExportParams {
  school: School;
  report: YearlyReportResult;
  selectedClass: string | 'ALL';
  classTeacherName?: string;
  exportedBy: string;
  teachers?: TeacherRecord[];
  reportScopeTitle?: string;
  filePrefix?: string;
}

export async function exportYearlyReportToPDF({
  school,
  report,
  selectedClass,
  classTeacherName,
  exportedBy,
  teachers,
  reportScopeTitle,
  filePrefix,
}: YearlyExportParams): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const classLabel = selectedClass === 'ALL' ? 'Semua Kelas' : selectedClass;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  let headerTextX = 14;
  if (school.logoDataUrl) {
    try {
      const format = school.logoDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(school.logoDataUrl, format, 14, 11, 14, 14);
      headerTextX = 32;
    } catch {
      headerTextX = 14;
    }
  }

  doc.setFontSize(14.5);
  doc.setFont('helvetica', 'bold');
  doc.text(school.name.toUpperCase(), headerTextX, 16);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const subline = [school.npsn ? `NPSN: ${school.npsn}` : null, school.address || null]
    .filter(Boolean)
    .join(' · ');
  if (subline) doc.text(subline, headerTextX, 21);
  if (school.principalName) {
    doc.text(`Kepala Sekolah: ${school.principalName}`, headerTextX, 25.5);
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(14, 28.5, 196, 28.5);

  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(reportScopeTitle || `LAPORAN ABSENSI TAHUNAN — TAHUN ${report.year}`, 14, 35.5);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    [
      `Kelas: ${classLabel}`,
      selectedClass !== 'ALL' && classTeacherName ? `Guru Kelas: ${classTeacherName}` : null,
      `Tahun Ajaran: ${school.academicYear}`,
      `Total Hari Efektif: ${report.totalEffectiveDays} hari`,
    ]
      .filter(Boolean)
      .join('   |   '),
    14,
    41
  );

  autoTable(doc, {
    startY: 46,
    head: [['Kelas', 'Guru Kelas', 'Siswa', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Efektif', 'Kehadiran']],
    body: report.classSummaries.map((c) => [
      c.className,
      c.teacherName || '-',
      String(c.totalStudents),
      String(c.hadir),
      String(c.sakit),
      String(c.izin),
      String(c.alpa),
      String(c.effectiveDays),
      `${c.attendancePercentage.toFixed(1)}%`,
    ]),
    foot: [
      [
        'Total / Rata-rata',
        '',
        String(report.totals.totalStudents),
        String(report.totals.hadir),
        String(report.totals.sakit),
        String(report.totals.izin),
        String(report.totals.alpa),
        String(report.totals.effectiveDays),
        `${report.totals.averagePercentage.toFixed(1)}%`,
      ],
    ],
    styles: { fontSize: 8.2, cellPadding: 2.3 },
    headStyles: { fillColor: [2, 132, 199], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    theme: 'grid',
  });

  const afterClassY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 85;

  let currentY = afterClassY;
  if (selectedClass === 'ALL' && teachers && teachers.length > 0) {
    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'bold');
    doc.text(`Daftar Guru & Wali Kelas (${teachers.length})`, 14, currentY + 8);

    autoTable(doc, {
      startY: currentY + 11,
      head: [['No', 'Nama Guru', 'Peran', 'Kelas Diampu', 'Status']],
      body: teachers.map((t, idx) => [
        String(idx + 1),
        t.name,
        t.role === 'principal' ? 'Kepala Sekolah' : 'Guru',
        t.assignedClassNames.length > 0 ? t.assignedClassNames.join(', ') : '-',
        t.active ? 'Aktif' : 'Nonaktif',
      ]),
      styles: { fontSize: 8.1, cellPadding: 2.1 },
      headStyles: { fillColor: [51, 65, 85], textColor: 255, fontStyle: 'bold' },
      columnStyles: { 0: { halign: 'center', cellWidth: 9 } },
      theme: 'grid',
    });

    currentY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
      currentY + 35;
  }

  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Rekap Tahunan Per Siswa (${report.year})`, 14, currentY + 8);

  autoTable(doc, {
    startY: currentY + 11,
    head: [['No', 'NIS', 'Nama Siswa', 'Kelas', 'H', 'S', 'I', 'A', 'Efektif', 'Kehadiran']],
    body: report.studentSummaries.map((s, idx) => [
      String(idx + 1),
      s.studentNumber,
      s.studentName,
      s.className,
      String(s.hadir),
      String(s.sakit),
      String(s.izin),
      String(s.alpa),
      String(s.effectiveDays),
      `${s.attendancePercentage.toFixed(1)}%`,
    ]),
    styles: { fontSize: 8.1, cellPadding: 2.1 },
    headStyles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: 'bold' },
    theme: 'grid',
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;
  const pageHeight = doc.internal.pageSize.getHeight();
  let signY = finalY + 12;
  if (signY + 34 > pageHeight) {
    doc.addPage();
    signY = 24;
  }

  const datePrinted = new Date().toLocaleDateString('id-ID', { dateStyle: 'long' });
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Mengetahui,', 14, signY);
  doc.text(`Kepala ${school.name}`, 14, signY + 5);
  doc.text(datePrinted, 132, signY);
  doc.text(
    selectedClass !== 'ALL' ? `Guru Kelas ${selectedClass}` : 'Petugas / Guru Pengelola',
    132,
    signY + 5
  );
  doc.setFont('helvetica', 'bold');
  doc.text(school.principalName || '__________________________', 14, signY + 24);
  doc.text(
    (selectedClass !== 'ALL' && classTeacherName && classTeacherName !== '-'
      ? classTeacherName
      : exportedBy) || '__________________________',
    132,
    signY + 24
  );

  const safeClass = (filePrefix || classLabel).replace(/\s+/g, '_');
  doc.save(`Laporan_Absensi_Tahunan_${safeClass}_${report.year}.pdf`);
}

export async function exportYearlyReportToExcel({
  school,
  report,
  selectedClass,
  classTeacherName,
  teachers,
  filePrefix,
}: YearlyExportParams): Promise<void> {
  const XLSX = await import('xlsx');
  const classLabel = selectedClass === 'ALL' ? 'Semua Kelas' : selectedClass;
  const workbook = XLSX.utils.book_new();

  const summaryRows = [
    ['LAPORAN ABSENSI TAHUNAN - SADIP (Sistem Absensi Digital Praktis)'],
    ['Nama Sekolah', school.name],
    ['Kepala Sekolah', school.principalName || '-'],
    ['Tahun Ajaran', school.academicYear],
    ['Tahun Kalender', report.year],
    ['Kelas', classLabel],
    ...(selectedClass !== 'ALL' ? [['Guru Kelas', classTeacherName || '-']] : []),
    ['Total Hari Efektif', report.totalEffectiveDays],
    [],
    ['Bulan', 'Hari Efektif', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Persentase (%)'],
    ...report.monthlyBreakdown.map((m) => [
      m.monthName,
      m.effectiveDays,
      m.hadir,
      m.sakit,
      m.izin,
      m.alpa,
      Number(m.attendancePercentage.toFixed(1)),
    ]),
  ];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(summaryRows), 'Rekap Bulanan');

  const classRows = [
    ['Kelas', 'Guru Kelas', 'Siswa', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Efektif', 'Kehadiran (%)'],
    ...report.classSummaries.map((c) => [
      c.className,
      c.teacherName || '-',
      c.totalStudents,
      c.hadir,
      c.sakit,
      c.izin,
      c.alpa,
      c.effectiveDays,
      Number(c.attendancePercentage.toFixed(1)),
    ]),
  ];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(classRows), 'Ringkasan Kelas');

  const studentRows = [
    [
      'No',
      'NIS',
      'Nama Siswa',
      'Kelas',
      'Tanggal Terdaftar',
      'Hadir',
      'Sakit',
      'Izin',
      'Alpa',
      'Belum Diisi',
      'Efektif',
      'Kehadiran (%)',
    ],
    ...report.studentSummaries.map((s, idx) => [
      idx + 1,
      s.studentNumber,
      s.studentName,
      s.className,
      s.registeredDate || '-',
      s.hadir,
      s.sakit,
      s.izin,
      s.alpa,
      s.unrecorded,
      s.effectiveDays,
      Number(s.attendancePercentage.toFixed(1)),
    ]),
  ];
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(studentRows), 'Rekap Per Siswa');

  if (selectedClass === 'ALL' && teachers && teachers.length > 0) {
    const teacherRows = [
      ['No', 'Nama Guru', 'NIP', 'Email', 'Peran', 'Kelas Diampu', 'Status'],
      ...teachers.map((t, idx) => [
        idx + 1,
        t.name,
        t.nip || '-',
        t.email || '-',
        t.role === 'principal' ? 'Kepala Sekolah' : 'Guru',
        t.assignedClassNames.length > 0 ? t.assignedClassNames.join(', ') : '-',
        t.active ? 'Aktif' : 'Nonaktif',
      ]),
    ];
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(teacherRows), 'Daftar Guru');
  }

  const safeClass = (filePrefix || classLabel).replace(/\s+/g, '_');
  XLSX.writeFile(workbook, `Laporan_Absensi_Tahunan_${safeClass}_${report.year}.xlsx`);
}

interface StudentExportParams {
  school: School;
  student: StudentMonthlySummary;
  attendanceRecords: AttendanceRecord[];
  holidays: Holiday[];
  reportMode: 'monthly' | 'yearly';
  year: number;
  month?: number;
  classTeacherName?: string;
  exportedBy: string;
}

export async function exportStudentReportToPDF({
  school,
  student,
  attendanceRecords,
  holidays,
  reportMode,
  year,
  month = 1,
  classTeacherName,
  exportedBy,
}: StudentExportParams): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const periodLabel =
    reportMode === 'yearly'
      ? `Tahun ${year}`
      : `${getMonthNameIndonesia(month)} ${year}`;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  let headerTextX = 14;
  if (school.logoDataUrl) {
    try {
      const format = school.logoDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(school.logoDataUrl, format, 14, 11, 14, 14);
      headerTextX = 32;
    } catch {
      headerTextX = 14;
    }
  }

  doc.setFontSize(14.5);
  doc.setFont('helvetica', 'bold');
  doc.text(school.name.toUpperCase(), headerTextX, 16);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const subline = [school.npsn ? `NPSN: ${school.npsn}` : null, school.address || null]
    .filter(Boolean)
    .join(' · ');
  if (subline) doc.text(subline, headerTextX, 21);
  if (school.principalName) {
    doc.text(`Kepala Sekolah: ${school.principalName}`, headerTextX, 25.5);
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(14, 28.5, 196, 28.5);

  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`REKAP KEHADIRAN INDIVIDU SISWA — ${periodLabel.toUpperCase()}`, 14, 35.5);

  autoTable(doc, {
    startY: 39,
    body: [
      ['Nama Siswa', student.studentName, 'NIS', student.studentNumber || '-'],
      ['Kelas', student.className, 'Wali / Guru Kelas', classTeacherName || '-'],
      [
        'Tahun Ajaran',
        student.academicYear || school.academicYear,
        'Tanggal Terdaftar',
        student.registeredDate ? formatTanggalPendek(student.registeredDate) : '-',
      ],
    ],
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 32 },
      1: { cellWidth: 60 },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 34 },
      3: { cellWidth: 56 },
    },
    theme: 'grid',
  });

  const afterIdentityY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 62;

  autoTable(doc, {
    startY: afterIdentityY + 5,
    head: [['Hadir (H)', 'Sakit (S)', 'Izin (I)', 'Alpa (A)', 'Belum Diisi', 'Hari Efektif', 'Kehadiran']],
    body: [
      [
        String(student.hadir),
        String(student.sakit),
        String(student.izin),
        String(student.alpa),
        String(student.unrecorded),
        `${student.effectiveDays} hari`,
        `${student.attendancePercentage.toFixed(1)}%`,
      ],
    ],
    styles: { fontSize: 9, cellPadding: 2.5, halign: 'center', fontStyle: 'bold' },
    headStyles: { fillColor: [2, 132, 199], textColor: 255 },
    theme: 'grid',
  });

  const afterSummaryY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 85;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Rumus: (Jumlah Hadir / Hari Efektif Tanggungan Siswa) x 100%. Hari tanpa catatan absensi tidak dihitung Alpa.',
    14,
    afterSummaryY + 5
  );
  doc.setTextColor(15, 23, 42);

  // Build effective dates in period up to today and since student's registeredDate
  const todayStr = getTodayLocalDateStr();
  const monthsToCheck =
    reportMode === 'yearly' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [month];
  const effectiveDates: string[] = [];
  for (const m of monthsToCheck) {
    const info = getEffectiveSchoolDays(year, m, school.weekendDays, holidays);
    for (const d of info.effectiveDates) {
      if (d <= todayStr && (!student.registeredDate || d >= student.registeredDate)) {
        effectiveDates.push(d);
      }
    }
  }

  const deduped = deduplicateAttendanceRecords(attendanceRecords).filter(
    (r) => r.studentId === student.studentId
  );
  const recordByDate = new Map(deduped.map((r) => [r.date, r]));

  const historyRows = effectiveDates
    .filter((d) => reportMode === 'monthly' || recordByDate.has(d))
    .map((d) => {
      const rec = recordByDate.get(d);
      return [
        formatTanggalIndonesia(d),
        rec ? rec.status : 'Belum Diisi',
        rec?.notes || '-',
        rec?.recordedByName || '-',
      ];
    });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(
    reportMode === 'yearly'
      ? `Riwayat Kehadiran Tercatat (${year})`
      : `Rincian Harian Hari Efektif (${periodLabel})`,
    14,
    afterSummaryY + 11
  );

  autoTable(doc, {
    startY: afterSummaryY + 14,
    head: [['Tanggal', 'Status', 'Catatan / Keterangan', 'Dicatat Oleh']],
    body:
      historyRows.length > 0
        ? historyRows
        : [['-', 'Belum ada catatan absensi pada periode ini', '-', '-']],
    styles: { fontSize: 8.2, cellPadding: 2.1 },
    headStyles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: 'bold' },
    theme: 'grid',
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 190;
  const pageHeight = doc.internal.pageSize.getHeight();
  let signY = finalY + 11;
  if (signY + 34 > pageHeight) {
    doc.addPage();
    signY = 24;
  }

  const datePrinted = new Date().toLocaleDateString('id-ID', { dateStyle: 'long' });
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Mengetahui,', 14, signY);
  doc.text(`Kepala ${school.name}`, 14, signY + 5);
  doc.text(datePrinted, 132, signY);
  doc.text(`Guru Kelas ${student.className}`, 132, signY + 5);

  doc.setFont('helvetica', 'bold');
  doc.text(school.principalName || '__________________________', 14, signY + 24);
  doc.text(
    (classTeacherName && classTeacherName !== '-' ? classTeacherName : exportedBy) ||
      '__________________________',
    132,
    signY + 24
  );

  const safeStudent = `${student.studentNumber || 'siswa'}_${student.studentName}`
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const safePeriod = periodLabel.replace(/\s+/g, '_');
  doc.save(`Rekap_Siswa_${safeStudent}_${safePeriod}.pdf`);
}
