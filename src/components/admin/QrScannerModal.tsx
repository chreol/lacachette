"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, Upload, X } from "lucide-react";

interface QrScannerModalProps {
  title?: string;
  onScan: (decoded: string) => void;
  onClose: () => void;
}

export default function QrScannerModal({
  title = "Scanner la carte QR Fidélité",
  onScan,
  onClose,
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    let active = true;
    let rafId = 0;
    let stream: MediaStream | null = null;

    const stopStream = () => {
      if (stream) {
        for (const track of stream.getTracks()) track.stop();
        stream = null;
      }
    };

    const tick = () => {
      if (!active) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w > 0 && h > 0) {
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const imageData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imageData.data, w, h, { inversionAttempts: "dontInvert" });
            if (code?.data) {
              active = false;
              stopStream();
              onScanRef.current(code.data);
              return;
            }
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Caméra non prise en charge par ce navigateur.");
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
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
        rafId = requestAnimationFrame(tick);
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
      cancelAnimationFrame(rafId);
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
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const code = jsQR(imageData.data, img.width, img.height);
        if (code?.data) {
          onScanRef.current(code.data);
        } else {
          setCameraError("Aucun QR Code détecté dans cette image.");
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
          <video ref={videoRef} className="w-full h-full object-cover" muted />
          <canvas ref={canvasRef} className="hidden" />
          {/* Cadre viseur */}
          {!cameraError && (
            <div className="pointer-events-none absolute inset-12 border-2 border-[#C59A4A]/80 rounded-2xl shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
          )}
          {starting && !cameraError && (
            <p className="absolute text-xs text-[#E8D8B8]/70 bg-black/60 px-3 py-1.5 rounded-lg">
              Activation de la caméra…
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
