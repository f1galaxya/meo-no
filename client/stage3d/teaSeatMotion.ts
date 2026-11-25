import type { Object3D } from 'three';

export interface TeaSeatMotion {
  head: Object3D;
  cards: Object3D;
  cup?: Object3D;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  cardsY: number;
  cardsZ: number;
  cardsPitch: number;
  cupY: number;
  cupZ: number;
  cupPitch: number;
}

/** Capture the authored pose once, before applying any animation. */
export function createTeaSeatMotion(head: Object3D, cards: Object3D, cup?: Object3D): TeaSeatMotion {
  return {
    head,
    cards,
    cup,
    headPitch: head.rotation.x,
    headYaw: head.rotation.y,
    headRoll: head.rotation.z,
    cardsY: cards.position.y,
    cardsZ: cards.position.z,
    cardsPitch: cards.rotation.x,
    cupY: cup?.position.y ?? 0,
    cupZ: cup?.position.z ?? 0,
    cupPitch: cup?.rotation.x ?? 0,
  };
}

/** Glance yaw is local to the seat; its weight can decay after a played-card event. */
export function updateTeaSeatMotion(
  pose: TeaSeatMotion,
  elapsed: number,
  seatIndex: number,
  glanceYaw: number,
  glanceWeight: number,
  deckDanger: number,
  reducedMotion: boolean,
): void {
  const motion = reducedMotion ? 0 : 1;
  const phase = ((elapsed + seatIndex * 2.1) % 13) / 2.8;
  const sip = motion * (pose.cup && phase < 1 ? Math.sin(phase * Math.PI) ** 2 : 0);
  const attention = motion * Math.max(0, Math.min(1, glanceWeight));
  const grip = motion * Math.max(0, Math.min(1, deckDanger));
  const idle = Math.sin(elapsed * 0.55 + seatIndex * 1.7) * motion;
  const shiver = grip > 0.6 ? Math.sin(elapsed * 26 + seatIndex * 2) * 0.028 * (grip - 0.55) : 0;

  pose.head.rotation.x = pose.headPitch + sip * 0.1 + grip * 0.035;
  pose.head.rotation.y = pose.headYaw + idle * 0.055 + Math.max(-0.55, Math.min(0.55, glanceYaw)) * attention + shiver;
  pose.head.rotation.z = pose.headRoll + idle * 0.018 - sip * 0.035 + shiver * 0.6;
  pose.cards.position.y = pose.cardsY + grip * 0.065;
  pose.cards.position.z = pose.cardsZ - grip * 0.12;
  pose.cards.rotation.x = pose.cardsPitch - grip * 0.16 + shiver * 0.5;

  if (pose.cup) {
    pose.cup.position.y = pose.cupY + sip * 0.15;
    pose.cup.position.z = pose.cupZ + sip * 0.025;
    pose.cup.rotation.x = pose.cupPitch + sip * 0.32;
  }
}
