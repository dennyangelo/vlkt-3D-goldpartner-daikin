import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlDock } from './components/ControlDock';
import { EmbedModal } from './components/EmbedModal';
import { PartnerSceneController } from './three/PartnerSceneController';
import { DEFAULT_SCENE_STATE, type SceneState } from './types/scene';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<PartnerSceneController | null>(null);

  const [sceneState, setSceneState] = useState<SceneState>(DEFAULT_SCENE_STATE);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [embedOpen, setEmbedOpen] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [snapshotToast, setSnapshotToast] = useState<string | null>(null);

  // Initialize WebGL Three.js scene once in isolated container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    try {
      const controller = new PartnerSceneController(
        container,
        DEFAULT_SCENE_STATE,
        (lost) => setWebglUnavailable(lost),
      );
      controllerRef.current = controller;
      return () => {
        controller.dispose();
        controllerRef.current = null;
      };
    } catch {
      setWebglUnavailable(true);
    }
  }, []);

  // Keyboard shortcut: H toggles HUD dock cleanly for Zen/Cinema inspection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === ' ' && !embedOpen) {
        e.preventDefault();
        setSceneState((prev) => {
          const next = { ...prev, isPlaying: !prev.isPlaying };
          controllerRef.current?.updateState({ isPlaying: next.isPlaying });
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [embedOpen]);

  const handleStateChange = useCallback((patch: Partial<SceneState>) => {
    setSceneState((prev) => {
      const next = { ...prev, ...patch };
      controllerRef.current?.updateState(patch);
      return next;
    });
  }, []);

  const handleResetCamera = useCallback(() => {
    setSceneState((prev) => ({ ...prev, cameraPreset: 'front' }));
    controllerRef.current?.resetCamera();
  }, []);

  const handleCaptureSnapshot = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    const dataUrl = controller.captureSnapshot();
    const link = document.createElement('a');
    link.download = `daikin-gold-partner-3d-${sceneState.stage}.png`;
    link.href = dataUrl;
    link.click();

    setSnapshotToast('PNG frame exported');
    window.setTimeout(() => setSnapshotToast(null), 2400);
  }, [sceneState.stage]);

  const isLight = sceneState.stage === 'alabaster';
  const isTransparent = sceneState.stage === 'transparent';

  return (
    <main
      className={`relative w-screen h-screen overflow-hidden select-none ${
        isTransparent
          ? 'checkerboard-stage'
          : isLight
            ? 'bg-[#EDF1F6]'
            : sceneState.stage === 'midnight'
              ? 'bg-[#061220]'
              : 'bg-[#0B0C10]'
      }`}
    >
      {/* Isolated Full-Viewport WebGL Mount */}
      <div
        ref={canvasMountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D Official Gold Partner Daikin Airconditioning emblem"
      />

      {/* Graceful Static 2D Fallback if WebGL is Unavailable */}
      {webglUnavailable && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-8 bg-[#0A0B0E] text-center">
          <img
            src="/assets/aistudio/image_c09efddf.png"
            alt="Official Gold Partner Daikin Emblem"
            referrerPolicy="no-referrer"
            className="w-full max-w-md rounded-xl object-contain"
          />
          <p className="mt-4 text-sm text-neutral-400">
            WebGL rendering is paused or unavailable in this browser context.
          </p>
        </div>
      )}

      {/* Minimal Top-Left Semantic Brand Title (Zero Pills, Zero Pulsing Dots) */}
      <header className="pointer-events-none fixed top-5 left-6 z-10 flex flex-col gap-0.5">
        <h1
          className={`font-display text-base sm:text-lg font-semibold tracking-tight whitespace-nowrap ${
            isLight ? 'text-slate-900' : 'text-neutral-100'
          }`}
        >
          Official Gold Partner
        </h1>
        <div
          className={`flex items-center gap-2 text-xs whitespace-nowrap ${
            isLight ? 'text-slate-600' : 'text-neutral-400'
          }`}
        >
          <span className={isLight ? 'text-[#0284C7] font-medium' : 'text-[#38BDF8] font-medium'}>
            Daikin Airconditioning
          </span>
          <span aria-hidden="true">·</span>
          <span>Interactive 3D Emblem</span>
        </div>
      </header>

      {/* Subtle Top-Right Interaction Guide */}
      {!dockCollapsed && (
        <div
          className={`pointer-events-none hidden md:flex fixed top-6 right-6 z-10 items-center gap-2 text-xs ${
            isLight ? 'text-slate-500' : 'text-neutral-500'
          }`}
        >
          <span>Drag to orbit</span>
          <span aria-hidden="true">·</span>
          <span>Scroll to zoom</span>
          <span aria-hidden="true">·</span>
          <span>Press H for cinema view</span>
        </div>
      )}

      {/* Subtle Transient Snapshot Confirmation */}
      {snapshotToast && (
        <div
          role="status"
          className="fixed top-6 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-[#141720] border border-[#E5B84B]/40 text-xs font-medium text-[#F5D985] shadow-lg"
        >
          {snapshotToast}
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        state={sceneState}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        onChangeState={handleStateChange}
        onResetCamera={handleResetCamera}
        onOpenEmbed={() => setEmbedOpen(true)}
        onCaptureSnapshot={handleCaptureSnapshot}
      />

      {/* Website TypeScript Embed & PNG Export Modal */}
      <EmbedModal
        open={embedOpen}
        mode={sceneState.mode}
        stage={sceneState.stage}
        onClose={() => setEmbedOpen(false)}
        onDownloadPng={handleCaptureSnapshot}
      />
    </main>
  );
}
