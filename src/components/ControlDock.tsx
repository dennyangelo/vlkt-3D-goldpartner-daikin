import {
  Camera,
  ChevronDown,
  ChevronUp,
  Code2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Waves,
} from 'lucide-react';
import type { AnimationMode, CameraPreset, SceneState, StageTheme } from '../types/scene';

interface ControlDockProps {
  state: SceneState;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onChangeState: (patch: Partial<SceneState>) => void;
  onResetCamera: () => void;
  onOpenEmbed: () => void;
  onCaptureSnapshot: () => void;
}

const MODE_OPTIONS: { id: AnimationMode; label: string }[] = [
  { id: 'seated', label: 'Seated Lion' },
  { id: 'lionFloat', label: 'Lion Float' },
  { id: 'turntable', label: '360° Showcase' },
];

const STAGE_OPTIONS: { id: StageTheme; label: string; swatch: string }[] = [
  { id: 'transparent', label: 'Transparent', swatch: 'transparent' },
  { id: 'obsidian', label: 'Obsidian', swatch: '#0A0B0E' },
  { id: 'midnight', label: 'Navy', swatch: '#08203E' },
  { id: 'alabaster', label: 'Light', swatch: '#EDF1F6' },
];

const CAMERA_OPTIONS: { id: CameraPreset; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'quarter', label: '3/4' },
  { id: 'lion', label: 'Lion' },
  { id: 'side', label: 'Depth' },
];

export function ControlDock({
  state,
  collapsed,
  onToggleCollapse,
  onChangeState,
  onResetCamera,
  onOpenEmbed,
  onCaptureSnapshot,
}: ControlDockProps) {
  const isLight = state.stage === 'alabaster';

  const surfaceCls = isLight
    ? 'bg-white/95 text-slate-900 border-slate-900/12 shadow-[0_12px_32px_rgba(15,23,42,0.12)]'
    : 'bg-[#12141B]/95 text-neutral-100 border-white/12 shadow-[0_16px_40px_rgba(0,0,0,0.55)]';

  const segmentBgCls = isLight ? 'bg-slate-100' : 'bg-[#0A0C10]';
  const dividerCls = isLight ? 'bg-slate-900/10' : 'bg-white/10';
  const inactiveTextCls = isLight
    ? 'text-slate-600 hover:text-slate-950'
    : 'text-neutral-400 hover:text-neutral-100';
  const activeTabCls = isLight
    ? 'bg-slate-900 text-white'
    : 'bg-[#E5B84B] text-[#111110] font-semibold';

  const toggleBtnCls = (active?: boolean) =>
    `inline-flex items-center justify-center h-9 px-2.5 rounded-lg text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B84B] ${
      active
        ? isLight
          ? 'bg-slate-900 text-white'
          : 'bg-[#E5B84B]/18 text-[#F8DD88] border border-[#E5B84B]/45'
        : isLight
          ? 'text-slate-700 hover:bg-slate-100 border border-transparent'
          : 'text-neutral-300 hover:bg-white/8 border border-transparent'
    }`;

  return (
    <div
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none max-w-[96vw]"
      style={{
        transform: `translateX(-50%) translateY(${collapsed ? 'calc(100% - 22px)' : '0px'})`,
        transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* Attached Collapse / Expand Drawer Tab */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className={`pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg rounded-b-md border text-[11px] font-medium tracking-wide transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5B84B] ${surfaceCls}`}
        aria-expanded={!collapsed}
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Main Horizontal Control Dock (no backdrop-filter over WebGL) */}
      <div
        className={`pointer-events-auto rounded-2xl border px-3 py-2.5 flex flex-wrap items-center justify-center gap-2.5 ${surfaceCls}`}
      >
        {/* Animation Mode Selector */}
        <div
          className={`flex items-center gap-0.5 p-1 rounded-xl ${segmentBgCls}`}
          role="group"
          aria-label="Animation mode"
        >
          {MODE_OPTIONS.map((opt) => {
            const active = state.mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeState({ mode: opt.id })}
                className={`px-3 py-1.5 rounded-lg text-xs transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5B84B] ${
                  active ? activeTabCls : inactiveTextCls
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className={`hidden lg:block w-px h-6 ${dividerCls}`} aria-hidden="true" />

        {/* Stage Background Swatches */}
        <div
          className="flex items-center gap-1.5"
          role="group"
          aria-label="Stage background"
        >
          {STAGE_OPTIONS.map((opt) => {
            const active = state.stage === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeState({ stage: opt.id })}
                title={`${opt.label} background`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer border focus-visible:outline-2 focus-visible:outline-[#E5B84B] ${
                  active
                    ? isLight
                      ? 'border-slate-900 bg-slate-900/5 text-slate-950 font-medium'
                      : 'border-[#E5B84B]/80 bg-[#E5B84B]/12 text-[#F5D985] font-medium'
                    : isLight
                      ? 'border-transparent text-slate-600 hover:bg-slate-100'
                      : 'border-transparent text-neutral-400 hover:bg-white/6 hover:text-neutral-200'
                }`}
              >
                <span
                  className={`w-3 h-3 rounded-full border shrink-0 ${
                    opt.id === 'transparent'
                      ? 'checkerboard-stage border-neutral-500'
                      : isLight
                        ? 'border-slate-900/25'
                        : 'border-white/25'
                  }`}
                  style={
                    opt.id !== 'transparent' ? { backgroundColor: opt.swatch } : undefined
                  }
                  aria-hidden="true"
                />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className={`hidden xl:block w-px h-6 ${dividerCls}`} aria-hidden="true" />

        {/* Camera Angle Presets */}
        <div
          className={`hidden md:flex items-center gap-0.5 p-1 rounded-xl ${segmentBgCls}`}
          role="group"
          aria-label="Camera angle"
        >
          {CAMERA_OPTIONS.map((opt) => {
            const active = state.cameraPreset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeState({ cameraPreset: opt.id })}
                className={`px-2.5 py-1.5 rounded-lg text-xs transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5B84B] ${
                  active
                    ? isLight
                      ? 'bg-white text-slate-950 font-medium shadow-xs'
                      : 'bg-white/14 text-white font-medium'
                    : inactiveTextCls
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className={`hidden sm:block w-px h-6 ${dividerCls}`} aria-hidden="true" />

        {/* Playback, Glints, Mane Motion & Export */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeState({ isPlaying: !state.isPlaying })}
            className={toggleBtnCls(false)}
            aria-label={state.isPlaying ? 'Pause animation' : 'Play animation'}
            title={state.isPlaying ? 'Pause' : 'Play'}
          >
            {state.isPlaying ? (
              <Pause className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeState({ glintsEnabled: !state.glintsEnabled })}
            className={toggleBtnCls(state.glintsEnabled)}
            aria-pressed={state.glintsEnabled}
            title="Toggle gold sparkles & glints"
          >
            <Sparkles className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            <span>Glints</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeState({ maneMotion: !state.maneMotion })}
            className={toggleBtnCls(state.maneMotion)}
            aria-pressed={state.maneMotion}
            title="Toggle subtle lion mane motion"
          >
            <Waves className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
            <span>Mane</span>
          </button>

          <button
            type="button"
            onClick={onResetCamera}
            className={toggleBtnCls(false)}
            aria-label="Reset camera view"
            title="Reset camera view"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onCaptureSnapshot}
            className={toggleBtnCls(false)}
            aria-label="Save PNG snapshot"
            title="Save PNG snapshot"
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenEmbed}
            className="ml-1 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold bg-[#E5B84B] text-[#111110] hover:bg-[#F0C863] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B84B]"
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Website Code</span>
          </button>
        </div>
      </div>
    </div>
  );
}
