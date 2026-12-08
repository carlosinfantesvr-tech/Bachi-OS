import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Check,
  FolderOpen,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  Mic,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { ChatMessage, Conversation, Subject } from '../shared/types';
import { FormattedMessage } from './FormattedMessage';

interface PendingImageAttachment {
  base64: string;
  mimeType: string;
  dataUrl: string;
}

interface BachiAIViewProps {
  conversations: Conversation[];
  messages: ChatMessage[];
  subjects: Subject[];
  onCreateConversation: (subjectName?: string | null) => Promise<Conversation>;
  onUpdateConversation: (
    id: string,
    patch: { title?: string; subjectName?: string | null }
  ) => Promise<void>;
  onDeleteConversation: (id: string) => Promise<void>;
  onSendMessage: (
    conversationId: string,
    text: string,
    image?: { base64: string; mimeType: string }
  ) => Promise<void>;
  onConfirmAction: (messageId: string, decision: 'confirm' | 'cancel') => Promise<void>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SUGGESTED_PROMPTS = [
  '¿Qué tengo mañana?',
  '¿Cuánto llevo de media en Matemáticas?',
  'Organízame la tarde',
  'El viernes tengo examen de Matemáticas del tema 4',
];

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el audio grabado.'));
    reader.readAsDataURL(blob);
  });
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function compressCanvasImage(
  source: HTMLVideoElement | HTMLImageElement,
  srcWidth: number,
  srcHeight: number,
  maxDim = 1280
): PendingImageAttachment {
  const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight, 1));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo procesar la imagen capturada.');
  }
  ctx.drawImage(source, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const base64 = dataUrl.split(',')[1] ?? '';
  return { base64, mimeType: 'image/jpeg', dataUrl };
}

function fileToPendingImage(file: File): Promise<PendingImageAttachment> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const compressed = compressCanvasImage(img, img.naturalWidth, img.naturalHeight);
        URL.revokeObjectURL(objectUrl);
        resolve(compressed);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        if (!base64) {
          reject(new Error('No se pudo leer la imagen seleccionada.'));
          return;
        }
        resolve({
          base64,
          mimeType: file.type || 'image/jpeg',
          dataUrl,
        });
      };
      reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}

export function BachiAIView({
  conversations,
  messages,
  subjects,
  onCreateConversation,
  onUpdateConversation,
  onDeleteConversation,
  onSendMessage,
  onConfirmAction,
}: BachiAIViewProps) {
  const [activeConvId, setActiveConvId] = useState<string>(conversations[0]?.id ?? '');
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Soft-voice TTS playback state
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [ttsPlayingId, setTtsPlayingId] = useState<string | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsBlobUrlRef = useRef<string | null>(null);
  const ttsContextRef = useRef<AudioContext | null>(null);
  const ttsSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const ttsUnlockedRef = useRef(false);
  const ttsCacheRef = useRef<Map<string, ArrayBuffer>>(new Map());

  // Long-press chat folder organization state
  const [organizingConv, setOrganizingConv] = useState<Conversation | null>(null);
  const [organizeTitleInput, setOrganizeTitleInput] = useState('');
  const [customSubjectInput, setCustomSubjectInput] = useState('');
  const [savingOrganize, setSavingOrganize] = useState(false);
  const [pressingConvId, setPressingConvId] = useState<string | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  // Voice recording & Gemini transcription state
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [waveLevels, setWaveLevels] = useState<number[]>([0.25, 0.35, 0.45, 0.3, 0.5, 0.35, 0.25]);
  const [voiceError, setVoiceError] = useState('');
  const [voiceNotice, setVoiceNotice] = useState('');

  // Camera & image attachment state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [pendingImage, setPendingImage] = useState<PendingImageAttachment | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelledRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecognitionInstance | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const groupedConversations = useMemo(() => {
    const groups = new Map<string, Conversation[]>();
    for (const conv of conversations) {
      const key = conv.subjectName?.trim() || 'General';
      const list = groups.get(key) ?? [];
      list.push(conv);
      groups.set(key, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => {
      if (a === 'General' && b !== 'General') return 1;
      if (b === 'General' && a !== 'General') return -1;
      return a.localeCompare(b, 'es');
    });
  }, [conversations]);

  const subjectColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of subjects) {
      map.set(s.name.toLowerCase(), s.color);
    }
    return map;
  }, [subjects]);

  useEffect(() => {
    if (!activeConvId || !conversations.some((c) => c.id === activeConvId)) {
      if (conversations[0]) {
        setActiveConvId(conversations[0].id);
      }
    }
  }, [conversations, activeConvId]);

  const currentMessages = messages.filter((m) => m.conversationId === activeConvId);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentMessages.length, sending]);

  const cleanupAudioResources = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  const stopCameraStream = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const stopTtsPlayback = () => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.onended = null;
      ttsAudioRef.current.onerror = null;
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
    }
    if (ttsSourceRef.current) {
      try {
        ttsSourceRef.current.onended = null;
        ttsSourceRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      ttsSourceRef.current = null;
    }
    if (ttsBlobUrlRef.current) {
      URL.revokeObjectURL(ttsBlobUrlRef.current);
      ttsBlobUrlRef.current = null;
    }
    setTtsPlayingId(null);
  };

  const playWithWebAudioFallback = async (msgId: string, wavBuffer: ArrayBuffer) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Tu navegador no admite reproducción de audio.');
    }
    if (!ttsContextRef.current || ttsContextRef.current.state === 'closed') {
      ttsContextRef.current = new AudioCtx();
    }
    const ctx = ttsContextRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const decoded = await ctx.decodeAudioData(wavBuffer.slice(0));
    const source = ctx.createBufferSource();
    source.buffer = decoded;
    source.connect(ctx.destination);
    ttsSourceRef.current = source;
    source.onended = () => {
      if (ttsSourceRef.current === source) {
        ttsSourceRef.current = null;
        setTtsPlayingId(null);
      }
    };
    setTtsPlayingId(msgId);
    source.start(0);
  };

  const handleToggleTts = async (msg: ChatMessage) => {
    if (ttsPlayingId === msg.id) {
      stopTtsPlayback();
      return;
    }
    if (ttsLoadingId) return;

    stopTtsPlayback();
    setErrorMsg('');

    const isCached = ttsCacheRef.current.has(msg.id);

    // Synchronously unlock audio playback during the user tap for Safari / iOS / mobile
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!ttsContextRef.current || ttsContextRef.current.state === 'closed') {
          ttsContextRef.current = new AudioCtx();
        }
        if (ttsContextRef.current.state === 'suspended') {
          void ttsContextRef.current.resume().catch(() => {});
        }
      }
      if (!ttsAudioRef.current) {
        const el = new Audio();
        el.setAttribute('playsinline', 'true');
        ttsAudioRef.current = el;
      }
      if (!ttsUnlockedRef.current && !isCached) {
        ttsUnlockedRef.current = true;
        const el = ttsAudioRef.current;
        const silentSrc =
          'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
        el.muted = true;
        el.src = silentSrc;
        void el
          .play()
          .then(() => {
            if (el.src === silentSrc) {
              el.pause();
            }
            el.muted = false;
          })
          .catch(() => {
            el.muted = false;
          });
      }
    } catch {
      // Ignore unlock pre-flight errors and rely on playback fallback below
    }

    try {
      let wavBuffer = ttsCacheRef.current.get(msg.id);
      if (!wavBuffer) {
        setTtsLoadingId(msg.id);
        wavBuffer = await api.synthesizeSpeech(msg.content);
        ttsCacheRef.current.set(msg.id, wavBuffer);
      }
      setTtsLoadingId(null);

      // Primary playback via Blob URL (supports multi-MB WAVs without data-URI limits)
      try {
        const blobUrl = URL.createObjectURL(new Blob([wavBuffer], { type: 'audio/wav' }));
        ttsBlobUrlRef.current = blobUrl;
        const audio = ttsAudioRef.current ?? new Audio();
        ttsAudioRef.current = audio;
        audio.muted = false;
        audio.src = blobUrl;

        await new Promise<void>((resolve, reject) => {
          audio.onended = () => {
            if (ttsAudioRef.current === audio) {
              setTtsPlayingId(null);
            }
          };
          audio.onerror = () => {
            reject(new Error('HTMLAudioElement playback error'));
          };
          setTtsPlayingId(msg.id);
          audio.play().then(resolve).catch(reject);
        });
      } catch {
        // Fallback to Web Audio API buffer playback (works even when <audio> src swap is blocked)
        if (ttsBlobUrlRef.current) {
          URL.revokeObjectURL(ttsBlobUrlRef.current);
          ttsBlobUrlRef.current = null;
        }
        await playWithWebAudioFallback(msg.id, wavBuffer);
      }
    } catch (err) {
      setTtsPlayingId(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo reproducir el audio de esta respuesta.'
      );
    } finally {
      setTtsLoadingId(null);
    }
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setPressingConvId(null);
  };

  const openOrganizeModal = (conv: Conversation) => {
    clearLongPressTimer();
    setOrganizingConv(conv);
    setOrganizeTitleInput(conv.title);
    setCustomSubjectInput(conv.subjectName ?? '');
  };

  const handlePointerDownConv = (conv: Conversation) => {
    clearLongPressTimer();
    longPressTriggeredRef.current = false;
    setPressingConvId(conv.id);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      openOrganizeModal(conv);
    }, 450);
  };

  const handleSaveConversationFolder = async (
    conv: Conversation,
    subjectName: string | null,
    titleOverride?: string
  ) => {
    setSavingOrganize(true);
    setErrorMsg('');
    try {
      await onUpdateConversation(conv.id, {
        subjectName,
        ...(titleOverride?.trim() ? { title: titleOverride.trim() } : {}),
      });
      setOrganizingConv(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo organizar la conversación.'
      );
    } finally {
      setSavingOrganize(false);
    }
  };

  useEffect(() => {
    return () => {
      cleanupAudioResources();
      stopCameraStream();
      stopTtsPlayback();
      clearLongPressTimer();
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      setCameraError('');
      setCameraLoading(true);
      stopCameraStream();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Tu navegador no permite abrir la cámara en directo. Puedes subir una foto igualmente.');
        setCameraLoading(false);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError('Permiso de cámara denegado. Actívalo en tu navegador o sube una imagen desde tu dispositivo.');
        } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
          setCameraError('No se detectó ninguna cámara disponible. Puedes elegir una foto desde tu galería o archivos.');
        } else {
          setCameraError('No se pudo iniciar la cámara. Prueba a subir una foto desde tu dispositivo.');
        }
      } finally {
        if (!cancelled) {
          setCameraLoading(false);
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraOpen, facingMode]);

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('La cámara aún está cargando. Espera un segundo e inténtalo de nuevo.');
      return;
    }
    try {
      const captured = compressCanvasImage(video, video.videoWidth, video.videoHeight);
      setPendingImage(captured);
      setCameraOpen(false);
      setVoiceError('');
      setVoiceNotice('Foto capturada. Escribe una pregunta o pulsa Enviar.');
      setTimeout(() => inputRef.current?.focus(), 60);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'No se pudo capturar la foto.');
    }
  };

  const handleFilePicked = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setVoiceError('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
      return;
    }
    try {
      const attached = await fileToPendingImage(file);
      setPendingImage(attached);
      setCameraOpen(false);
      setVoiceError('');
      setVoiceNotice('Imagen adjuntada. Pregunta lo que necesites o pulsa Enviar.');
      setTimeout(() => inputRef.current?.focus(), 60);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
    }
  };

  const handleNewConversation = async () => {
    setErrorMsg('');
    const conv = await onCreateConversation();
    setActiveConvId(conv.id);
  };

  const handleSend = async (textOverride?: string) => {
    const content = (textOverride ?? inputText).trim();
    const imageToSend = textOverride ? null : pendingImage;
    if ((!content && !imageToSend) || sending || transcribing) return;

    setErrorMsg('');
    setVoiceNotice('');
    setSending(true);
    let targetConvId = activeConvId;
    try {
      if (!targetConvId) {
        const created = await onCreateConversation();
        targetConvId = created.id;
        setActiveConvId(created.id);
      }
      if (!textOverride) {
        setInputText('');
        setPendingImage(null);
      }
      await onSendMessage(
        targetConvId,
        content,
        imageToSend ? { base64: imageToSend.base64, mimeType: imageToSend.mimeType } : undefined
      );
    } catch (err) {
      if (!textOverride && imageToSend) {
        setPendingImage(imageToSend);
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo conectar con BACHI AI.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleConfirm = async (messageId: string, decision: 'confirm' | 'cancel') => {
    setConfirmingId(messageId);
    setErrorMsg('');
    try {
      await onConfirmAction(messageId, decision);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo procesar la confirmación.'
      );
    } finally {
      setConfirmingId(null);
    }
  };

  const startSpeechFallback = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Tu navegador no permite grabar audio desde el micrófono.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'es-ES';
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? '';
        if (transcript) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
          setVoiceNotice('Audio transcrito. Revisa o pulsa Enviar.');
        }
      };
      rec.onerror = (event) => {
        setVoiceError(
          event.error === 'not-allowed'
            ? 'Permiso de micrófono denegado.'
            : 'No se pudo transcribir el audio.'
        );
        setRecording(false);
      };
      rec.onend = () => {
        setRecording(false);
      };
      speechRecRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setVoiceError('No se pudo iniciar el micrófono.');
      setRecording(false);
    }
  };

  const stopRecording = (cancel = false) => {
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
      setRecording(false);
      return;
    }

    cancelledRef.current = cancel;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      cleanupAudioResources();
      setRecording(false);
    }
  };

  const startRecording = async () => {
    setVoiceError('');
    setVoiceNotice('');

    if (
      typeof MediaRecorder === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      startSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelledRef.current = false;

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      const actualMime = recorder.mimeType || mimeType || 'audio/webm';

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelledRef.current;
        const recordedBlob = new Blob(chunksRef.current, { type: actualMime });
        cleanupAudioResources();
        setRecording(false);
        setRecordSeconds(0);

        if (wasCancelled) return;

        if (recordedBlob.size < 400) {
          setVoiceError('El audio es demasiado corto. Habla un par de segundos antes de detener.');
          return;
        }

        setTranscribing(true);
        try {
          const base64 = await blobToBase64(recordedBlob);
          const { text } = await api.transcribeAudio(base64, actualMime);
          if (!text.trim()) {
            setVoiceError('No se entendió voz clara en el audio. Prueba a acercarte al micrófono.');
          } else {
            setInputText((prev) => (prev.trim() ? `${prev.trim()} ${text.trim()}` : text.trim()));
            setVoiceNotice('Audio transcrito con precisión. Revisa o pulsa Enviar.');
            setTimeout(() => inputRef.current?.focus(), 40);
          }
        } catch (err) {
          setVoiceError(
            err instanceof Error ? err.message : 'No se pudo transcribir el audio.'
          );
        } finally {
          setTranscribing(false);
        }
      };

      // Live audio waveform analyser
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const updateWave = () => {
            analyser.getByteFrequencyData(dataArray);
            const bars = Array.from({ length: 7 }, (_, i) => {
              const val = dataArray[i * 2 + 1] ?? 0;
              return Math.max(0.2, Math.min(1, 0.2 + (val / 255) * 0.95));
            });
            setWaveLevels(bars);
            rafRef.current = requestAnimationFrame(updateWave);
          };
          rafRef.current = requestAnimationFrame(updateWave);
        }
      } catch {
        // Fallback waveform animation still runs smoothly if AudioContext fails
      }

      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
    } catch (err) {
      cleanupAudioResources();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setVoiceError('Permiso de micrófono denegado. Actívalo en tu navegador para dictar.');
      } else if (name === 'NotFoundError') {
        setVoiceError('No se detectó ningún micrófono conectado.');
      } else {
        setVoiceError('No se pudo iniciar la grabación de voz.');
      }
      setRecording(false);
    }
  };

  const toggleMicrophone = () => {
    if (transcribing) return;
    if (recording) {
      stopRecording(false);
    } else {
      void startRecording();
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-5 h-[calc(100dvh-11rem)] min-h-[540px]">
      {/* Conversation History Sidebar */}
      <aside className="lg:w-72 bachi-card rounded-2xl p-4 flex flex-col gap-3 shrink-0 max-h-56 lg:max-h-full">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Conversaciones</h2>
            <p className="text-[11px] text-slate-400">Mantén pulsado un chat para organizarlo</p>
          </div>
          <button
            type="button"
            onClick={() => void handleNewConversation()}
            className="inline-flex items-center gap-1.5 rounded-xl bachi-active-nav px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110 transition cursor-pointer shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
            Nueva
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {groupedConversations.map(([groupName, items]) => {
            const dotColor = subjectColorMap.get(groupName.toLowerCase());
            return (
              <div key={groupName} className="space-y-1">
                <div className="flex items-center justify-between px-1.5 text-[11px] font-semibold text-slate-400">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: dotColor ?? '#64748b' }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{groupName}</span>
                  </span>
                  <span className="text-[10px] opacity-70 tabular-nums">{items.length}</span>
                </div>

                {items.map((conv) => {
                  const isActive = conv.id === activeConvId;
                  const isPressing = pressingConvId === conv.id;
                  return (
                    <div
                      key={conv.id}
                      onPointerDown={() => handlePointerDownConv(conv)}
                      onPointerUp={clearLongPressTimer}
                      onPointerLeave={clearLongPressTimer}
                      onPointerCancel={clearLongPressTimer}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        openOrganizeModal(conv);
                      }}
                      className={`group flex items-center justify-between gap-1.5 rounded-xl px-3 py-2 text-xs transition select-none ${
                        isPressing ? 'scale-[0.98]' : ''
                      } ${
                        isActive
                          ? 'bg-violet-600/25 border border-violet-400/40 text-white'
                          : 'text-slate-300 hover:bg-white/[0.05]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (longPressTriggeredRef.current) {
                            longPressTriggeredRef.current = false;
                            return;
                          }
                          setActiveConvId(conv.id);
                        }}
                        className="flex-1 text-left truncate font-medium cursor-pointer"
                      >
                        {conv.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => openOrganizeModal(conv)}
                        aria-label={`Organizar conversación ${conv.title}`}
                        title="Organizar por asignatura"
                        className="opacity-50 group-hover:opacity-100 rounded p-1 text-slate-400 hover:text-teal-300 cursor-pointer"
                      >
                        <Tag className="w-3.5 h-3.5" />
                      </button>
                      {conversations.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void onDeleteConversation(conv.id)}
                          aria-label={`Eliminar conversación ${conv.title}`}
                          className="opacity-50 group-hover:opacity-100 rounded p-1 text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="flex-1 bachi-card rounded-2xl flex flex-col overflow-hidden min-h-0">
        {/* Chat Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bachi-brand-gradient flex items-center justify-center text-white shrink-0">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white leading-tight">BACHI AI</h1>
              <p className="text-xs text-slate-400">
                Asistente académico conectado a tu horario, notas y agenda
              </p>
            </div>
          </div>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {currentMessages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2.5 ${
                    isUser
                      ? 'bachi-active-nav text-white'
                      : 'bg-white/[0.05] border border-white/[0.08] text-slate-100'
                  }`}
                >
                  {msg.imageDataUrl && (
                    <img
                      src={msg.imageDataUrl}
                      alt="Imagen adjuntada por el estudiante"
                      className="max-h-60 w-auto rounded-xl border border-white/15 object-contain bg-black/30"
                    />
                  )}
                  {msg.content && <FormattedMessage text={msg.content} isUser={isUser} />}
                </div>

                {!isUser && msg.content.trim() && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={ttsLoadingId !== null && ttsLoadingId !== msg.id}
                      onClick={() => void handleToggleTts(msg)}
                      aria-label={
                        ttsPlayingId === msg.id
                          ? 'Detener audio de respuesta'
                          : 'Escuchar respuesta con voz suave'
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer disabled:opacity-50 ${
                        ttsPlayingId === msg.id
                          ? 'border-teal-400/50 bg-teal-500/20 text-teal-200'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      {ttsLoadingId === msg.id ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-300" aria-hidden="true" />
                          <span>Preparando voz...</span>
                        </>
                      ) : ttsPlayingId === msg.id ? (
                        <>
                          <Square className="w-3 h-3 fill-current text-teal-300" aria-hidden="true" />
                          <span>Detener audio</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
                          <span>Escuchar</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Mandatory Confirmation Card */}
                {msg.pendingAction && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: 0.04 }}
                    className="mt-2.5 w-full max-w-md rounded-2xl border border-violet-400/35 bg-[#121936] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-violet-200">
                        {msg.pendingAction.summary}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          msg.pendingAction.status === 'confirmed'
                            ? 'text-teal-300'
                            : msg.pendingAction.status === 'cancelled'
                              ? 'text-slate-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {msg.pendingAction.status === 'confirmed'
                          ? 'Guardado'
                          : msg.pendingAction.status === 'cancelled'
                            ? 'Cancelado'
                            : 'Pendiente de confirmar'}
                      </span>
                    </div>

                    <dl className="grid grid-cols-1 gap-1.5 text-xs border-t border-white/[0.08] pt-2.5">
                      {msg.pendingAction.details.map((d) => (
                        <div key={d.label} className="flex items-baseline justify-between gap-3">
                          <dt className="text-slate-400">{d.label}</dt>
                          <dd className="text-white font-medium text-right">{d.value}</dd>
                        </div>
                      ))}
                    </dl>

                    {msg.pendingAction.status === 'pending' && (
                      <div className="flex items-center gap-2.5 pt-1">
                        <button
                          type="button"
                          disabled={confirmingId === msg.id}
                          onClick={() => void handleConfirm(msg.id, 'confirm')}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bachi-active-nav px-3 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          {confirmingId === msg.id ? 'Guardando...' : 'Confirmar y guardar'}
                        </button>
                        <button
                          type="button"
                          disabled={confirmingId === msg.id}
                          onClick={() => void handleConfirm(msg.id, 'cancel')}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          Cancelar
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </motion.div>
            );
          })}

          {!currentMessages.some((m) => m.role === 'user') && !sending && (
            <div className="pt-1 flex flex-wrap gap-2">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <motion.button
                  key={prompt}
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => void handleSend(prompt)}
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 hover:border-violet-400/40 hover:bg-white/[0.08] transition cursor-pointer"
                >
                  {prompt}
                </motion.button>
              ))}
            </div>
          )}

          {sending && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2 text-xs text-slate-300 bg-white/[0.04] border border-white/[0.07] rounded-2xl px-4 py-3 w-fit"
            >
              <Loader2 className="w-4 h-4 animate-spin text-teal-300" aria-hidden="true" />
              <span>BACHI AI está pensando...</span>
            </motion.div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Notices & Errors */}
        {errorMsg && (
          <div className="mx-5 mb-2 rounded-xl border border-rose-400/30 bg-rose-950/60 px-3.5 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
        {voiceError && (
          <div className="mx-5 mb-2 rounded-xl border border-amber-400/30 bg-amber-950/60 px-3.5 py-2 text-xs text-amber-200">
            {voiceError}
          </div>
        )}
        {voiceNotice && !voiceError && !recording && !transcribing && (
          <div className="mx-5 mb-2 rounded-xl border border-teal-400/30 bg-teal-950/40 px-3.5 py-2 text-xs text-teal-200">
            {voiceNotice}
          </div>
        )}

        {/* Live Recording / Transcribing Bar */}
        <AnimatePresence>
          {(recording || transcribing) && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.16 }}
              className="mx-4 mb-2 rounded-2xl border border-violet-400/35 bg-[#121936] px-4 py-2.5 flex items-center justify-between gap-3"
            >
              {recording ? (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center gap-1 h-5" aria-hidden="true">
                      {waveLevels.map((lvl, idx) => (
                        <span
                          key={idx}
                          className="w-1 h-5 rounded-full bg-gradient-to-t from-violet-400 to-teal-300 transition-transform duration-75"
                          style={{ transform: `scaleY(${lvl})` }}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-medium text-white">
                      Escuchando... <span className="font-mono text-teal-300 tabular-nums">{formatSeconds(recordSeconds)}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => stopRecording(true)}
                      className="rounded-xl border border-white/15 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => stopRecording(false)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/85 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                      Transcribir
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2.5 text-xs text-teal-200">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-300" aria-hidden="true" />
                  <span>Transcribiendo tu voz en español...</span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pending Photo Attachment Preview */}
        <AnimatePresence>
          {pendingImage && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.16 }}
              className="mx-4 mb-2 rounded-2xl border border-violet-400/35 bg-[#121936] p-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={pendingImage.dataUrl}
                  alt="Vista previa de la foto"
                  className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-semibold text-white">Foto lista para analizar</div>
                  <div className="flex flex-wrap gap-1.5">
                    {!inputText.trim() && (
                      <>
                        <button
                          type="button"
                          onClick={() => setInputText('Explícame esto de forma clara y resumida')}
                          className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer"
                        >
                          Explícame esto
                        </button>
                        <button
                          type="button"
                          onClick={() => setInputText('Apunta los exámenes o entregas de esta foto')}
                          className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer"
                        >
                          Extraer fechas
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                aria-label="Quitar foto adjunta"
                className="rounded-xl p-1.5 text-slate-400 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Hidden Gallery/File Picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            void handleFilePicked(file);
            e.target.value = '';
          }}
        />

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-4 border-t border-white/[0.08] flex items-center gap-2 bg-black/20"
        >
          <button
            type="button"
            disabled={recording || transcribing}
            onClick={() => setCameraOpen(true)}
            aria-label="Hacer foto o subir imagen"
            title="Hacer foto con cámara o subir imagen"
            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border transition cursor-pointer disabled:opacity-50 ${
              pendingImage
                ? 'border-teal-400/60 bg-teal-500/20 text-teal-200'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={transcribing}
            onClick={toggleMicrophone}
            aria-label={recording ? 'Detener y transcribir audio' : 'Dictar mensaje por micrófono'}
            className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border transition cursor-pointer disabled:opacity-50 ${
              recording
                ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            {recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              recording
                ? 'Habla ahora... pulsa el botón rojo para transcribir'
                : transcribing
                  ? 'Transcribiendo audio...'
                  : pendingImage
                    ? 'Pregunta algo sobre tu foto (o pulsa Enviar)...'
                    : 'Ej. "El viernes tengo examen de Matemáticas del tema 4"'
            }
            aria-label="Mensaje para BACHI AI"
            className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-white/15 bg-[#0b1024] px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
          />

          <button
            type="submit"
            disabled={sending || transcribing || (!inputText.trim() && !pendingImage)}
            aria-label="Enviar mensaje"
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bachi-active-nav px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-45 transition cursor-pointer whitespace-nowrap"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </form>
      </section>

      {/* Camera Capture Modal */}
      <AnimatePresence>
        {cameraOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Cámara de BACHI AI"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setCameraOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-lg bachi-card rounded-3xl p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white">Cámara de BACHI AI</h2>
                  <p className="text-xs text-slate-400">
                    Fotografía apuntes, deberes, la pizarra o fechas de exámenes
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {!cameraError && (
                    <button
                      type="button"
                      onClick={() =>
                        setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                      }
                      aria-label="Cambiar entre cámara frontal y trasera"
                      className="rounded-xl border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCameraOpen(false)}
                    aria-label="Cerrar cámara"
                    className="rounded-xl p-2 text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#070a17] flex items-center justify-center">
                {cameraError ? (
                  <div className="p-6 text-center space-y-3 max-w-sm">
                    <Camera className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
                    <p className="text-xs text-amber-200 leading-relaxed">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-xl bachi-active-nav px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4" aria-hidden="true" />
                      Elegir foto desde archivo
                    </button>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    {cameraLoading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#070a17]/80 gap-2 text-xs text-slate-300">
                        <Loader2 className="w-4 h-4 animate-spin text-teal-300" aria-hidden="true" />
                        <span>Iniciando cámara...</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  Subir imagen
                </button>

                {!cameraError && (
                  <button
                    type="button"
                    disabled={cameraLoading}
                    onClick={handleCapturePhoto}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bachi-active-nav px-5 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    Hacer foto
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Organize Chat by Subject Modal (Long-press / Context menu / Tag button) */}
      <AnimatePresence>
        {organizingConv && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Organizar conversación"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setOrganizingConv(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-md bachi-card rounded-3xl p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-violet-500/20 border border-violet-400/35 flex items-center justify-center text-violet-200">
                    <FolderOpen className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white">Organizar chat</h2>
                    <p className="text-xs text-slate-400">
                      Elige una asignatura o tema para agrupar esta conversación
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOrganizingConv(null)}
                  aria-label="Cerrar organizar chat"
                  className="rounded-xl p-2 text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="org-chat-title" className="text-xs font-medium text-slate-300">
                  Nombre del chat
                </label>
                <input
                  id="org-chat-title"
                  type="text"
                  value={organizeTitleInput}
                  onChange={(e) => setOrganizeTitleInput(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0b1024] px-3.5 py-2 text-sm text-white focus:outline-none focus:border-violet-400"
                />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-300 block">
                  Asignatura o carpeta
                </span>
                <div className="flex flex-wrap gap-2">
                  {subjects.map((subj) => {
                    const selected =
                      (organizingConv.subjectName ?? '').toLowerCase() ===
                      subj.name.toLowerCase();
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        disabled={savingOrganize}
                        onClick={() =>
                          void handleSaveConversationFolder(
                            organizingConv,
                            subj.name,
                            organizeTitleInput
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                          selected
                            ? 'border-violet-400 bg-violet-500/25 text-white'
                            : 'border-white/10 bg-white/[0.04] text-slate-200 hover:border-white/25 hover:bg-white/[0.08]'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: subj.color }}
                          aria-hidden="true"
                        />
                        <span>{subj.name}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={savingOrganize}
                    onClick={() =>
                      void handleSaveConversationFolder(
                        organizingConv,
                        null,
                        organizeTitleInput
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                      !organizingConv.subjectName
                        ? 'border-teal-400/60 bg-teal-500/15 text-teal-200'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    General (sin carpeta)
                  </button>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSaveConversationFolder(
                    organizingConv,
                    customSubjectInput.trim() || null,
                    organizeTitleInput
                  );
                }}
                className="flex items-center gap-2 pt-1 border-t border-white/[0.08]"
              >
                <input
                  type="text"
                  value={customSubjectInput}
                  onChange={(e) => setCustomSubjectInput(e.target.value)}
                  placeholder="O escribe otra etiqueta (ej. Selectividad)..."
                  aria-label="Etiqueta personalizada"
                  className="flex-1 min-w-0 rounded-xl border border-white/15 bg-[#0b1024] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
                />
                <button
                  type="submit"
                  disabled={savingOrganize}
                  className="rounded-xl bachi-active-nav px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {savingOrganize ? 'Guardando...' : 'Guardar'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
