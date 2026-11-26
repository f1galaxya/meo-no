import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { instantiateWuxiaCat, loadWuxiaCatAsset, type WuxiaCatInstance } from './stage3d/wuxiaCatLoader.ts';
import type { CatOutfitId } from '../shared/types.ts';

export const OUTFITS: { id: CatOutfitId; name: string; detail: string; color: string }[] = [
  { id: 'default', name: 'Võ Lâm', detail: 'Khăn choàng thanh nhã', color: '#d6a559' },
  { id: 'yone', name: 'Yone', detail: 'Hoa Linh · song kiếm', color: '#a78bfa' },
  { id: 'irelia', name: 'Irelia', detail: 'Hoa Linh · 6 phi kiếm', color: '#38d8f0' },
  { id: 'master-yi', name: 'Master Yi', detail: 'Kiếm Tiên · đạo bào', color: '#818cf8' },
  { id: 'xayah', name: 'Xayah', detail: 'Phượng Hoàng · cánh vàng', color: '#f43f5e' },
  { id: 'yasuo', name: 'Yasuo', detail: 'Chân Long · giáp rồng', color: '#34d399' },
];

function OutfitPreview({ outfit }: { outfit: CatOutfitId }) {
  const mount = useRef<HTMLDivElement>(null);
  const instance = useRef<WuxiaCatInstance | null>(null);
  const selected = useRef(outfit);
  const [angle, setAngle] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const facing = useRef(0);
  useEffect(() => {
    selected.current = outfit;
    instance.current?.setOutfit(outfit);
  }, [outfit]);
  useEffect(() => { facing.current = angle; }, [angle]);
  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, .01, 20);
    camera.position.set(0, 1.03, 3.9);
    camera.lookAt(0, .79, 0);
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true }); } catch { setFailed(true); setLoading(false); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setClearColor(0x171321, 0);
    host.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xd7ddff, 0x252132, 1.3));
    const key = new THREE.DirectionalLight(0xffe9d6, 2.6);
    key.position.set(-2, 3, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(0xaca2ff, 3);
    rim.position.set(2, 2, -2); scene.add(rim);
    const fill = new THREE.DirectionalLight(0xa6cde2, .85);
    fill.position.set(3, 1, 2); scene.add(fill);
    const platformGeometry = new THREE.CylinderGeometry(.61, .66, .08, 64);
    const platformMaterial = new THREE.MeshStandardMaterial({ color: 0x302a3c, metalness: .45, roughness: .38 });
    const platform = new THREE.Mesh(platformGeometry, platformMaterial);
    platform.position.y = -.04; scene.add(platform);
    const ringGeometry = new THREE.TorusGeometry(.61, .008, 8, 64);
    const ringMaterial = new THREE.MeshStandardMaterial({ color: 0xcfaa6e, metalness: .75, roughness: .32 });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = Math.PI / 2; ring.position.y = .002; scene.add(ring);
    let alive = true;
    void loadWuxiaCatAsset().then((asset) => {
      if (!alive) return;
      setLoading(false);
      if (!asset) { setFailed(true); return; }
      const model = instantiateWuxiaCat(asset, { seatIndex: 0, targetHeight: 1.55, groundY: .02 });
      instance.current = model;
      model.setOutfit(selected.current);
      scene.add(model.group);
    });
    const resize = () => {
      const width = Math.max(host.clientWidth, 160);
      const height = host.clientHeight || 420;
      camera.aspect = width / height;
      camera.zoom = Math.min(1, camera.aspect / .85);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    const observer = new ResizeObserver(resize); observer.observe(host); resize();
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let previous = performance.now();
    const draw = (time: number) => {
      const dt = Math.min((time - previous) / 1000, .08); previous = time;
      const model = instance.current;
      if (model) {
        model.group.rotation.y = facing.current;
        model.update(dt, 0, 0, 0, media.matches);
      }
      renderer.render(scene, camera); frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      alive = false; observer.disconnect(); cancelAnimationFrame(frame);
      instance.current?.dispose(); instance.current = null;
      platformGeometry.dispose(); platformMaterial.dispose(); ringGeometry.dispose(); ringMaterial.dispose();
      renderer.dispose(); renderer.domElement.remove();
    };
  }, []);
  return <div className="wardrobe-studio">
    <div className="wardrobe-viewport">
      <div ref={mount} className="wardrobe-preview" aria-label="Xem trước mèo và trang phục 3D" />
      {(loading || failed) && <p role="status" className="wardrobe-load-status">{failed ? 'Chưa tải được mẫu mèo. Hãy mở lại Trang phục.' : 'Đang tải mẫu mèo…'}</p>}
    </div>
    <div className="wardrobe-view-controls" aria-label="Góc xem trang phục">
      {[{ label: 'Mặt trước', value: 0 }, { label: 'Nghiêng', value: .7 }, { label: 'Mặt sau', value: Math.PI }].map((view) => <button type="button" key={view.label} className={`btn btn-sm ${angle === view.value ? 'btn-primary' : ''}`} aria-pressed={angle === view.value} onClick={() => setAngle(view.value)}>{view.label}</button>)}
    </div>
  </div>;
}
export function Wardrobe({ value, onChange }: { value: CatOutfitId; onChange: (id: CatOutfitId) => void }) {
  return <section className="wardrobe-panel" aria-label="Trang phục mèo">
    <OutfitPreview outfit={value} />
    <div className="wardrobe-options">{OUTFITS.map((outfit) => <button
      type="button" key={outfit.id} aria-pressed={value === outfit.id}
      className={`wardrobe-choice ${value === outfit.id ? 'selected' : ''}`}
      onClick={() => onChange(outfit.id)} style={{ borderColor: value === outfit.id ? outfit.color : undefined }}
    ><span className="wardrobe-gem" style={{ background: outfit.color }}>✦</span><span><strong>{outfit.name}</strong><small>{outfit.detail}</small></span>{value === outfit.id && <span>✓</span>}</button>)}</div>
  </section>;
}



