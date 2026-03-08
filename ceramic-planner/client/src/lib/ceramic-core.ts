import { saveAs } from "file-saver";
import { jsPDF } from "jspdf";

// ==========================================
// Types
// ==========================================
export type OpeningKind = "door" | "window";
export type RectKind = "tile" | "cut" | "decor";

export interface Opening {
  id: string;
  kind: OpeningKind;
  offsetCm: number;
  widthCm: number;
  sillHeightCm?: number;
  heightCm?: number;
}

export interface Wall {
  id: string;
  name: string;
  widthCm: number;
  heightCm: number;
  openings: Opening[];
  alignmentH?: "left" | "center" | "right";
  alignmentV?: "top" | "middle" | "bottom";
}

export interface TileSpec {
  id: string;
  name: string;
  wCm: number;
  hCm: number;
  pricePerM2: number;
  allowRotate: boolean;
}

export interface DecorPanelSpec {
  id: string;
  name: string;
  wCm: number;
  hCm: number;
  pricePerM2: number;
  noSmallCutsUnderCm: number;
}

export interface PlacedRect {
  xCm: number;
  yCm: number;
  wCm: number;
  hCm: number;
  kind: RectKind;
  source?: string;
}

export interface CutPiece {
  id: string;
  wCm: number;
  hCm: number;
}

export interface LayoutStats {
  totalTiles: number;
  newTiles: number;
  reusedPieces: number;
  cuts: number;
  coveredAreaCm2: number;
}

export interface LayoutResult {
  placed: PlacedRect[];
  stats: LayoutStats;
  cutPiecesPool: CutPiece[];
}

export interface ProjectData {
  walls: Wall[];
  tile: TileSpec;
  useDecor: boolean;
  decor: DecorPanelSpec;
  groutCm: number;
  minPieceCm: number;
  preferReuse: boolean;
}

// ==========================================
// Smart Layout Engine with Alignment
// ==========================================

function buildPositions(start: number, step: number, wallSize: number): number[] {
  const positions = new Set<number>();
  for (let v = start; v < wallSize; v += step) {
    positions.add(Math.round(v * 100) / 100);
  }
  if (start > 0) {
    for (let v = start - step; v > 0; v -= step) {
      positions.add(Math.round(v * 100) / 100);
    }
    positions.add(0);
  }
  return Array.from(positions).sort((a, b) => a - b);
}

function tryLayout(
  wall: Wall,
  tile: TileSpec,
  decor: DecorPanelSpec | null,
  startX: number,
  startY: number,
  opts: { groutCm: number; minPieceCm: number; preferReuse: boolean }
): { placed: PlacedRect[]; totalTiles: number; cuts: number; coveredAreaCm2: number } {
  const placed: PlacedRect[] = [];
  let totalTiles = 0, cuts = 0, coveredAreaCm2 = 0;
  
  const stepY = tile.hCm + opts.groutCm;
  const stepX = tile.wCm + opts.groutCm;

  const colPositions = buildPositions(startX, stepX, wall.widthCm);
  const rowPositions = buildPositions(startY, stepY, wall.heightCm);

  for (let ri = 0; ri < rowPositions.length; ri++) {
    const y = rowPositions[ri];
    const nextY = ri < rowPositions.length - 1 ? rowPositions[ri + 1] : wall.heightCm;
    const h = Math.min(tile.hCm, nextY - y, wall.heightCm - y);

    for (let ci = 0; ci < colPositions.length; ci++) {
      const x = colPositions[ci];
      const nextX = ci < colPositions.length - 1 ? colPositions[ci + 1] : wall.widthCm;
      const w = Math.min(tile.wCm, nextX - x, wall.widthCm - x);

      if (w < opts.minPieceCm || h < opts.minPieceCm) continue;
      
      let isCut = w < tile.wCm || h < tile.hCm;
      let skip = false;

      for (const op of wall.openings) {
        const opX = op.offsetCm;
        const opY = op.kind === "window" ? (op.sillHeightCm ?? 90) : 0;
        const opW = op.widthCm;
        const opH = op.heightCm ?? (op.kind === "window" ? 120 : Math.min(wall.heightCm, 210));
        
        if (x < opX + opW && x + w > opX && y < opY + opH && y + h > opY) {
          if (x >= opX && x + w <= opX + opW && y >= opY && y + h <= opY + opH) {
             skip = true;
          } else {
             isCut = true;
          }
        }
      }

      if (!skip) {
        const isDecor = decor && (totalTiles % 7 === 0);
        
        placed.push({
          xCm: x,
          yCm: y,
          wCm: w,
          hCm: h,
          kind: isDecor ? "decor" : (isCut ? "cut" : "tile")
        });
        
        totalTiles++;
        if (isCut) cuts++;
        coveredAreaCm2 += (w * h);
      }
    }
  }

  return { placed, totalTiles, cuts, coveredAreaCm2 };
}

export function layoutWallSmart(
  wall: Wall,
  tile: TileSpec,
  decor: DecorPanelSpec | null,
  pool: CutPiece[],
  opts: { groutCm: number; minPieceCm: number; preferReuse: boolean }
): LayoutResult {
  const stepX = tile.wCm + opts.groutCm;
  const stepY = tile.hCm + opts.groutCm;
  
  // Count how many full tiles fit horizontally and vertically
  const tilesHorizontal = Math.floor(wall.widthCm / stepX);
  const tilesVertical = Math.floor(wall.heightCm / stepY);
  
  // Calculate the space occupied by tiles + grout
  const tiledWidthCm = tilesHorizontal * stepX - opts.groutCm; // subtract last grout line
  const tiledHeightCm = tilesVertical * stepY - opts.groutCm; // subtract last grout line
  
  // Calculate remaining space to distribute based on alignment
  const remainingWidth = wall.widthCm - tiledWidthCm;
  const remainingHeight = wall.heightCm - tiledHeightCm;
  
  // Determine starting positions based on alignment
  let startX = 0;
  const alignH = wall.alignmentH || "left";
  if (alignH === "center") {
    startX = remainingWidth / 2;
  } else if (alignH === "right") {
    startX = remainingWidth;
  }
  
  let startY = 0;
  const alignV = wall.alignmentV || "bottom";
  if (alignV === "middle") {
    startY = remainingHeight / 2;
  } else if (alignV === "top") {
    startY = remainingHeight;
  }
  
  // Use the user-selected alignment directly
  const result = tryLayout(wall, tile, decor, startX, startY, opts);

  return {
    placed: result.placed,
    stats: {
      totalTiles: result.totalTiles,
      newTiles: result.totalTiles,
      reusedPieces: 0,
      cuts: result.cuts,
      coveredAreaCm2: result.coveredAreaCm2
    },
    cutPiecesPool: []
  };
}

export function rectAreaCm2(r: PlacedRect) {
  return r.wCm * r.hCm;
}

export function formatM2FromCm2(cm2: number) {
  return (cm2 / 10000).toFixed(2);
}

export function calcCost(walls: Wall[], layouts: Record<string, LayoutResult>, tile: TileSpec, decor: DecorPanelSpec | null) {
  let cost = 0;
  for (const w of walls) {
    const lr = layouts[w.id];
    if (!lr) continue;
    const tileAreaM2 = lr.stats.coveredAreaCm2 / 10000;
    if (tile.pricePerM2) cost += tileAreaM2 * tile.pricePerM2;
    if (decor?.pricePerM2) {
      const decorAreaCm2 = lr.placed.filter(p => p.kind === "decor").reduce((a, r) => a + rectAreaCm2(r), 0);
      cost += (decorAreaCm2 / 10000) * decor.pricePerM2;
    }
  }
  return cost;
}

// ==========================================
// DXF Export
// ==========================================
function dxfPair(code: number | string, value: number | string) {
  return `${code}\n${value}\n`;
}

function dxfHeader(units: "mm" | "cm") {
  const ins = units === "mm" ? 4 : 5;
  return (
    "0\nSECTION\n2\nHEADER\n" +
    dxfPair(9, "$ACADVER") + dxfPair(1, "AC1009") + 
    dxfPair(9, "$INSUNITS") + dxfPair(70, ins) +
    "0\nENDSEC\n"
  );
}

function dxfTables() {
  return "0\nSECTION\n2\nTABLES\n0\nENDSEC\n";
}

function dxfEntities(lines: Array<{ x1: number; y1: number; x2: number; y2: number; layer: string }>) {
  let out = "0\nSECTION\n2\nENTITIES\n";
  for (const l of lines) {
    out += "0\nLINE\n8\n" + l.layer + "\n";
    out += dxfPair(10, l.x1) + dxfPair(20, l.y1) + dxfPair(30, 0);
    out += dxfPair(11, l.x2) + dxfPair(21, l.y2) + dxfPair(31, 0);
  }
  out += "0\nENDSEC\n";
  return out;
}

function dxfEOF() {
  return "0\nEOF\n";
}

export function exportWallToDXF(wall: Wall, placed: PlacedRect[], fileBase: string) {
  const cmToMm = (v: number) => v * 10;
  const lines: Array<{ x1: number; y1: number; x2: number; y2: number; layer: string }> = [];

  const W = cmToMm(wall.widthCm);
  const H = cmToMm(wall.heightCm);
  lines.push({ x1: 0, y1: 0, x2: W, y2: 0, layer: "WALL" });
  lines.push({ x1: W, y1: 0, x2: W, y2: H, layer: "WALL" });
  lines.push({ x1: W, y1: H, x2: 0, y2: H, layer: "WALL" });
  lines.push({ x1: 0, y1: H, x2: 0, y2: 0, layer: "WALL" });

  for (const op of wall.openings) {
    const x = cmToMm(op.offsetCm);
    const w = cmToMm(op.widthCm);
    const y = cmToMm(op.kind === "window" ? (op.sillHeightCm ?? 90) : 0);
    const h = cmToMm(op.heightCm ?? (op.kind === "window" ? 120 : Math.min(wall.heightCm, 210)));
    lines.push({ x1: x, y1: y, x2: x + w, y2: y, layer: "OPENING" });
    lines.push({ x1: x + w, y1: y, x2: x + w, y2: y + h, layer: "OPENING" });
    lines.push({ x1: x + w, y1: y + h, x2: x, y2: y + h, layer: "OPENING" });
    lines.push({ x1: x, y1: y + h, x2: x, y2: y, layer: "OPENING" });
  }

  for (const r of placed) {
    const x = cmToMm(r.xCm);
    const y = cmToMm(r.yCm);
    const w = cmToMm(r.wCm);
    const h = cmToMm(r.hCm);
    const layer = r.kind === "decor" ? "DECOR" : (r.kind === "cut" ? "CUT" : "TILE");
    lines.push({ x1: x, y1: y, x2: x + w, y2: y, layer });
    lines.push({ x1: x + w, y1: y, x2: x + w, y2: y + h, layer });
    lines.push({ x1: x + w, y1: y + h, x2: x, y2: y + h, layer });
    lines.push({ x1: x, y1: y + h, x2: x, y2: y, layer });
  }

  const dxf = dxfHeader("mm") + dxfTables() + dxfEntities(lines) + dxfEOF();
  const blob = new Blob([dxf], { type: "application/dxf" });
  saveAs(blob, `${fileBase}.dxf`);
}

// ==========================================
// PDF Export
// ==========================================

async function loadLogoAsBase64(): Promise<string | null> {
  try {
    const res = await fetch("/logo.png");
    if (!res.ok) return null;
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportWallToPDF(wall: Wall, placed: PlacedRect[], fileBase: string) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  doc.setFont("helvetica");

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const headerHeight = 30;
  const footerHeight = 20;
  const drawW = pageW - margin * 2;
  const drawH = pageH - margin * 2 - headerHeight - footerHeight;

  // === HEADER with logo and company info ===
  const logoBase64 = await loadLogoAsBase64();
  if (logoBase64) {
    try {
      doc.addImage(logoBase64, "PNG", margin, margin, 18, 18);
    } catch { }
  }

  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("Architectural Center", margin + 22, margin + 8);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text("Eng. Hassan Abdullah Jasim", margin + 22, margin + 14);

  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  const safeWallName = wall.name.replace(/[^\x00-\x7F]/g, "") || `Wall-${wall.widthCm}x${wall.heightCm}`;
  doc.text(`Wall: ${safeWallName}`, pageW - margin, margin + 8, { align: "right" });
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`Dimensions: ${wall.widthCm} x ${wall.heightCm} cm`, pageW - margin, margin + 14, { align: "right" });

  doc.setDrawColor(180);
  doc.setLineWidth(0.3);
  doc.line(margin, margin + headerHeight - 5, pageW - margin, margin + headerHeight - 5);
  doc.setDrawColor(0);

  // === WALL DRAWING ===
  const cmToMm = (v: number) => v * 10;
  const wallWmm = cmToMm(wall.widthCm);
  const wallHmm = cmToMm(wall.heightCm);

  const scale = Math.min(drawW / wallWmm, drawH / wallHmm);
  const originX = margin + (drawW - wallWmm * scale) / 2;
  const originY = margin + headerHeight + (drawH - wallHmm * scale) / 2;

  doc.setFillColor(250, 250, 252);
  doc.rect(originX, originY, wallWmm * scale, wallHmm * scale, "F");
  doc.setLineWidth(0.3);
  doc.setDrawColor(80);
  doc.rect(originX, originY, wallWmm * scale, wallHmm * scale);
  doc.setDrawColor(0);

  for (const op of wall.openings) {
    const x = cmToMm(op.offsetCm) * scale;
    const w = cmToMm(op.widthCm) * scale;
    const y0 = cmToMm(op.kind === "window" ? (op.sillHeightCm ?? 90) : 0) * scale;
    const h = cmToMm(op.heightCm ?? (op.kind === "window" ? 120 : Math.min(wall.heightCm, 210))) * scale;
    doc.setFillColor(230, 230, 230);
    doc.rect(originX + x, originY + (wallHmm * scale) - y0 - h, w, h, "FD");
  }

  for (const r of placed) {
    const x = cmToMm(r.xCm) * scale;
    const y = cmToMm(r.yCm) * scale;
    const w = cmToMm(r.wCm) * scale;
    const h = cmToMm(r.hCm) * scale;
    const drawY = originY + (wallHmm * scale) - y - h;

    if (r.kind === "decor") {
      doc.setFillColor(220, 235, 250);
    } else if (r.kind === "cut") {
      doc.setFillColor(255, 240, 220);
    } else {
      doc.setFillColor(255, 255, 255);
    }
    doc.rect(originX + x, drawY, w, h, "F");
    doc.setLineWidth(0.1);
    doc.setDrawColor(150);
    doc.rect(originX + x, drawY, w, h);
    doc.setDrawColor(0);

    if (w > 8 && h > 4) {
      doc.setFontSize(5);
      doc.setTextColor(120);
      doc.text(
        `${r.wCm.toFixed(0)}x${r.hCm.toFixed(0)}`,
        originX + x + w / 2,
        drawY + h / 2 + 1,
        { align: "center" }
      );
      doc.setTextColor(0);
    }
  }

  // === FOOTER with stats ===
  const footerY = pageH - margin - footerHeight + 5;
  doc.setDrawColor(200);
  doc.setLineWidth(0.3);
  doc.line(margin, footerY - 3, pageW - margin, footerY - 3);
  doc.setDrawColor(0);

  const fullCount = placed.filter(p => p.kind === "tile").length;
  const cutCount = placed.filter(p => p.kind === "cut").length;
  const decorCount = placed.filter(p => p.kind === "decor").length;
  const totalArea = placed.reduce((s, p) => s + p.wCm * p.hCm, 0);

  doc.setFontSize(9);
  doc.text(`Full: ${fullCount}  |  Cut: ${cutCount}  |  Decor: ${decorCount}  |  Total: ${fullCount + cutCount + decorCount}  |  Area: ${(totalArea / 10000).toFixed(2)} m2`, pageW / 2, footerY + 3, { align: "center" });

  doc.setFontSize(7);
  doc.setTextColor(140);
  doc.text("Architectural Center - Eng. Hassan Abdullah Jasim", pageW / 2, footerY + 9, { align: "center" });
  doc.setTextColor(0);

  doc.save(`${fileBase}.pdf`);
}
