import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { mountCardVfxCanvas } from './cardVfxCanvas.ts';
import type { FullScreenVfxEvent, VfxIntensityMode } from './cardVfxSpecs.ts';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  return reduced;
}

export function FullscreenCardVfx({
  vfx,
  intensity,
  playfieldRef,
  handDockRef,
}: {
  vfx: FullScreenVfxEvent | null;
  intensity: VfxIntensityMode;
  playfieldRef?: RefObject<HTMLElement | null>;
  handDockRef?: RefObject<HTMLElement | null>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  const effectiveIntensity: VfxIntensityMode = reducedMotion && intensity === 'explosive' ? 'compact' : intensity;
  const showCanvas = vfx?.mode === 'impact' && effectiveIntensity === 'explosive';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !vfx || !showCanvas) return undefined;
    return mountCardVfxCanvas(canvas, vfx, {
      playfield: playfieldRef?.current,
      handDock: handDockRef?.current,
    });
  }, [vfx, showCanvas, playfieldRef, handDockRef]);

  return (
    <>
      <div className="fsvfx-root" hidden={!showCanvas} aria-hidden="true">
        <canvas ref={canvasRef} className="fsvfx-canvas" />
      </div>
      {vfx && effectiveIntensity !== 'off' && <CardVfxOverlay vfx={vfx} intensity={effectiveIntensity} />}
    </>
  );
}

function CardVfxOverlay({
  vfx,
  intensity,
}: {
  vfx: FullScreenVfxEvent;
  intensity: Exclude<VfxIntensityMode, 'off'>;
}) {
  const targetLine =
    vfx.targetNames.length > 0 ? `➜ ${vfx.targetNames.join(', ')}` : '';
  const styleVars = {
    '--fsvfx-accent': vfx.accentCss,
    '--fsvfx-duration': `${vfx.durationMs}ms`,
  } as CSSProperties;

  // Compact Cast Cut-In shown cleanly at upper area while waiting for 5s Nope window
  if (vfx.mode === 'cast') {
    return (
      <div
        key={`cast-${vfx.id}`}
        className="fsvfx-root fsvfx-cast-wrap"
        style={styleVars}
        aria-hidden="true"
      >
        <div className="fsvfx-cast-banner">
          <div className="fsvfx-cast-copy">
            <div className="fsvfx-cast-kicker">
              <span className="fsvfx-role-pill">
                {vfx.roleIcon} {vfx.roleLabel}
              </span>
              <span className="fsvfx-cast-actor">
                <strong>{vfx.actorName}</strong> {targetLine}
              </span>
            </div>
            <div className="fsvfx-cast-title">{vfx.cardTitle}</div>
            <div className="fsvfx-cast-desc">{vfx.shortDesc}</div>
          </div>
          <div className="fsvfx-cast-pulse">⏳ CHỜ KHÔNG!</div>
        </div>
      </div>
    );
  }

  // Compact impact banner mode (for users choosing "Gọn nhẹ" or reduced-motion)
  if (intensity === 'compact') {
    return (
      <div
        key={`compact-${vfx.id}`}
        className="fsvfx-root fsvfx-compact-wrap"
        style={styleVars}
        aria-hidden="true"
      >
        <div className={`fsvfx-compact-card tier-${vfx.tier}`}>
          <div className="fsvfx-compact-body">
            <div className="fsvfx-compact-meta">
              <span className="fsvfx-role-pill">
                {vfx.roleIcon} {vfx.roleLabel}
              </span>
              <span className="fsvfx-compact-actor">
                {vfx.actorName} {targetLine}
              </span>
            </div>
            <div className="fsvfx-compact-title">{vfx.cardTitle}</div>
            <div className="fsvfx-compact-desc">{vfx.shortDesc}</div>
          </div>
          <div className="fsvfx-compact-stamp">{vfx.stampText}</div>
        </div>
      </div>
    );
  }

  // Pure Full-Screen Explosive VFX Mode (no card artwork overlay obstructing center canvas VFX)
  return (
    <div
      key={`exp-${vfx.id}`}
      className={`fsvfx-root fsvfx-explosive tier-${vfx.tier}`}
      style={styleVars}
      aria-hidden="true"
    >
      {vfx.tier === 3 && (
        <>
          <div className="fsvfx-letterbox top" />
          <div className="fsvfx-letterbox bottom" />
        </>
      )}

      <div className="fsvfx-stage">
        <div className="fsvfx-hud">
          <div className="fsvfx-meta-row">
            <span className="fsvfx-role-pill">
              {vfx.roleIcon} {vfx.roleLabel}
            </span>
            <span className="fsvfx-actor-pill">
              <strong>{vfx.actorName}</strong> {targetLine}
            </span>
          </div>
          <h2 className="fsvfx-title">{vfx.cardTitle}</h2>
        </div>

        <div className="fsvfx-stamp">{vfx.stampText}</div>
      </div>
    </div>
  );
}
