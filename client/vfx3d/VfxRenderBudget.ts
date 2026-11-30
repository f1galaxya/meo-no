import * as T from 'three';

const DEPTH_LAYER = 28;
type Drawable = T.Mesh | T.Points | T.Line;

function materialCalls(material: T.Material) {
  if (!material.visible) return 0;
  return material.transparent && material.side === T.DoubleSide && !material.forceSinglePass ? 2 : 1;
}

function drawCalls(object: Drawable) {
  const material = object.material;
  if (!Array.isArray(material)) return materialCalls(material);
  let calls = 0;
  for (const group of object.geometry.groups) {
    const surface = material[group.materialIndex ?? 0];
    if (surface) calls += materialCalls(surface);
  }
  return calls;
}

/** The table is HTML. Only the opaque props in the VFX scene have sampleable depth. */
export class VfxRenderBudget {
  readonly depthUniforms = {
    tDepth: { value: null as T.DepthTexture | null },
    uResolution: { value: new T.Vector2(1, 1) },
    uHasDepth: { value: 0 },
  };
  private readonly drawables: Drawable[] = [];
  private readonly hidden: Drawable[] = [];
  private readonly occluders: T.Mesh[] = [];
  private readonly selected: T.Mesh[] = [];
  private depthTarget?: T.WebGLRenderTarget;
  private depthMaterial?: T.MeshDepthMaterial;

  constructor(world: T.Group) {
    let usesSoftDepth = false;
    world.traverse(object => {
      if (!(object instanceof T.Mesh || object instanceof T.Points || object instanceof T.Line)) return;
      this.drawables.push(object);
      if (!Array.isArray(object.material) && object.material instanceof T.ShaderMaterial &&
        object.material.userData.softVfxDepth) {
        usesSoftDepth = true;
        Object.assign(object.material.uniforms, this.depthUniforms);
      }
      if (object instanceof T.Mesh && !Array.isArray(object.material) &&
        !object.material.transparent && object.material.depthWrite && !object.userData.skipVfxDepth) {
        this.occluders.push(object);
      }
    });
    this.drawables.sort((a, b) => this.importance(b) - this.importance(a));
    this.occluders.sort((a, b) => this.importance(b) - this.importance(a));
    if (usesSoftDepth && this.occluders.length) {
      this.depthTarget = new T.WebGLRenderTarget(1, 1, {
        depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
        minFilter: T.NearestFilter, magFilter: T.NearestFilter, stencilBuffer: false,
      });
      this.depthMaterial = new T.MeshDepthMaterial({ colorWrite: false });
      this.depthUniforms.tDepth.value = this.depthTarget.depthTexture;
    }
  }

  private importance(object: Drawable) {
    const rank = object.userData.vfxPriority as number | undefined;
    if (rank !== undefined) return rank;
    const shader = Array.isArray(object.material) ? undefined : object.material.name;
    if (object instanceof T.InstancedMesh || object instanceof T.Points || shader === 'vfx:ash') return 20;
    if (shader === 'vfx:glow' || shader === 'vfx:shockwave' || shader === 'vfx:mysticRune') return 3;
    return 10;
  }

  private visible(object: T.Object3D) {
    for (let node: T.Object3D | null = object; node; node = node.parent) {
      if (!node.visible || node.scale.x === 0 || node.scale.y === 0 || node.scale.z === 0) return false;
    }
    return true;
  }

  resize(width: number, height: number, dpr: number, mobile: boolean) {
    this.depthUniforms.uResolution.value.set(Math.floor(width * dpr), Math.floor(height * dpr));
    if (!mobile) this.depthTarget?.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
  }

  render(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, mobile: boolean, overlayCalls: number) {
    let remaining = (mobile ? 20 : 45) - overlayCalls;
    this.depthUniforms.uHasDepth.value = 0;
    const depth = this.depthTarget;
    // The depth pass samples only opaque foreground props, using an override without samplers.
    if (depth && this.depthMaterial && !mobile) {
      for (const object of this.occluders) {
        if (!this.visible(object)) continue;
        object.layers.enable(DEPTH_LAYER);
        this.selected.push(object);
        if (this.selected.length === 4) break;
      }
      if (this.selected.length) {
        remaining -= this.selected.length;
        camera.layers.set(DEPTH_LAYER);
        scene.overrideMaterial = this.depthMaterial;
        renderer.setRenderTarget(depth);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        scene.overrideMaterial = null;
        camera.layers.set(0);
        for (const object of this.selected) object.layers.disable(DEPTH_LAYER);
        this.selected.length = 0;
        this.depthUniforms.uHasDepth.value = 1;
      }
    }

    // Select mesh LODs in priority order. A decoration can never consume a card or
    // impact slot, and the already allocated objects are restored for the next beat.
    for (const object of this.drawables) {
      if (!object.visible) continue;
      const calls = drawCalls(object);
      if (this.visible(object) && calls <= remaining) {
        remaining -= calls;
      } else {
        // Three still submits geometry under a zero-scale group unless hidden.
        object.visible = false;
        this.hidden.push(object);
      }
    }
    renderer.render(scene, camera);
    for (const object of this.hidden) object.visible = true;
    this.hidden.length = 0;
  }

  dispose() {
    this.depthTarget?.dispose();
    this.depthMaterial?.dispose();
  }
}
