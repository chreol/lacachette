"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, Upload, X } from "lucide-react";

interface QrScannerModalProps {
  title?: string;
  onScan: (decoded: string) => void;
  onClose: () => void;
}

type BarcodeDetectorLike = {
  detect(source: CanvasImageSource): Promise<{ rawValue?: string }[]>;
};

function decodeCanvasWithJsQr(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
): string | null {
  const { width, height } = canvas;
  if (width <= 0 || height <= 0) return null;

  const imageData = ctx.getImageData(0, 0, width, height);
  // attemptBoth est indispensable pour lire les QR codes clairs/or sur fond sombre (La Cachette)
  const direct = jsQR(imageData.data, width, height, {
    inversionAttempts: "attemptBoth",
  });
  if (direct?.data) return direct.data;

  // Deuxième passe : niveaux de gris + fort contraste (utile pour les QR or #C59A4A sur fond #171310)
  const data = imageData.data;
  const boosted = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const v = lum > 100 ? 255 : 0;
    boosted[i] = v;
    boosted[i + 1] = v;
    boosted[i + 2] = v;
    boosted[i + 3] = 255;
  }
  const highContrast = jsQR(boosted, width, height, {
    inversionAttempts: "attemptBoth",
  });
  return highContrast?.data ?? null;
}

export default function QrScannerModal({
  title = "Scanner la carte QR Fidélité",
  onScan,
  onClose,
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [statusText, setStatusText] = useState("Activation de la caméra…");
  const [starting, setStarting] = useState(true);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let active = true;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let stream: MediaStream | null = null;
    let detector: BarcodeDetectorLike | null = null;

    if (typeof window !== "undefined" && "BarcodeDetector" in window) {
      try {
        const Ctor = (
          window as unknown as {
            BarcodeDetector: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
          }
        ).BarcodeDetector;
        detector = new Ctor({ formats: ["qr_code"] });
      } catch {
        detector = null;
      }
    }

    const stopStream = () => {
      if (stream) {
        for (const track of stream.getTracks()) track.stop();
        stream = null;
      }
    };

    const scheduleNext = () => {
      if (!active) return;
      timerId = setTimeout(() => {
        void scanFrame();
      }, 180);
    };

    const scanFrame = async () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= video.HAVE_CURRENT_DATA) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (vw > 0 && vh > 0) {
          // Redimensionner à max 720px pour accélérer le décodage mobile
          const scale = Math.min(1, 720 / Math.max(vw, vh));
          const w = Math.max(1, Math.round(vw * scale));
          const h = Math.max(1, Math.round(vh * scale));
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);

            // 1. Essai natif BarcodeDetector (ultra rapide sur Chrome/Android)
            if (detector) {
              try {
                const found = await detector.detect(canvas);
                const val = found.find((f) => typeof f.rawValue === "string" && f.rawValue)?.rawValue;
                if (val && active) {
                  active = false;
                  stopStream();
                  onScanRef.current(val);
                  return;
                }
              } catch {
                // fallback jsQR
              }
            }

            // 2. Fallback universel jsQR (attemptBoth + passe fort contraste)
            const decoded = decodeCanvasWithJsQr(canvas, ctx);
            if (decoded && active) {
              active = false;
              stopStream();
              onScanRef.current(decoded);
              return;
            }
          }
        }
      }
      scheduleNext();
    };

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Caméra non prise en charge par ce navigateur.");
        }
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
            audio: false,
          });
        } catch {
          // Fallback caméra par défaut (ex: webcam PC)
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        if (!active) {
          stopStream();
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.setAttribute("playsinline", "true");
          await video.play();
        }
        setStarting(false);
        setStatusText("Placez le QR Code dans le cadre…");
        scheduleNext();
      } catch (err) {
        if (!active) return;
        setStarting(false);
        setCameraError(
          err instanceof Error
            ? `Accès caméra impossible : ${err.message}`
            : "Accès caméra refusé ou indisponible.",
        );
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (timerId) clearTimeout(timerId);
      stopStream();
    };
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current ?? document.createElement("canvas");
        const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const decoded = decodeCanvasWithJsQr(canvas, ctx);
        if (decoded) {
          onScanRef.current(decoded);
        } else {
          setCameraError(
            "Aucun QR Code détecté dans cette image. Essayez une capture plus nette et cadrée.",
          );
        }
      };
      if (typeof reader.result === "string") img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#1a1614] border border-[#C59A4A]/50 rounded-3xl p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-[family-name:var(--font-playfair)] text-lg text-[#C59A4A] flex items-center gap-2">
            <Camera className="w-5 h-5" /> {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le scanner QR"
            className="p-1.5 rounded-xl bg-[#0F0D0A] border border-[#4A2C20] text-[#E8D8B8]/70 hover:text-[#E8D8B8]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative rounded-2xl overflow-hidden bg-[#0F0D0A] border border-[#4A2C20]/70 aspect-square flex items-center justify-center">
          <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
          <canvas ref={canvasRef} className="hidden" />
          {!cameraError && (
            <div className="pointer-events-none absolute inset-10 border-2 border-[#C59A4A]/85 rounded-2xl shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
          )}
          {!cameraError && (
            <p className="absolute bottom-3 text-[11px] text-[#E8D8B8]/90 bg-black/65 px-3 py-1 rounded-full">
              {starting ? "Activation de la caméra…" : statusText}
            </p>
          )}
          {cameraError && (
            <p className="p-4 text-center text-xs text-amber-300">{cameraError}</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <label className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#0F0D0A] border border-[#C59A4A]/35 text-xs font-semibold text-[#C59A4A] hover:bg-[#C59A4A]/15 cursor-pointer">
            <Upload className="w-4 h-4" />
            Importer une photo du QR
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl bg-[#4A2C20]/50 text-xs font-semibold text-[#E8D8B8]"
          >
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}
