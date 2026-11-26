import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { instantiateWuxiaCat, loadWuxiaCatAsset, type WuxiaCatInstance } from './stage3d/wuxiaCatLoader.ts';
import type { CatOutfitId } from '../shared/types.ts';

export const OUTFITS: { id: CatOutfitId; name: string; detail: string; color: string }[] = [
  { id: 'default', name: 'Võ Lâm', detail: 'Khăn choàng thanh nhã', color: '#d6a559' },
  { id: 'yone', name: 'Yone', detail: 'Tím nguyệt · song kiếm', color: '#aa8ce5' },
  { id: 'irelia', name: 'Irelia', detail: 'Lam ngọc · phi kiếm', color: '#58cde3' },
  { id: 'master-yi', name: 'Master Yi', detail: 'Chàm bạc · kiếm tiên', color: '#929bdb' },
  { id: 'xayah', name: 'Xayah', detail: 'Đỏ son · lông vũ', color: '#ec6f8c' },
  { id: 'yasuo', name: 'Yasuo', detail: 'Lục ngọc · giáp vàng', color: '#74c69a' },
];

function OutfitPreview({ outfit }: { outfit: CatOutfitId }) {
  const mount = useRef<HTMLDivElement>(null);
  const instance = useRef<WuxiaCatInstance | null>(null);
  const selected = useRef(outfit);
  const [back, setBack] = useState(false);
  const facing = useRef(0);
  useEffect(() => {
    selected.current = outfit;
    instance.current?.setOutfit(outfit);
  }, [outfit]);
  useEffect(() => { facing.current = back ? Math.PI : 0; }, [back]);
  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, .01, 20);
    camera.position.set(.2, .8, 3.2);
    camera.lookAt(0, .7, 0);
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setClearColor(0x171321, 0);
    host.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight(0xe4dfff, 0x46352d, 2));
    const key = new THREE.DirectionalLight(0xffe1af, 3);
    key.position.set(2, 4, 3); scene.add(key);
    const rim = new THREE.DirectionalLight(0xa699ff, 2);
    rim.position.set(-2, 2, -3); scene.add(rim);
    let alive = true;
    void loadWuxiaCatAsset().then((asset) => {
      if (!alive || !asset) return;
      const model = instantiateWuxiaCat(asset, { seatIndex: 0, targetHeight: 1.38, groundY: .02 });
      instance.current = model;
      model.setOutfit(selected.current);
      scene.add(model.group);
    });
    const resize = () => {
      const width = Math.max(host.clientWidth, 160);
      camera.aspect = width / 300; camera.updateProjectionMatrix();
      renderer.setSize(width, 300);
    };
    const observer = new ResizeObserver(resize); observer.observe(host); resize();
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let previous = performance.now();
    const draw = (time: number) => {
      const dt = Math.min((time - previous) / 1000, .08); previous = time;
      const model = instance.current;
      if (model) {
        model.group.rotation.y = facing.current + (media.matches ? 0 : Math.sin(time * .00035) * .16);
        model.update(dt, 0, 0, 0, media.matches);
      }
      renderer.render(scene, camera); frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      alive = false; observer.disconnect(); cancelAnimationFrame(frame);
      instance.current?.dispose(); instance.current = null;
      renderer.dispose(); renderer.domElement.remove();
    };
  }, []);
  return <div><div ref={mount} className="wardrobe-preview" aria-label="Xem trước mèo và trang phục 3D" />
    <div className="row-wrap" style={{ justifyContent: 'center' }}>
      <button type="button" className={`btn btn-sm ${!back ? 'btn-primary' : ''}`} aria-pressed={!back} onClick={() => setBack(false)}>Mặt trước</button>
      <button type="button" className={`btn btn-sm ${back ? 'btn-primary' : ''}`} aria-pressed={back} onClick={() => setBack(true)}>Mặt sau</button>
    </div></div>;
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


