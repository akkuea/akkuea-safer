import { letterOf, place, slab, type Shape } from './letters.ts';
import { LAYER, RIPPLE, seeded, type Tower } from './tower.ts';

export interface Paints {
  readonly ink: string;
  /** The faces of a block that are not in front. */
  readonly top: string;
  readonly side: string;
  readonly ghost: string;
  readonly line: string;
  readonly signal: string;
  /** The front of a block, for a tone from 0 to 1. */
  readonly front: (tone: number) => string;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Cracks that run up a brick, as lines from its foot, in shares of its size. */
const CRACKS = Array.from({ length: 12 }, (_, index) => {
  const random = seeded(500 + index * 77);
  return Array.from({ length: 3 }, () => {
    let [x, y] = [0.15 + random() * 0.7, 1];
    const line = [[x, y] as const];
    for (let i = 0; i < 5; i++) {
      x = clamp(x + (random() - 0.5) * 0.3, 0.03, 0.97);
      y -= 0.12 + random() * 0.14;
      line.push([x, y]);
    }
    return line;
  });
});

function trace(g: CanvasRenderingContext2D, shapes: readonly Shape[]): void {
  for (const shape of shapes) {
    shape.forEach(([x, y], index) => {
      if (index === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.closePath();
  }
}

/** Draws one frame of a tower. */
export function paint(
  g: CanvasRenderingContext2D,
  tower: Tower,
  paints: Paints,
  isStill: boolean,
): void {
  const { space, ground, level, height, layer, cap, wide, left, rail, frame, posts, rows } = tower;
  const { rescuing, isOver, fall } = tower;
  const [dx, dy] = tower.deep;
  const tall = tower.heightOf(tower.full);

  /** A flat shape pushed back, up and to the right, so that its edges show their faces. */
  const solid = (parts: readonly Shape[], holes: readonly Shape[], front: string) => {
    const draw = (shape: Shape, isHole: boolean) => {
      shape.forEach(([ax, ay], index) => {
        const [bx, by] = shape[(index + 1) % shape.length] ?? [ax, ay];
        const [nx, ny] = [by - ay, ax - bx];
        const faces = nx * dx - ny * dy;
        // Every outline goes the same way around, so a hole shows the faces that a part hides.
        if (isHole ? faces >= 0 : faces <= 0) return;
        g.fillStyle = Math.abs(ny) > Math.abs(nx) * 1.1 ? paints.top : paints.side;
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(bx, by);
        g.lineTo(bx + dx, by - dy);
        g.lineTo(ax + dx, ay - dy);
        g.closePath();
        g.fill();
      });
    };
    for (const part of parts) draw(part, false);
    for (const hole of holes) draw(hole, true);
    g.fillStyle = front;
    g.beginPath();
    trace(g, [...parts, ...holes]);
    g.fill('evenodd');
  };

  const behind = (draw: () => void) => {
    g.globalCompositeOperation = 'destination-over';
    draw();
    g.globalCompositeOperation = 'source-over';
  };

  g.clearRect(0, 0, space.width, space.height);

  // The tower, from the bottom up.
  const isLow = clamp((tall - height) / (layer * 0.7), 0, 1);
  for (let k = rows.length - 1; k >= 0; k--) {
    const row = rows[k];
    const y = ground - height + k * layer + tower.press * (1 - k / rows.length);
    if (!row || row.gone || y > level + 80) continue;
    const broken = clamp((y + layer * 1.6 - ground) / (layer * 1.05), 0, 1) * isLow;
    const lean =
      tower.sway * (1 - k / rows.length) + (isStill ? 0 : Math.sin(frame * 1.9 + k) * broken * 1.3);
    solid([slab(row.x + lean, y, row.width, layer)], [], paints.side);
    row.bricks.forEach((brick, index) => {
      const x = row.x + brick.x + lean;
      const gap = Math.min(3, layer * 0.12);
      g.fillStyle = paints.front(brick.tone);
      g.fillRect(x, y + gap / 2, brick.width - 3, layer - gap);
      if (broken <= 0.05) return;
      g.globalCompositeOperation = 'destination-out';
      g.lineJoin = 'round';
      g.lineWidth = 1 + broken * 3;
      g.strokeStyle = '#000';
      g.beginPath();
      for (const line of CRACKS[(k * 5 + index) % CRACKS.length] ?? []) {
        line.slice(0, Math.floor(broken * 5) + 1).forEach(([px, py], at) => {
          const point = [x + px * (brick.width - 3), y + gap / 2 + py * (layer - gap)] as const;
          if (at === 0) g.moveTo(...point);
          else g.lineTo(...point);
        });
      }
      g.stroke();
      g.globalCompositeOperation = 'source-over';
    });
  }

  // The posts of the net, and the net behind the word.
  const post = Math.max(3, left - wide * 0.06 - (space.narrow ? 18 : 34));
  if (posts.up > 0.02) {
    const foot = ground + 30;
    const y = foot - (foot - tower.netLine + 12) * posts.up;
    for (const x of [post, rail - 4]) solid([slab(x, y, 9, ground + 60 - y)], [], paints.ink);
    if (posts.open <= 0 && !rescuing) {
      g.strokeStyle = paints.ink;
      g.lineWidth = 1.5;
      g.setLineDash([3, 6]);
      behind(() => {
        g.beginPath();
        g.moveTo(post + 9, tower.netLine);
        g.lineTo(rail - 4, tower.netLine);
        g.stroke();
      });
      g.setLineDash([]);
      g.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.ellipse(post + 5, y + 14 + i * 5, 10, 4, 0, 0, 7);
        g.stroke();
      }
    }
  }
  const ropeAt = (share: number, back: number) => {
    const [from, to] = [post + 5, rail];
    const x = from + (to - from) * share;
    const tight = Math.min(
      (x - from) / (left - from + wide * 0.12),
      (to - x) / (to - left - wide * 0.88),
    );
    const trembles = rescuing?.paid ? Math.sin(share * 19 + frame) * 5 * posts.open : 0;
    const sag = posts.sag * Math.sin((clamp(tight, 0, 1) * Math.PI) / 2);
    return [x + dx * back, tower.netLine + sag - dy * back + trembles] as const;
  };
  const KNOTS = 30;
  const ropes = (isFront: boolean) => {
    if (posts.open <= 0) return;
    const last = Math.ceil(KNOTS * posts.open);
    g.strokeStyle = paints.ink;
    g.lineCap = 'round';
    g.beginPath();
    for (const back of isFront ? [0] : [1, 2, 3]) {
      for (let i = 0; i <= last; i++) {
        const point = ropeAt(Math.min(i / KNOTS, posts.open), back);
        if (i === 0) g.moveTo(...point);
        else g.lineTo(...point);
      }
    }
    if (!isFront) {
      for (let i = 0; i < last; i++) {
        for (let back = 0; back < 3; back++) {
          g.moveTo(...ropeAt((i + (back % 2)) / KNOTS, back));
          g.lineTo(...ropeAt((i + ((back + 1) % 2)) / KNOTS, back + 1));
        }
      }
    }
    g.lineWidth = isFront ? 5 : 2;
    g.stroke();
    if (!isFront) return;
    g.fillStyle = paints.ink;
    for (let i = 0; i <= last; i += 2) {
      g.beginPath();
      g.arc(...ropeAt(Math.min(i / KNOTS, posts.open), 0), 5, 0, 7);
      g.fill();
    }
  };
  ropes(false);

  for (const { body, tone } of tower.rubble) {
    const { x, y, width, height: high, angle } = body;
    solid([place(slab(-width / 2, -high / 2, width, high), x, y, angle)], [], paints.front(tone));
  }
  for (const { x, y, size, tone } of tower.chips) {
    g.fillStyle = paints.front(tone);
    g.fillRect(x, y, size, size);
  }
  for (const { character, body } of tower.letters) {
    const { width, parts, holes } = letterOf(character);
    const cut = (shape: Shape) =>
      place(
        shape.map(([x, y]) => [(x - width / 2) * cap, (y - 0.5) * cap] as const),
        body.x,
        body.y,
        body.angle,
      );
    solid(parts.map(cut), holes.map(cut), paints.ink);
  }

  // The sea lights what is close to it.
  const near = rescuing ? 0.25 : fall && tall > 0 ? clamp(1 - height / tall, 0, 1) : 0;
  const reach = isOver ? cap * 0.5 : 90 + near * 190;
  const light = g.createLinearGradient(0, level, 0, level - reach);
  light.addColorStop(0, `rgba(255,62,0,${isOver ? 0.7 : 0.62 + near * 0.25})`);
  light.addColorStop(1, 'rgba(255,62,0,0)');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = light;
  g.fillRect(0, level - reach, space.width, reach + 80);
  g.globalCompositeOperation = 'source-over';
  ropes(true);

  if (fall && !isOver) {
    // Where the word was.
    if (ground - height - (tower.wordTop + cap) > 5 && !rescuing?.paid) {
      g.strokeStyle = paints.ghost;
      g.lineWidth = 1.25;
      g.setLineDash([5, 5]);
      behind(() => {
        g.beginPath();
        for (const { character, home } of tower.letters) {
          const { width, parts, holes } = letterOf(character);
          trace(
            g,
            [...parts, ...holes].map((shape) =>
              shape.map(
                ([x, y]) => [home + (x - width / 2) * cap, tower.wordTop + y * cap] as const,
              ),
            ),
          );
        }
        g.stroke();
      });
      g.setLineDash([]);
    }
    // The scale: one step is one layer.
    const upper = ground - tall;
    const now = ground - tower.heightOf(tower.room);
    g.fillStyle = paints.line;
    g.fillRect(rail, upper, 2, tall);
    for (let at = 0; at <= tower.full + 1e-9; at += LAYER) {
      g.fillRect(rail - 7, ground - tower.heightOf(at), 9, 2);
    }
    g.fillStyle = paints.ink;
    g.fillRect(rail - 1, upper, 4, Math.max(0, now - upper));
  }

  g.fillStyle = paints.signal;
  g.beginPath();
  g.moveTo(0, space.height);
  tower.wave.forEach((lift, i) => {
    const swell = isStill
      ? 0
      : Math.sin(i * 0.06 + frame * 0.025) * 3 + Math.sin(i * 0.138 - frame * 0.035) * 1.2;
    g.lineTo(i * RIPPLE, level + lift + swell);
  });
  g.lineTo(space.width + 20, space.height);
  g.closePath();
  g.fill();
  for (const { x, y, size } of tower.drops) {
    g.beginPath();
    g.arc(x, y, size, 0, 7);
    g.fill();
  }
}
