import type { Shape } from "..";
import type { Diagram, DiagramNode } from "@repo/ai";

const LABEL_SIZE = 16;
const TITLE_SIZE = 28;
const LINE_HEIGHT = 20;

// 0.55em per char is close enough for centring, keeps this pure without a canvas
const textWidth = (text: string, fontSize: number) => text.length * fontSize * 0.55;

export function wrapLabel(text: string, boxWidth: number): string[] {
  const maxChars = Math.max(6, Math.floor((boxWidth - 24) / (LABEL_SIZE * 0.55)));
  const lines: string[] = [];
  let line = "";

  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

// attach to facing edges so arrows don't cut through their own boxes
type Rect = Pick<DiagramNode, "x" | "y" | "width" | "height">;
export function anchorPoints(from: Rect, to: Rect, o: { x: number; y: number }) {
  const f = { l: o.x + from.x, t: o.y + from.y, r: o.x + from.x + from.width, b: o.y + from.y + from.height };
  const t = { l: o.x + to.x, t: o.y + to.y, r: o.x + to.x + to.width, b: o.y + to.y + to.height };
  const hGap = Math.max(t.l - f.r, f.l - t.r);
  const vGap = Math.max(t.t - f.b, f.t - t.b);
  // shared span on one axis, or each box's own centre when there's none
  const along = (a1: number, a2: number, b1: number, b2: number) => {
    const lo = Math.max(a1, b1), hi = Math.min(a2, b2);
    return lo <= hi ? [(lo + hi) / 2, (lo + hi) / 2] : [(a1 + a2) / 2, (b1 + b2) / 2];
  };
  if (vGap >= hGap) {
    const [sx, ex] = along(f.l, f.r, t.l, t.r);
    return t.t >= f.b
      ? { startX: sx!, startY: f.b, endX: ex!, endY: t.t }
      : { startX: sx!, startY: f.t, endX: ex!, endY: t.b };
  }
  const [sy, ey] = along(f.t, f.b, t.t, t.b);
  return t.l >= f.r
    ? { startX: f.r, startY: sy!, endX: t.l, endY: ey! }
    : { startX: f.l, startY: sy!, endX: t.r, endY: ey! };
}

export function compileDiagram(
  diagram: Diagram,
  origin: { x: number; y: number },
): Shape[] {
  // no colour or fill, so labels use the board's ink and follow theme switches
  const shapes: Shape[] = [];

  if (diagram.title) {
    shapes.push({
      type: "text",
      x: origin.x,
      y: origin.y - 34,
      text: diagram.title,
      fontSize: TITLE_SIZE,
    });
  }

  for (const node of diagram.elements) {
    const x = origin.x + node.x;
    const y = origin.y + node.y;
    const { width, height } = node;

    if (node.type === "ellipse") {
      // the model gives a top-left box, our ellipse is centre-based
      shapes.push({
        type: "ellipse",
        centerX: x + width / 2,
        centerY: y + height / 2,
        rx: width / 2,
        ry: height / 2,
        strokeWidth: 2,
      });
    } else {
      shapes.push({
        type: node.type === "diamond" ? "diamond" : "rect",
        x, y, width, height,
        strokeWidth: 2,
      });
    }

    // one text shape per line, the renderer has no newline handling
    const lines = wrapLabel(node.label, width);
    const blockTop = y + (height - lines.length * LINE_HEIGHT) / 2 + LABEL_SIZE;
    lines.forEach((line, i) => {
      shapes.push({
        type: "text",
        x: x + (width - textWidth(line, LABEL_SIZE)) / 2,
        y: blockTop + i * LINE_HEIGHT,
        text: line,
        fontSize: LABEL_SIZE,
      });
    });
  }

  const byId = new Map(diagram.elements.map((n) => [n.id, n]));
  for (const edge of diagram.connections) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) continue;

    const p = anchorPoints(from, to, origin);
    shapes.push({
      type: "arrow",
      startX: p.startX, startY: p.startY,
      endX: p.endX, endY: p.endY,
      strokeWidth: 2,
    });

    if (edge.label) {
      shapes.push({
        type: "text",
        x: (p.startX + p.endX) / 2 - textWidth(edge.label, 14) / 2,
        y: (p.startY + p.endY) / 2 - 6,
        text: edge.label,
        fontSize: 14,
      });
    }
  }

  return shapes;
}
