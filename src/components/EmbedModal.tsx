import { Check, Copy, Download, X } from 'lucide-react';
import { useState } from 'react';
import type { AnimationMode, StageTheme } from '../types/scene';

interface EmbedModalProps {
  open: boolean;
  mode: AnimationMode;
  stage: StageTheme;
  onClose: () => void;
  onDownloadPng: () => void;
}

export function EmbedModal({
  open,
  mode,
  stage,
  onClose,
  onDownloadPng,
}: EmbedModalProps) {
  const [embedMode, setEmbedMode] = useState<AnimationMode>(mode);
  const [embedStage, setEmbedStage] = useState<StageTheme>(
    stage === 'obsidian' ? 'transparent' : stage,
  );
  const [heightPx, setHeightPx] = useState<number>(540);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const snippet = `import { useEffect, useRef } from 'react';
import { PartnerSceneController } from './three/PartnerSceneController';

export function DaikinGoldPartnerHero() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const controller = new PartnerSceneController(el, {
      mode: '${embedMode}',
      stage: '${embedStage}',
      isPlaying: true,
      glintsEnabled: true,
      maneMotion: true,
      cameraPreset: 'front',
    });

    return () => controller.dispose();
  }, []);

  return (
    <div
      ref={mountRef}
      style={{ width: '100%', height: '${heightPx}px' }}
      aria-label="Official Gold Partner Daikin 3D Emblem"
    />
  );
}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted frame fallback
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="embed-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#13161E] border border-white/12 text-neutral-100 shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2
              id="embed-modal-title"
              className="font-display text-lg font-semibold tracking-tight text-white"
            >
              Website Integration & Export
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Drop the TypeScript Three.js component directly into your site or export a transparent PNG frame.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-neutral-300">Default Animation</span>
              <select
                value={embedMode}
                onChange={(e) => setEmbedMode(e.target.value as AnimationMode)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0D12] border border-white/12 text-xs text-neutral-100 focus:outline-none focus:border-[#E5B84B]"
              >
                <option value="seated">Seated Lion (On Gold Line)</option>
                <option value="lionFloat">Lion Float (Hovering)</option>
                <option value="turntable">360° Showcase</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-neutral-300">Canvas Background</span>
              <select
                value={embedStage}
                onChange={(e) => setEmbedStage(e.target.value as StageTheme)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0D12] border border-white/12 text-xs text-neutral-100 focus:outline-none focus:border-[#E5B84B]"
              >
                <option value="transparent">Transparent (Overlay)</option>
                <option value="obsidian">Obsidian Dark</option>
                <option value="midnight">Daikin Navy</option>
                <option value="alabaster">Alabaster Light</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-neutral-300">
                Container Height ({heightPx}px)
              </span>
              <input
                type="range"
                min={320}
                max={760}
                step={20}
                value={heightPx}
                onChange={(e) => setHeightPx(Number(e.target.value))}
                className="w-full accent-[#E5B84B] mt-2 cursor-pointer"
              />
            </label>
          </div>

          <div className="rounded-xl bg-[#0A0C10] border border-white/10 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/8 text-xs text-neutral-400">
              <span>DaikinGoldPartnerHero.tsx</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/14 text-neutral-100 font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#E5B84B]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy TypeScript</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 text-[12px] leading-relaxed font-mono-code text-neutral-200 overflow-x-auto max-h-64">
              <code>{snippet}</code>
            </pre>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-neutral-400">
              Tip: Select <strong className="text-neutral-200">Alpha</strong> in the dock before exporting to save a transparent PNG cutout.
            </p>
            <button
              type="button"
              onClick={onDownloadPng}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#E5B84B] text-[#111110] hover:bg-[#F0C863] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Current PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
