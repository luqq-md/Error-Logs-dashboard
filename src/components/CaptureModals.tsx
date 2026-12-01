import { useEffect, useRef, useState } from 'react';
import { Camera, Mic, Square, X, AlertTriangle, Check, RefreshCw } from 'lucide-react';
import type { IntakeAttachment } from '../types/forensics';

interface CameraHudModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (attachment: IntakeAttachment) => void;
}

export function CameraHudModal({ isOpen, onClose, onCapture }: CameraHudModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setError(null);
    setReady(false);

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera capture is not supported in this browser context.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          if (!cancelled) setReady(true);
        }
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Enable camera access in browser settings or upload a photo instead.'
            : err instanceof Error
              ? err.message
              : 'Unable to access camera device.';
        if (!cancelled) setError(msg);
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [isOpen, facingMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleSnap() {
    const video = videoRef.current;
    if (!video || !ready) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const base64Data = dataUrl.split(',')[1] ?? '';
    const sizeBytes = Math.round((base64Data.length * 3) / 4);

    onCapture({
      id: `cam-${Date.now()}`,
      name: `camera-capture-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.jpg`,
      mimeType: 'image/jpeg',
      sizeBytes,
      kind: 'image',
      base64Data,
      previewUrl: dataUrl,
    });
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Camera Viewfinder"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl max-w-2xl w-full overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Camera Capture
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera viewfinder"
            className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 p-1 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {error ? (
            <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-800 dark:text-rose-200 space-y-1">
                <p className="font-medium">Camera unavailable</p>
                <p className="leading-relaxed opacity-90">{error}</p>
              </div>
            </div>
          ) : (
            <div className="relative aspect-video bg-zinc-950 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {/* Clean minimal framing guides */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-6">
                <span className="absolute top-0 left-0 w-5 h-5 border-t-[1.5px] border-l-[1.5px] border-white/75 rounded-tl-xs" />
                <span className="absolute top-0 right-0 w-5 h-5 border-t-[1.5px] border-r-[1.5px] border-white/75 rounded-tr-xs" />
                <span className="absolute bottom-0 left-0 w-5 h-5 border-b-[1.5px] border-l-[1.5px] border-white/75 rounded-bl-xs" />
                <span className="absolute bottom-0 right-0 w-5 h-5 border-b-[1.5px] border-r-[1.5px] border-white/75 rounded-br-xs" />
              </div>
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] text-white/90 bg-black/55 backdrop-blur-xs px-3 py-1.5 rounded-lg">
                <span>Frame BSOD screen, motherboard LEDs, router ports, or error code</span>
                <span className="font-mono text-white/80 shrink-0 ml-2">
                  {ready ? 'Ready' : 'Starting…'}
                </span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 mt-4">
            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
              disabled={Boolean(error)}
              className="px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-lg disabled:opacity-40 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Switch Lens
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSnap}
                disabled={!ready || Boolean(error)}
                className="px-4 py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 dark:text-zinc-950 dark:bg-zinc-50 dark:hover:bg-zinc-200 disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" />
                Capture Frame
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AcousticDecoderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (attachment: IntakeAttachment) => void;
}

export function AcousticDecoderModal({ isOpen, onClose, onCapture }: AcousticDecoderModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const frameCountRef = useRef<number>(0);
  const lastHudUpdateRef = useRef<number>(0);
  const isOpenRef = useRef<boolean>(isOpen);
  isOpenRef.current = isOpen;

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [peakFreqHz, setPeakFreqHz] = useState<number>(0);

  useEffect(() => {
    if (!recordedBlob || recordedBlob.size === 0) {
      setAudioPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(recordedBlob);
    setAudioPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [recordedBlob]);

  function drawStandbyGrid(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 1;
    for (let y = 1; y <= 3; y++) {
      const ly = Math.round((canvas.height / 4) * y) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(canvas.width, ly);
      ctx.stroke();
    }

    const barCount = 56;
    const barWidth = (canvas.width - barCount * 2) / barCount;
    ctx.fillStyle = '#27272A';
    for (let i = 0; i < barCount; i++) {
      const x = i * (barWidth + 2) + 2;
      ctx.fillRect(x, canvas.height - 4, barWidth, 3);
    }
  }

  function cleanupAudio(discardRecording = false) {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      if (discardRecording) {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.ondataavailable = null;
      } else {
        try {
          mediaRecorderRef.current.requestData();
        } catch {
          // Ignore if unsupported
        }
      }
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop race
      }
    }
    mediaRecorderRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
  }

  useEffect(() => {
    if (!isOpen) {
      cleanupAudio(true);
      setIsRecording(false);
      setElapsedSec(0);
      setRecordedBlob(null);
      setError(null);
      setPeakFreqHz(0);
      frameCountRef.current = 0;
    } else {
      const canvas = canvasRef.current;
      if (canvas) drawStandbyGrid(canvas);
    }
    return () => cleanupAudio(true);
  }, [isOpen]);

  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function startRecording() {
    setError(null);
    setRecordedBlob(null);
    setElapsedSec(0);
    chunksRef.current = [];
    frameCountRef.current = 0;
    lastHudUpdateRef.current = 0;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone recording is not available in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isOpenRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      if (!isOpenRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        audioCtx.close().catch(() => {});
        return;
      }
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);

      if (typeof MediaRecorder === 'undefined') {
        throw new Error('Audio recording (MediaRecorder) is unavailable in this browser. Upload a .wav/.mp3/.webm file instead.');
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordedBlob(blob);
      };

      recorder.start(150);
      setIsRecording(true);

      const bufferLength = analyser.frequencyBinCount;
      const freqData = new Uint8Array(bufferLength);
      const timeData = new Uint8Array(bufferLength);
      const barCount = 56;
      const peakCaps = new Float32Array(barCount);

      const draw = (now: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        frameCountRef.current += 1;
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);

        ctx.fillStyle = '#09090B';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Subtle horizontal hairline reference grid
        ctx.strokeStyle = '#18181B';
        ctx.lineWidth = 1;
        for (let y = 1; y <= 3; y++) {
          const ly = Math.round((canvas.height / 4) * y) + 0.5;
          ctx.beginPath();
          ctx.moveTo(0, ly);
          ctx.lineTo(canvas.width, ly);
          ctx.stroke();
        }

        const barWidth = (canvas.width - barCount * 2) / barCount;
        let maxVal = 0;
        let maxBin = 0;

        for (let i = 0; i < barCount; i++) {
          const binIdx = Math.min(bufferLength - 1, Math.floor((i / barCount) * (bufferLength * 0.7)));
          const val = freqData[binIdx] ?? 0;
          if (val > maxVal) {
            maxVal = val;
            maxBin = binIdx;
          }

          const barHeight = Math.max(3, (val / 255) * (canvas.height - 22));
          const x = i * (barWidth + 2) + 2;
          const y = canvas.height - barHeight;

          peakCaps[i] = Math.max(barHeight, peakCaps[i] - 1.3);

          if (val > 190) {
            ctx.fillStyle = '#E11D48';
          } else if (val > 110) {
            ctx.fillStyle = '#6366F1';
          } else {
            ctx.fillStyle = '#38BDF8';
          }
          ctx.fillRect(x, y, barWidth, barHeight);

          ctx.fillStyle = val > 190 ? '#FDA4AF' : '#E4E4E7';
          ctx.fillRect(x, Math.max(2, canvas.height - peakCaps[i] - 2), barWidth, 1.5);
        }

        // Refined live time-domain oscilloscope waveform
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(228, 228, 231, 0.5)';
        ctx.lineWidth = 1.25;
        const sliceWidth = canvas.width / timeData.length;
        for (let i = 0; i < timeData.length; i++) {
          const norm = (timeData[i] - 128) / 128;
          const wx = i * sliceWidth;
          const wy = 22 + norm * 14;
          if (i === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();

        // Throttle HUD frequency & DOM frame counter updates to ~10Hz
        if (now - lastHudUpdateRef.current >= 100) {
          lastHudUpdateRef.current = now;
          canvas.dataset.frames = String(frameCountRef.current);
          const nyquist = audioCtx.sampleRate / 2;
          const freq = Math.round((maxBin / bufferLength) * nyquist);
          setPeakFreqHz(maxVal > 12 ? freq : 0);
        }

        rafRef.current = requestAnimationFrame(draw);
      };
      rafRef.current = requestAnimationFrame(draw);
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow mic access in browser settings or upload a .wav/.mp3/.webm file.'
          : err instanceof Error
            ? err.message
            : 'Unable to initialize microphone.';
      setError(msg);
      cleanupAudio(true);
    }
  }

  function stopRecording() {
    setIsRecording(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.requestData();
      } catch {
        // Ignore if unsupported
      }
      mediaRecorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
  }

  async function attachAudio() {
    if (!recordedBlob || recordedBlob.size === 0) {
      setError('Recording was too short or empty. Record for at least 1 second and try again.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64Data = result.split(',')[1] ?? '';
      if (!base64Data) {
        setError('Could not encode audio recording. Please re-record.');
        return;
      }
      onCapture({
        id: `audio-${Date.now()}`,
        name: `acoustic-evidence-${Math.max(1, elapsedSec)}s.webm`,
        mimeType: recordedBlob.type || 'audio/webm',
        sizeBytes: recordedBlob.size,
        kind: 'audio',
        base64Data,
        previewUrl: URL.createObjectURL(recordedBlob),
      });
      onClose();
    };
    reader.readAsDataURL(recordedBlob);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Acoustic Hardware Decoder"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl max-w-xl w-full overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Acoustic Spectrum Analyzer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close acoustic decoder"
            className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 p-1 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Record BIOS beep codes, drive clicks, GPU coil whine, fan bearing noise, engine knock, or spoken symptoms for acoustic analysis.
          </p>

          {error && (
            <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-lg p-3 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="bg-[#09090B] border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400 mb-2.5">
              <span className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`inline-block w-1.5 h-1.5 rounded-full ${
                    isRecording
                      ? 'bg-rose-500'
                      : recordedBlob
                        ? 'bg-emerald-500'
                        : 'bg-zinc-600'
                  }`}
                />
                {isRecording ? 'Recording live FFT' : recordedBlob ? 'Capture ready' : 'Standby'}
              </span>
              <span>
                Peak: {peakFreqHz} Hz · {String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:
                {String(elapsedSec % 60).padStart(2, '0')}
              </span>
            </div>
            <canvas
              ref={canvasRef}
              width={520}
              height={128}
              data-testid="acoustic-fft-canvas"
              data-recording={isRecording ? 'true' : 'false'}
              data-frames="0"
              className="w-full h-[128px] rounded-lg block"
            />
          </div>

          {audioPreviewUrl && !isRecording && (
            <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3 py-2 flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 shrink-0">
                Preview capture
              </span>
              <audio
                controls
                src={audioPreviewUrl}
                className="h-8 flex-1 min-w-0"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            {!isRecording ? (
              <button
                type="button"
                onClick={startRecording}
                className="px-4 py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 dark:text-zinc-950 dark:bg-zinc-50 dark:hover:bg-zinc-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5" />
                {recordedBlob ? 'Re-Record Audio' : 'Start Recording'}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="px-4 py-2 text-xs font-medium text-white bg-rose-600 hover:bg-rose-500 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop Recording
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={attachAudio}
                disabled={!recordedBlob || isRecording}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                Attach to Scanner
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
