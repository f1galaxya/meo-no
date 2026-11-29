import { useEffect, useRef, useState, type CSSProperties } from 'react';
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
}: {
  vfx: FullScreenVfxEvent | null;
  intensity: VfxIntensityMode;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [vfx?.id, vfx?.cardType]);

  const effectiveIntensity: VfxIntensityMode = reducedMotion && intensity === 'explosive' ? 'compact' : intensity;

  useEffect(() => {
    if (!vfx || vfx.mode !== 'impact' || effectiveIntensity !== 'explosive') {
      return undefined;
    }
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    return mountCardVfxCanvas(canvas, vfx);
  }, [vfx, effectiveIntensity]);

  if (!vfx || effectiveIntensity === 'off') {
    return null;
  }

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
          {!imgError ? (
            <img className="fsvfx-cast-art" src={vfx.artUrl} alt="" onError={() => setImgError(true)} />
          ) : (
            <div className="fsvfx-cast-art-fallback">{vfx.roleIcon}</div>
          )}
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
  if (effectiveIntensity === 'compact') {
    return (
      <div
        key={`compact-${vfx.id}`}
        className="fsvfx-root fsvfx-compact-wrap"
        style={styleVars}
        aria-hidden="true"
      >
        <div className={`fsvfx-compact-card tier-${vfx.tier}`}>
          {!imgError ? (
            <img className="fsvfx-compact-art" src={vfx.artUrl} alt="" onError={() => setImgError(true)} />
          ) : (
            <div className="fsvfx-compact-art-fallback">{vfx.roleIcon}</div>
          )}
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

  // Full-Screen Explosive VFX Mode (3 Tiers)
  return (
    <div
      key={`exp-${vfx.id}`}
      className={`fsvfx-root fsvfx-explosive tier-${vfx.tier} ${vfx.hasCenterStage ? 'has-center-stage' : ''} ${vfx.variant === 'blockingPalm' ? 'is-blocking-palm' : ''}`}
      style={styleVars}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="fsvfx-canvas" />

      {vfx.tier >= 2 && <div className="fsvfx-vignette" />}
      {vfx.hitStopFlash && <div className="fsvfx-flash" />}

      {vfx.tier === 3 && (
        <>
          <div className="fsvfx-letterbox top" />
          <div className="fsvfx-letterbox bottom" />
          <div className="fsvfx-cutin-strip">
            {!imgError && <img className="fsvfx-cutin-bg" src={vfx.artUrl} alt="" />}
            <div className="fsvfx-cutin-sheen" />
          </div>
        </>
      )}

      <div className="fsvfx-stage">
        <div className="fsvfx-card-frame">
          <div className="fsvfx-card-halo" />
          {!imgError ? (
            <img
              className="fsvfx-card-art"
              src={vfx.artUrl}
              alt=""
              onError={() => setImgError(true)}
            />
          ) : (
            <div className="fsvfx-card-art-fallback">{vfx.roleIcon}</div>
          )}
          <div className="fsvfx-card-sheen" />
        </div>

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
          <p className="fsvfx-desc">{vfx.shortDesc}</p>
        </div>

        <div className="fsvfx-stamp">{vfx.stampText}</div>
      </div>
    </div>
  );
}
