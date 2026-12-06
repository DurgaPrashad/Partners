"use client";

import { useEffect, useRef } from "react";
import SignaturePad from "signature_pad";

interface Props {
  /** Called with a PNG data URL, or null when the pad is empty. */
  onChange: (dataUrl: string | null) => void;
}

/** Finger / mouse signature pad. Ink is dark navy on a transparent background. */
export function SignatureCanvas({ onChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const pad = new SignaturePad(canvas, {
      penColor: "#1B2F6B",
      minWidth: 0.9,
      maxWidth: 2.6,
      backgroundColor: "rgba(0,0,0,0)",
    });
    padRef.current = pad;

    const emit = () => onChangeRef.current(pad.isEmpty() ? null : trimmedPng(canvas));
    pad.addEventListener("endStroke", emit);

    // Keep the drawing sharp on high-DPI screens and when the layout width changes.
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const data = pad.toData();
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      canvas.getContext("2d")!.scale(ratio, ratio);
      pad.clear();
      pad.fromData(data);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    return () => {
      ro.disconnect();
      pad.removeEventListener("endStroke", emit);
      pad.off();
    };
  }, []);

  const clear = () => {
    padRef.current?.clear();
    onChange(null);
  };

  return (
    <div>
      <div className="relative overflow-hidden rounded-xl bg-[#FBFBFD]">
        <canvas
          ref={canvasRef}
          className="block h-44 w-full touch-none"
          role="img"
          aria-label="Signature area. Draw your signature with your finger or mouse."
        />
        <div className="pointer-events-none absolute right-5 bottom-10 left-5 border-b border-dashed border-[#9AA3B5]" />
        <span className="pointer-events-none absolute bottom-3 left-5 text-[11px] text-[#9AA3B5]">Sign above the line</span>
      </div>
      <div className="mt-2 flex justify-end">
        <button type="button" onClick={clear} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-link hover:underline">
          Clear
        </button>
      </div>
    </div>
  );
}

/** Crop transparent margins so the signature sits nicely in the PDF. */
function trimmedPng(canvas: HTMLCanvasElement): string {
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return canvas.toDataURL("image/png");
  const pad = 12;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const out = document.createElement("canvas");
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext("2d")!.drawImage(canvas, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}
