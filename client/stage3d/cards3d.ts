import * as THREE from 'three';

export type StageCardCategory = 'action' | 'reaction' | 'danger';

export type StageCardId =
  | 'fuse'
  | 'hotPotato'
  | 'fateSwap'
  | 'deathBet'
  | 'mirror'
  | 'hourglass'
  | 'cutWire'
  | 'finalStand'
  | 'doubleBomb'
  | 'dudBomb'
  | 'exploding'
  | 'defuse'
  | 'attack'
  | 'nope';

export interface StageCardDef {
  id: StageCardId;
  name: string;
  category: StageCardCategory;
  icon: string;
  shortDesc: string;
  accent: string;
  bgTop: string;
  bgBottom: string;
}

export const STAGE_CARDS: readonly StageCardDef[] = [
  {
    id: 'fuse',
    name: 'Ngòi Nổ',
    category: 'danger',
    icon: '🧨',
    shortDesc: 'Dây cháy xì xẹt 3 chặng — hết dây là hất tung mèo!',
    accent: '#ef4444',
    bgTop: '#7f1d1d',
    bgBottom: '#2b0b0e',
  },
  {
    id: 'hotPotato',
    name: 'Khoai Nóng',
    category: 'action',
    icon: '🥔',
    shortDesc: 'Ném khoai bốc khói sang đối thủ, đỏ dần phát hãi!',
    accent: '#f97316',
    bgTop: '#9a3412',
    bgBottom: '#331407',
  },
  {
    id: 'fateSwap',
    name: 'Hoán Đổi Số Phận',
    category: 'action',
    icon: '💫',
    shortDesc: 'Hai mèo húc đầu lóe sáng, hai lá bài xoay đổi chỗ!',
    accent: '#fb923c',
    bgTop: '#7c2d12',
    bgBottom: '#2d1208',
  },
  {
    id: 'deathBet',
    name: 'Cược Sinh Tử',
    category: 'danger',
    icon: '🐾',
    shortDesc: 'Giơ vuốt úp đối mặt, lật vuốt phân kẻ thắng người ngã!',
    accent: '#f43f5e',
    bgTop: '#881337',
    bgBottom: '#2a0814',
  },
  {
    id: 'mirror',
    name: 'Gương Phản Chiếu',
    category: 'reaction',
    icon: '🪞',
    shortDesc: 'Đòn tấn công đập gương bật ngược sang mèo khác!',
    accent: '#0ea5e9',
    bgTop: '#0369a1',
    bgBottom: '#082538',
  },
  {
    id: 'hourglass',
    name: 'Đồng Hồ Cát',
    category: 'action',
    icon: '⏳',
    shortDesc: 'Đồng hồ cát khổng lồ rơi xuống chảy đủ 10 giây!',
    accent: '#f59e0b',
    bgTop: '#92400e',
    bgBottom: '#331705',
  },
  {
    id: 'cutWire',
    name: 'Cắt Dây',
    category: 'reaction',
    icon: '✂️',
    shortDesc: 'Mèo lao qua cầm kéo cắt phăng dây cháy tắt "xèo"!',
    accent: '#06b6d4',
    bgTop: '#0e7490',
    bgBottom: '#092730',
  },
  {
    id: 'finalStand',
    name: 'Đòn Cuối',
    category: 'reaction',
    icon: '⚡',
    shortDesc: 'Mèo yếu nhất hóa Siêu Nhân vàng rực, lông dựng đứng!',
    accent: '#38bdf8',
    bgTop: '#1d4ed8',
    bgBottom: '#0c1c4d',
  },
  {
    id: 'doubleBomb',
    name: 'Mèo Nổ Kép',
    category: 'danger',
    icon: '🐲',
    shortDesc: 'Mèo khổng lồ hai đầu chui lên từ hố chồng rút!',
    accent: '#dc2626',
    bgTop: '#7f1d1d',
    bgBottom: '#24090c',
  },
  {
    id: 'dudBomb',
    name: 'Bom Lép',
    category: 'reaction',
    icon: '🎈',
    shortDesc: 'Bom phồng to rồi xì hơi "pụt", bắn confetti rực rỡ!',
    accent: '#22d3ee',
    bgTop: '#0284c7',
    bgBottom: '#08273b',
  },
  {
    id: 'exploding',
    name: 'Mèo Nổ',
    category: 'danger',
    icon: '💥',
    shortDesc: 'Nổ tung xoay vòng, để lại vết cháy và hóa bóng ma!',
    accent: '#ef4444',
    bgTop: '#991b1b',
    bgBottom: '#260808',
  },
  {
    id: 'defuse',
    name: 'Gỡ Bom',
    category: 'reaction',
    icon: '🛠️',
    shortDesc: 'Cầm kìm cắt dây chậm rãi rồi ném bom lại hố!',
    accent: '#0284c7',
    bgTop: '#0c4a6e',
    bgBottom: '#062030',
  },
  {
    id: 'attack',
    name: 'Tấn Công',
    category: 'action',
    icon: '💥',
    shortDesc: 'Lao tới tát đẩy lùi đối thủ tương ứng số lượt!',
    accent: '#f97316',
    bgTop: '#c2410c',
    bgBottom: '#3b1506',
  },
  {
    id: 'nope',
    name: 'Nope',
    category: 'reaction',
    icon: '🚫',
    shortDesc: 'Giơ chân chặn! Chuỗi Nope tạo đống đánh lộn!',
    accent: '#3b82f6',
    bgTop: '#1e40af',
    bgBottom: '#0d1945',
  },
] as const;

export const STAGE_CARD_MAP: Record<StageCardId, StageCardDef> = Object.fromEntries(
  STAGE_CARDS.map((card) => [card.id, card]),
) as Record<StageCardId, StageCardDef>;

const dataUrlCache = new Map<StageCardId, string>();

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawStylizedCat(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  accent: string,
  danger: boolean,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Soft silhouette glow
  const glow = ctx.createRadialGradient(0, -4, 8, 0, -4, 62);
  glow.addColorStop(0, `${accent}88`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -4, 62, 0, Math.PI * 2);
  ctx.fill();

  // Ears
  ctx.fillStyle = '#fff5ea';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-34, -18);
  ctx.lineTo(-42, -52);
  ctx.lineTo(-10, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(34, -18);
  ctx.lineTo(42, -52);
  ctx.lineTo(10, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner ears
  ctx.fillStyle = '#fda4af';
  ctx.beginPath();
  ctx.moveTo(-32, -22);
  ctx.lineTo(-37, -43);
  ctx.lineTo(-15, -31);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(32, -22);
  ctx.lineTo(37, -43);
  ctx.lineTo(15, -31);
  ctx.closePath();
  ctx.fill();

  // Head
  ctx.fillStyle = '#fff5ea';
  ctx.beginPath();
  ctx.ellipse(0, -4, 38, 32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eyes
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(-14, -8, 6.2, 0, Math.PI * 2);
  ctx.arc(14, -8, 6.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-16, -10, 2.3, 0, Math.PI * 2);
  ctx.arc(12, -10, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Expressive brows when danger
  if (danger) {
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-22, -19);
    ctx.lineTo(-8, -14);
    ctx.moveTo(22, -19);
    ctx.lineTo(8, -14);
    ctx.stroke();
  }

  // Nose & mouth
  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(4, 0);
  ctx.lineTo(0, 5);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#3f3f46';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-4, 7, 4, 0, Math.PI);
  ctx.arc(4, 7, 4, 0, Math.PI);
  ctx.stroke();

  ctx.restore();
}

export function createCardCanvas(card: StageCardDef): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 256, 360);

  // Outer rounded card background
  const grad = ctx.createLinearGradient(0, 0, 0, 360);
  grad.addColorStop(0, card.bgTop);
  grad.addColorStop(1, card.bgBottom);
  roundRectPath(ctx, 4, 4, 248, 352, 22);
  ctx.fillStyle = grad;
  ctx.fill();

  // Outer & inner Pixar double borders
  ctx.lineWidth = 5;
  ctx.strokeStyle = card.accent;
  ctx.stroke();

  roundRectPath(ctx, 13, 13, 230, 334, 15);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.stroke();

  // Category tag
  const catText =
    card.category === 'action'
      ? 'HÀNH ĐỘNG'
      : card.category === 'reaction'
        ? 'PHẢN ỨNG'
        : 'NGUY HIỂM';
  roundRectPath(ctx, 64, 20, 128, 22, 11);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fill();
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(catText, 128, 31);

  // Title
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText(card.name, 128, 60, 212);

  // Center illustration window
  roundRectPath(ctx, 24, 80, 208, 174, 16);
  ctx.fillStyle = 'rgba(12, 10, 16, 0.48)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.stroke();

  drawStylizedCat(ctx, 128, 156, card.accent, card.category === 'danger');

  // Item icon badge overlapping bottom-right of cat art
  ctx.save();
  roundRectPath(ctx, 156, 190, 56, 52, 14);
  ctx.fillStyle = card.accent;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.font = '30px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(card.icon, 184, 218);
  ctx.restore();

  // Bottom description box
  roundRectPath(ctx, 24, 266, 208, 70, 12);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();

  ctx.fillStyle = '#1c1917';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = wrapText(ctx, card.shortDesc, 190).slice(0, 3);
  const startY = 301 - ((lines.length - 1) * 16) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 128, startY + idx * 16);
  });

  return canvas;
}

export function createCardCanvasDataUrl(card: StageCardDef): string {
  const existing = dataUrlCache.get(card.id);
  if (existing) return existing;
  const url = createCardCanvas(card).toDataURL('image/png');
  dataUrlCache.set(card.id, url);
  return url;
}

export function createCardTexture(card: StageCardDef): THREE.CanvasTexture {
  const canvas = createCardCanvas(card);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createCardBackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 360);
  grad.addColorStop(0, '#453159');
  grad.addColorStop(0.5, '#28223d');
  grad.addColorStop(1, '#171726');
  roundRectPath(ctx, 4, 4, 248, 352, 22);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = '#fb923c';
  ctx.stroke();

  roundRectPath(ctx, 16, 16, 224, 328, 16);
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fed7aa';
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = '56px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('💣', 128, 152);

  ctx.fillStyle = '#ffedd5';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.fillText('MÈO NỔ', 128, 222);

  // Decorative sigils are identical on every back and never encode a card face.
  ctx.save();
  ctx.strokeStyle = '#f7e4b0';
  ctx.shadowColor = '#e7c8ff';
  ctx.shadowBlur = 12;
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const x = 128 + Math.cos(angle) * 76;
    const y = 174 + Math.sin(angle) * 117;
    ctx.beginPath();
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x, y + 8);
    ctx.lineTo(x - 5, y);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
