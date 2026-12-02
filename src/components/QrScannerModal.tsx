import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Html5Qrcode, type CameraDevice } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  Keyboard,
  QrCode,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  ALL_STATUSES,
  STATUS_META,
  type AttendanceRecord,
  type AttendanceStatus,
  type School,
  type Student,
} from '../types';
import { formatTanggalIndonesia } from '../utils/attendanceLogic';
import { parseStudentQrPayload, playScanFeedbackSound } from '../utils/qrAttendance';

export interface QrScanLogItem {
  id: string;
  studentName: string;
  studentNumber: string;
  className: string;
  timeStr: string;
  outcome: 'saved' | 'staged' | 'duplicate' | 'error';
  message: string;
}

interface PendingOverwritePrompt {
  student: Student;
  existingRecord: AttendanceRecord;
  targetStatus: AttendanceStatus;
  scanTimeStr: string;
}

interface CrossClassPrompt {
  student: Student;
  targetStatus: AttendanceStatus;
  scanTimeStr: string;
}

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  school: School;
  activeClass: string;
  selectedDate: string;
  accessibleClassNames: string[];
  students: Student[];
  attendanceRecords: AttendanceRecord[];
  draftStatuses: Record<string, AttendanceStatus | undefined>;
  onRecordQrScan: (params: {
    student: Student;
    status: AttendanceStatus;
    notes: string;
    autoSave: boolean;
    existingRecord?: AttendanceRecord;
    switchToClass?: string;
  }) => Promise<void>;
}

function getCurrentTimeHHMM(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function pickPreferredCameraId(cameras: CameraDevice[]): string {
  if (cameras.length === 0) return '';
  const rear = cameras.find((c) => /back|rear|environment|belakang/i.test(c.label));
  return (rear || cameras[cameras.length - 1]).id;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  onClose,
  school,
  activeClass,
  selectedDate,
  accessibleClassNames,
  students,
  attendanceRecords,
  draftStatuses,
  onRecordQrScan,
}) => {
  const reactId = useId();
  const readerElementId = `qr-reader-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const processingRef = useRef(false);

  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'running' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [autoSave, setAutoSave] = useState(true);
  const [targetStatus, setTargetStatus] = useState<AttendanceStatus>('Hadir');
  const [stampScanTime, setStampScanTime] = useState(true);
  const [manualCode, setManualCode] = useState('');

  const [banner, setBanner] = useState<{
    type: 'success' | 'info' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [scanLogs, setScanLogs] = useState<QrScanLogItem[]>([]);
  const [pendingOverwrite, setPendingOverwrite] = useState<PendingOverwritePrompt | null>(null);
  const [crossClassPrompt, setCrossClassPrompt] = useState<CrossClassPrompt | null>(null);

  const activeClassStudents = useMemo(
    () => students.filter((s) => s.status === 'active' && s.className === activeClass),
    [students, activeClass]
  );

  const activeClassRecordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendanceRecords) {
      if (r.date === selectedDate && r.className === activeClass) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [attendanceRecords, selectedDate, activeClass]);

  const allRecordsOnDateByStudent = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendanceRecords) {
      if (r.date === selectedDate) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [attendanceRecords, selectedDate]);

  const classRecordedTargetCount = useMemo(() => {
    let count = 0;
    for (const stu of activeClassStudents) {
      const current = draftStatuses[stu.id] || activeClassRecordMap.get(stu.id)?.status;
      if (current === 'Hadir') count++;
    }
    return count;
  }, [activeClassStudents, draftStatuses, activeClassRecordMap]);

  const latestPropsRef = useRef({
    school,
    activeClass,
    accessibleClassNames,
    students,
    allRecordsOnDateByStudent,
    draftStatuses,
    autoSave,
    targetStatus,
    stampScanTime,
    onRecordQrScan,
  });
  latestPropsRef.current = {
    school,
    activeClass,
    accessibleClassNames,
    students,
    allRecordsOnDateByStudent,
    draftStatuses,
    autoSave,
    targetStatus,
    stampScanTime,
    onRecordQrScan,
  };

  const pushLog = useCallback((item: Omit<QrScanLogItem, 'id'>) => {
    setScanLogs((prev) => [
      { ...item, id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}` },
      ...prev.slice(0, 29),
    ]);
  }, []);

  const stopCameraSafely = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
    } catch {
      // Ignore stop errors if scanner wasn't actively streaming
    }
    try {
      instance.clear();
    } catch {
      // Ignore clear errors if DOM already unmounted
    }
  }, []);

  const processDecodedText = useCallback(
    async (rawText: string, bypassCooldown = false) => {
      const now = Date.now();
      const trimmed = rawText.trim();
      if (!trimmed) return;

      if (
        !bypassCooldown &&
        lastScannedRef.current.text === trimmed &&
        now - lastScannedRef.current.at < 2600
      ) {
        return;
      }
      if (processingRef.current) return;

      lastScannedRef.current = { text: trimmed, at: now };
      processingRef.current = true;

      const {
        school: curSchool,
        activeClass: curClass,
        accessibleClassNames: curAccessibleClasses,
        students: curStudents,
        allRecordsOnDateByStudent: curRecordsMap,
        draftStatuses: curDrafts,
        autoSave: curAutoSave,
        targetStatus: curTargetStatus,
        stampScanTime: curStampTime,
        onRecordQrScan: saveFn,
      } = latestPropsRef.current;

      const scanTimeStr = getCurrentTimeHHMM();

      try {
        const parsed = parseStudentQrPayload(trimmed);
        if (parsed.kind === 'invalid') {
          playScanFeedbackSound('error');
          setBanner({ type: 'error', text: 'Format QR Code tidak dikenali oleh SADIP.' });
          pushLog({
            studentName: 'QR Tidak Valid',
            studentNumber: '-',
            className: '-',
            timeStr: scanTimeStr,
            outcome: 'error',
            message: 'Format kode tidak dikenali',
          });
          return;
        }

        let matchedStudent: Student | undefined;
        if (parsed.kind === 'structured') {
          if (parsed.schoolId !== curSchool.id) {
            playScanFeedbackSound('error');
            setBanner({
              type: 'error',
              text: 'QR Code ini terdaftar untuk sekolah lain dan ditolak demi isolasi data.',
            });
            pushLog({
              studentName: 'Sekolah Berbeda',
              studentNumber: parsed.studentNumber || '-',
              className: '-',
              timeStr: scanTimeStr,
              outcome: 'error',
              message: 'QR milik sekolah lain',
            });
            return;
          }
          matchedStudent =
            curStudents.find((s) => s.id === parsed.studentId) ||
            (parsed.studentNumber
              ? curStudents.find(
                  (s) => s.studentNumber.toLowerCase() === parsed.studentNumber?.toLowerCase()
                )
              : undefined);
        } else {
          const codeLower = parsed.code.toLowerCase();
          const candidates = curStudents.filter(
            (s) => s.id === parsed.code || s.studentNumber.toLowerCase() === codeLower
          );
          matchedStudent =
            candidates.find((s) => s.className === curClass) || candidates[0];
        }

        if (!matchedStudent) {
          playScanFeedbackSound('error');
          setBanner({
            type: 'error',
            text: 'Siswa tidak ditemukan atau bukan bagian dari kelas yang Anda kelola.',
          });
          pushLog({
            studentName: 'Tidak Ditemukan',
            studentNumber: parsed.kind === 'structured' ? parsed.studentNumber || '-' : parsed.code,
            className: '-',
            timeStr: scanTimeStr,
            outcome: 'error',
            message: 'Siswa tidak terdaftar di akses Anda',
          });
          return;
        }

        if (matchedStudent.status !== 'active') {
          playScanFeedbackSound('error');
          setBanner({
            type: 'warning',
            text: `${matchedStudent.name} berstatus nonaktif dan tidak dapat diabsen.`,
          });
          pushLog({
            studentName: matchedStudent.name,
            studentNumber: matchedStudent.studentNumber,
            className: matchedStudent.className,
            timeStr: scanTimeStr,
            outcome: 'error',
            message: 'Siswa berstatus nonaktif',
          });
          return;
        }

        if (matchedStudent.className !== curClass) {
          playScanFeedbackSound('duplicate');
          if (curAccessibleClasses.includes(matchedStudent.className)) {
            setCrossClassPrompt({
              student: matchedStudent,
              targetStatus: curTargetStatus,
              scanTimeStr,
            });
            setBanner({
              type: 'warning',
              text: `${matchedStudent.name} terdaftar di kelas ${matchedStudent.className}, bukan kelas ${curClass}.`,
            });
          } else {
            setBanner({
              type: 'error',
              text: `${matchedStudent.name} terdaftar di kelas ${matchedStudent.className} yang tidak berada di akses Anda.`,
            });
          }
          pushLog({
            studentName: matchedStudent.name,
            studentNumber: matchedStudent.studentNumber,
            className: matchedStudent.className,
            timeStr: scanTimeStr,
            outcome: 'error',
            message: `Berada di kelas ${matchedStudent.className}`,
          });
          return;
        }

        const existingRecord = curRecordsMap.get(matchedStudent.id);
        const currentEffectiveStatus = curDrafts[matchedStudent.id] || existingRecord?.status;

        if (currentEffectiveStatus === curTargetStatus) {
          playScanFeedbackSound('duplicate');
          const msg = `${matchedStudent.name} sudah tercatat ${curTargetStatus} hari ini (anti absensi ganda).`;
          setBanner({ type: 'info', text: msg });
          pushLog({
            studentName: matchedStudent.name,
            studentNumber: matchedStudent.studentNumber,
            className: matchedStudent.className,
            timeStr: scanTimeStr,
            outcome: 'duplicate',
            message: `Sudah tercatat ${curTargetStatus}`,
          });
          return;
        }

        if (existingRecord && existingRecord.status !== curTargetStatus) {
          playScanFeedbackSound('duplicate');
          setPendingOverwrite({
            student: matchedStudent,
            existingRecord,
            targetStatus: curTargetStatus,
            scanTimeStr,
          });
          setBanner({
            type: 'warning',
            text: `${matchedStudent.name} sebelumnya tercatat ${existingRecord.status}. Konfirmasi jika ingin mengubah ke ${curTargetStatus}.`,
          });
          return;
        }

        const notes = curStampTime ? `Scan QR · ${scanTimeStr}` : '';
        await saveFn({
          student: matchedStudent,
          status: curTargetStatus,
          notes,
          autoSave: curAutoSave,
          existingRecord,
        });

        playScanFeedbackSound('success');
        setPendingOverwrite(null);
        setCrossClassPrompt(null);
        setBanner({
          type: 'success',
          text: curAutoSave
            ? `${matchedStudent.name} (${matchedStudent.studentNumber}) tercatat ${curTargetStatus} pada ${scanTimeStr}.`
            : `${matchedStudent.name} ditandai ${curTargetStatus} di draf. Klik Simpan Absensi setelah selesai.`,
        });
        pushLog({
          studentName: matchedStudent.name,
          studentNumber: matchedStudent.studentNumber,
          className: matchedStudent.className,
          timeStr: scanTimeStr,
          outcome: curAutoSave ? 'saved' : 'staged',
          message: curAutoSave ? `${curTargetStatus} tersimpan` : `${curTargetStatus} (draf)`,
        });
      } catch (err) {
        playScanFeedbackSound('error');
        const msg = err instanceof Error ? err.message : 'Gagal menyimpan hasil scan QR.';
        setBanner({ type: 'error', text: msg });
      } finally {
        processingRef.current = false;
      }
    },
    [pushLog]
  );

  const startScannerWithCamera = useCallback(
    async (cameraIdOrConstraint: string) => {
      await stopCameraSafely();
      const el = document.getElementById(readerElementId);
      if (!el) return;

      setCameraState('starting');
      setCameraError(null);

      try {
        const scanner = new Html5Qrcode(readerElementId, { verbose: false });
        scannerRef.current = scanner;

        const config = {
          fps: 10,
          qrbox: { width: 230, height: 230 },
          aspectRatio: 1.0,
        };

        const cameraParam: string | MediaTrackConstraints = cameraIdOrConstraint
          ? cameraIdOrConstraint
          : { facingMode: 'environment' };

        await scanner.start(
          cameraParam,
          config,
          (decodedText) => {
            void processDecodedText(decodedText);
          },
          () => {
            // Frame without QR code - ignore quietly
          }
        );
        setCameraState('running');
      } catch (err) {
        await stopCameraSafely();
        setCameraState('error');
        const rawMsg = err instanceof Error ? err.message : String(err);
        if (/permission|notallowed|denied/i.test(rawMsg)) {
          setCameraError(
            'Izin kamera ditolak oleh browser. Izinkan akses kamera, atau gunakan unggah gambar QR / input scanner USB di bawah.'
          );
        } else if (/notfound|no camera|requested device not found/i.test(rawMsg)) {
          setCameraError(
            'Kamera tidak ditemukan pada perangkat ini. Anda tetap bisa mengunggah gambar QR atau menggunakan input scanner di bawah.'
          );
        } else {
          setCameraError(
            'Kamera tidak dapat dijalankan pada jendela ini. Gunakan unggah gambar QR atau input scanner di bawah.'
          );
        }
      }
    },
    [processDecodedText, readerElementId, stopCameraSafely]
  );

  useEffect(() => {
    if (!open) {
      void stopCameraSafely();
      setCameraState('idle');
      setBanner(null);
      setPendingOverwrite(null);
      setCrossClassPrompt(null);
      return;
    }

    let cancelled = false;
    setBanner(null);
    setPendingOverwrite(null);
    setCrossClassPrompt(null);

    const init = async () => {
      setCameraState('starting');
      setCameraError(null);
      try {
        const list = await Html5Qrcode.getCameras();
        if (cancelled) return;
        setCameras(list);
        const preferred = pickPreferredCameraId(list);
        setSelectedCameraId(preferred);
        await startScannerWithCamera(preferred);
      } catch {
        if (cancelled) return;
        await startScannerWithCamera('');
      }
    };

    const timer = window.setTimeout(() => {
      void init();
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      void stopCameraSafely();
    };
  }, [open, startScannerWithCamera, stopCameraSafely]);

  const handleCameraChange = (nextId: string) => {
    setSelectedCameraId(nextId);
    void startScannerWithCamera(nextId);
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const tempId = `${readerElementId}-file`;
      const tempContainer = document.createElement('div');
      tempContainer.id = tempId;
      tempContainer.style.display = 'none';
      document.body.appendChild(tempContainer);
      try {
        const fileScanner = new Html5Qrcode(tempId, { verbose: false });
        const decoded = await fileScanner.scanFile(file, false);
        fileScanner.clear();
        await processDecodedText(decoded, true);
      } finally {
        tempContainer.remove();
      }
    } catch {
      playScanFeedbackSound('error');
      setBanner({
        type: 'error',
        text: 'Tidak ditemukan QR Code yang terbaca pada gambar tersebut.',
      });
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    const code = manualCode.trim();
    setManualCode('');
    await processDecodedText(code, true);
  };

  const handleConfirmOverwrite = async () => {
    if (!pendingOverwrite) return;
    const { student, existingRecord, targetStatus: nextStatus, scanTimeStr } = pendingOverwrite;
    try {
      const notes = stampScanTime ? `Scan QR · ${scanTimeStr}` : existingRecord.notes || '';
      await onRecordQrScan({
        student,
        status: nextStatus,
        notes,
        autoSave,
        existingRecord,
      });
      playScanFeedbackSound('success');
      setPendingOverwrite(null);
      setBanner({
        type: 'success',
        text: `Status ${student.name} diperbarui dari ${existingRecord.status} menjadi ${nextStatus}.`,
      });
      pushLog({
        studentName: student.name,
        studentNumber: student.studentNumber,
        className: student.className,
        timeStr: scanTimeStr,
        outcome: autoSave ? 'saved' : 'staged',
        message: `Diubah ke ${nextStatus}`,
      });
    } catch (err) {
      playScanFeedbackSound('error');
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memperbarui status absensi.',
      });
    }
  };

  const handleConfirmCrossClass = async () => {
    if (!crossClassPrompt) return;
    const { student, targetStatus: nextStatus, scanTimeStr } = crossClassPrompt;
    try {
      const existingOnDate = allRecordsOnDateByStudent.get(student.id);
      const notes = stampScanTime ? `Scan QR · ${scanTimeStr}` : '';
      await onRecordQrScan({
        student,
        status: nextStatus,
        notes,
        autoSave,
        existingRecord: existingOnDate,
        switchToClass: student.className,
      });
      playScanFeedbackSound('success');
      setCrossClassPrompt(null);
      setBanner({
        type: 'success',
        text: `Berpindah ke kelas ${student.className} dan mencatat ${student.name} sebagai ${nextStatus}.`,
      });
      pushLog({
        studentName: student.name,
        studentNumber: student.studentNumber,
        className: student.className,
        timeStr: scanTimeStr,
        outcome: autoSave ? 'saved' : 'staged',
        message: `Pindah kelas & ${nextStatus}`,
      });
    } catch (err) {
      playScanFeedbackSound('error');
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mencatat absensi lintas kelas.',
      });
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pemindai QR Absensi Siswa"
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 truncate">
              {formatTanggalIndonesia(selectedDate)} · Kelas {activeClass || '-'} ·{' '}
              <span className="tabular-nums font-semibold text-emerald-700">
                {classRecordedTargetCount}/{activeClassStudents.length} Hadir
              </span>
            </p>
            <h2 className="font-display text-lg font-bold text-slate-900 truncate">
              Pemindai QR Absensi Kelas
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemindai QR"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Camera Viewport + Controls */}
          <div className="lg:col-span-7 space-y-4">
            {/* Camera Viewport */}
            <div className="bg-slate-950 rounded-2xl overflow-hidden border border-slate-200 relative min-h-[280px] flex flex-col items-center justify-center">
              <div id={readerElementId} className="w-full" />

              {cameraState === 'starting' && (
                <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center gap-2.5 text-white p-6 text-center">
                  <div className="w-8 h-8 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
                  <p className="text-xs font-medium text-slate-200">
                    Menghubungkan kamera perangkat...
                  </p>
                </div>
              )}

              {cameraState === 'error' && (
                <div className="p-6 text-center space-y-3 text-slate-200 max-w-sm">
                  <CameraOff className="w-9 h-9 text-amber-400 mx-auto" />
                  <p className="text-sm font-semibold text-white">Kamera Tidak Aktif</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => void startScannerWithCamera(selectedCameraId)}
                    className="min-h-[38px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Coba Aktifkan Kamera</span>
                  </button>
                </div>
              )}
            </div>

            {/* Camera Selector & Upload QR Image */}
            <div className="flex flex-wrap items-center gap-2.5">
              {cameras.length > 0 && (
                <div className="flex-1 min-w-[200px] flex items-center gap-2">
                  <Camera className="w-4 h-4 text-slate-500 shrink-0" />
                  <select
                    aria-label="Pilih kamera pemindai"
                    value={selectedCameraId}
                    onChange={(e) => handleCameraChange(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    {cameras.map((cam, idx) => (
                      <option key={cam.id} value={cam.id}>
                        {cam.label || `Kamera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleScanImageFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ImageUp className="w-4 h-4 text-sky-600" />
                <span>Scan Gambar QR</span>
              </button>
            </div>

            {/* Manual / USB Scanner Input */}
            <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Keyboard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Atau input NIS / kode QR (scanner USB)..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Catat
              </button>
            </form>
          </div>

          {/* Right Column: Settings, Feedback & Live Log */}
          <div className="lg:col-span-5 space-y-4">
            {/* Scanner Mode Settings */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">Status saat scan</span>
                <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200">
                  {ALL_STATUSES.filter((s) => s !== 'Alpa').map((st) => {
                    const meta = STATUS_META[st];
                    const selected = targetStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setTargetStatus(st)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          selected
                            ? `${meta.activeBg} ${meta.activeText}`
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center justify-between gap-3 cursor-pointer pt-1 border-t border-slate-200/80">
                <div>
                  <p className="text-xs font-semibold text-slate-800">Simpan otomatis ke Firestore</p>
                  <p className="text-[11px] text-slate-500">
                    Langsung simpan saat kartu QR siswa terpindai
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={autoSave}
                  onChange={(e) => setAutoSave(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer pt-1 border-t border-slate-200/80">
                <div>
                  <p className="text-xs font-semibold text-slate-800">Catat waktu scan di keterangan</p>
                  <p className="text-[11px] text-slate-500">
                    Menambahkan stempel jam scan pada catatan siswa
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={stampScanTime}
                  onChange={(e) => setStampScanTime(e.target.checked)}
                  className="w-4 h-4 accent-sky-600 cursor-pointer"
                />
              </label>
            </div>

            {/* Feedback Banner */}
            {banner && (
              <div
                className={`rounded-2xl p-3.5 border text-xs flex items-start gap-2.5 leading-relaxed ${
                  banner.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : banner.type === 'info'
                      ? 'bg-sky-50 border-sky-200 text-sky-900'
                      : banner.type === 'warning'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-orange-50 border-orange-200 text-orange-900'
                }`}
              >
                {banner.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : banner.type === 'warning' || banner.type === 'info' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                )}
                <span>{banner.text}</span>
              </div>
            )}

            {/* Pending Overwrite Prompt */}
            {pendingOverwrite && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 space-y-2.5">
                <p className="text-xs text-amber-950 font-semibold">
                  Konfirmasi Ubah Status: {pendingOverwrite.student.name}
                </p>
                <p className="text-xs text-amber-900">
                  Sebelumnya tercatat <strong>{pendingOverwrite.existingRecord.status}</strong>. Ubah menjadi{' '}
                  <strong>{pendingOverwrite.targetStatus}</strong>?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleConfirmOverwrite()}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Ya, Ubah Status
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingOverwrite(null)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-xs font-semibold text-amber-900 cursor-pointer"
                  >
                    Abaikan
                  </button>
                </div>
              </div>
            )}

            {/* Cross-Class Prompt */}
            {crossClassPrompt && (
              <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3.5 space-y-2.5">
                <p className="text-xs text-sky-950 font-semibold">
                  Siswa Terdaftar di Kelas {crossClassPrompt.student.className}
                </p>
                <p className="text-xs text-sky-900">
                  Pindah tampilan ke kelas <strong>{crossClassPrompt.student.className}</strong> dan catat{' '}
                  <strong>{crossClassPrompt.student.name}</strong> sebagai{' '}
                  <strong>{crossClassPrompt.targetStatus}</strong>?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleConfirmCrossClass()}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Pindah Kelas &amp; Catat
                  </button>
                  <button
                    type="button"
                    onClick={() => setCrossClassPrompt(null)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-sky-300 bg-white text-xs font-semibold text-sky-900 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            {/* Live Scan Log */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Riwayat Scan Sesi Ini
                </span>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {scanLogs.length} scan
                </span>
              </div>
              {scanLogs.length === 0 ? (
                <div className="p-6 text-center space-y-1.5">
                  <QrCode className="w-7 h-7 text-slate-300 mx-auto" />
                  <p className="text-xs font-medium text-slate-600">
                    Arahkan Kartu QR siswa ke kamera
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Hasil pemindaian otomatis tercatat dan tampil di sini.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {scanLogs.map((log) => (
                    <div
                      key={log.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{log.studentName}</p>
                        <p className="text-[11px] text-slate-500 truncate tabular-nums">
                          {log.studentNumber !== '-' ? `NIS ${log.studentNumber} · ` : ''}
                          {log.message}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                          log.outcome === 'saved' || log.outcome === 'staged'
                            ? 'text-emerald-700'
                            : log.outcome === 'duplicate'
                              ? 'text-sky-700'
                              : 'text-orange-700'
                        }`}
                      >
                        {log.timeStr}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
