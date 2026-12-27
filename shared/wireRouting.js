import { Box3, Euler, Quaternion, Ray, Vector3 } from 'three';
import { contacts } from './boards.js';

const up = new Vector3(0, 1, 0);
const isBreadboard = part => part.shape === 'breadboard' || part.modelId === 'breadboard';

export function routeWires(parts, wires) {
  if (!wires.length) return [];
  const terminals = new Map();
  const occupied = new Set();
  const obstacles = parts.map(part => {
    const center = new Vector3(...part.position);
    const rotation = new Quaternion().setFromEuler(new Euler(...part.rotation));
    const half = new Vector3(...part.size).multiplyScalar(.5);
    const box = new Box3(half.clone().negate(), half);
    if (['catalog', 'headerBoard', 'breadboard'].includes(part.shape)) {
      const pitch = part.shape === 'catalog' ? 2.54 : Math.min(part.size[2]*.9/part.rows, part.size[0]*(part.rails ? .052 : .075));
      for (const [key, pos] of contacts(part)) {
        terminals.set(part.id + ':' + key, {
          part, pitch, point: new Vector3(...pos).applyQuaternion(rotation).add(center),
          normal: up.clone().applyQuaternion(rotation),
          // Clear the whole component envelope before turning away from its pin.
          exit: Math.max(0, half.y - pos[1]) + Math.max(1, pitch),
        });
      }
    }
    return {part, center, inverse:rotation.invert(), box};
  });
  const hasBoard = parts.some(isBreadboard);
  const ceiling = Math.max(...obstacles.map(o => o.center.y + o.box.max.length())) + 4;
  return wires.map(wire => {
    const a = terminals.get(wire.from), b = terminals.get(wire.to);
    if (!a || !b) throw new Error('A cable endpoint has no physical contact.');
    if (hasBoard && ![a,b].some(t => isBreadboard(t.part))) throw new Error('Each jumper needs a named breadboard hole.');
    for (const key of [wire.from, wire.to]) {
      if (occupied.has(key)) throw new Error('Two jumper ends occupy ' + key + '. Choose separate holes.');
      occupied.add(key);
    }
    const radius = Math.min(.45, a.pitch*.16, b.pitch*.16);
    function clear(start, end, owner) {
      return obstacles.every(({part, center, inverse, box}) => {
        if (part === owner) return true;
        const origin = start.clone().sub(center).applyQuaternion(inverse);
        const delta = end.clone().sub(start).applyQuaternion(inverse);
        const length = delta.length();
        const bounds = box.clone().expandByScalar(radius*1.1);
        if (bounds.containsPoint(origin)) return false;
        const hit = new Ray(origin, delta.normalize()).intersectBox(bounds, new Vector3());
        return !hit || hit.distanceTo(origin) > length;
      });
    }
    const tip = t => t.point.clone().addScaledVector(t.normal, isBreadboard(t.part) ? -Math.min(.6,t.pitch*.2) : 0);
    const shoulder = t => t.point.clone().addScaledVector(t.normal,t.exit);
    const left = shoulder(a), right = shoulder(b);
    if (clear(tip(a),left,a.part) && clear(tip(b),right,b.part)) {
      const top = Math.max(left.y,right.y);
      const lift = Math.max(2, Math.min(12,left.distanceTo(right)*.2));
      for (const height of [top+lift, (top+ceiling)/2, Math.max(top+lift,ceiling)]) {
        const mid = [left.clone().setY(height),right.clone().setY(height)];
        const routes = [mid];
        const sideways = new Vector3(right.z-left.z, 0, left.x-right.x).normalize();
        for (const offset of [lift, -lift, lift*3, -lift*3]) {
          routes.push(mid.map(p => p.clone().addScaledVector(sideways, offset)));
        }
        // Try an outward diagonal first when a component overhangs the socket.
        routes.unshift([mid[0].clone().lerp(mid[1],.2),mid[0].clone().lerp(mid[1],.8)]);
        for (const via of routes) {
          const outer = [left,...via,right];
          if (outer.slice(1).every((p,i) => clear(outer[i],p))) {
            return {radius, points:[tip(a),...outer,tip(b)]};
          }
        }
      }
    }
    throw new Error('No clear cable path from ' + wire.from + ' to ' + wire.to + '. Move the obstructing part or choose an exposed hole.');
  });
}
