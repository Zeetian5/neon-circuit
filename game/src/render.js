// Neon Circuit's renderer: a bright neon-arcade maze on deep navy, drawn
// on one canvas. The whole maze is always in frame — thick glowing walls,
// a labelled EXIT portal, yellow power cores, magenta drones and a white
// orb with a light trail — with a big TIME / PAR / MOVES bar on top and a
// side panel whose map fills in only where you have explored. Everything
// is drawn from world state each frame: no images, no fonts, no network.

import { EAST, NORTH, SOUTH, WEST } from './maze.js';
import { formatTime, gateOpen, shardsHeld } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const MAZE_X = 20;
const MAZE_Y = 92;
const MAZE_W = 872;
const MAZE_H = 688;
const PANEL_X = 908;
const PANEL_W = 352;

const INK = '#f8fafc';
const INK_DIM = '#a5b4fc';
const YELLOW = '#fde047';
const MAGENTA = '#f472b6';
const GREEN = '#4ade80';
const RED = '#fb7185';
const FONT = '"Arial Black", Arial, sans-serif';
const FONT_BODY = 'Arial, sans-serif';

/** Clickable menu buttons per screen, shared with input handling. */
export function buttonRects(screen) {
  if (screen === 'title') {
    return [
      { id: 'play', label: '▶  START CIRCUIT 1', x: 440, y: 548, w: 400, h: 64 },
      { id: 'help', label: 'HOW TO PLAY', x: 490, y: 628, w: 300, h: 48 },
    ];
  }
  if (screen === 'levelComplete') {
    return [{ id: 'next', label: 'NEXT CIRCUIT  ▶', x: 470, y: 560, w: 340, h: 58 }];
  }
  if (screen === 'gameOver' || screen === 'victory') {
    return [{ id: 'again', label: '↻  PLAY AGAIN', x: 460, y: 560, w: 360, h: 58 }];
  }
  if (screen === 'paused') {
    return [
      { id: 'resume', label: 'RESUME', x: 490, y: 452, w: 300, h: 54 },
      { id: 'restart', label: 'RESTART CIRCUIT', x: 490, y: 520, w: 300, h: 54 },
      { id: 'title', label: 'BACK TO TITLE', x: 490, y: 588, w: 300, h: 54 },
    ];
  }
  return [];
}

/** Maze geometry: pitch and origin so the whole maze fits its frame. */
function geometry(world) {
  const pitch = Math.min(MAZE_W / world.maze.cols, MAZE_H / world.maze.rows);
  return {
    pitch,
    ox: MAZE_X + (MAZE_W - pitch * world.maze.cols) / 2,
    oy: MAZE_Y + (MAZE_H - pitch * world.maze.rows) / 2,
  };
}

/** Map a canvas point in the maze frame to a maze cell, or null outside. */
export function cellAtPoint(world, px, py) {
  const { pitch, ox, oy } = geometry(world);
  const cellX = Math.floor((px - ox) / pitch);
  const cellY = Math.floor((py - oy) / pitch);
  if (cellX < 0 || cellY < 0 || cellX >= world.maze.cols || cellY >= world.maze.rows) return null;
  return { x: cellX, y: cellY };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const particles = [];
  const trail = [];

  function draw(world, dt = 1 / 60) {
    drainEvents(world);
    updateParticles(dt);
    const pal = world.palette;
    const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    bg.addColorStop(0, pal.sky);
    bg.addColorStop(1, '#05081f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawTopBar(world);
    drawMaze(world);
    drawPanel(world);
    if (world.screen === 'title') drawTitle(world);
    if (world.screen === 'levelComplete') drawSummary(world, 'CIRCUIT CLEAR!');
    if (world.screen === 'victory') drawSummary(world, '🏆 GRID ESCAPED!');
    if (world.screen === 'gameOver') drawGameOver(world);
    if (world.screen === 'paused') drawPaused(world);
    if (world.helpOpen) drawHelp(world);
  }

  function drawTopBar(world) {
    const pal = world.palette;
    panel(0, 0, VIEW_W, 76, '#0d1440');
    ctx.fillStyle = pal.wall;
    ctx.fillRect(0, 74, VIEW_W, 3);
    text('NEON', 24, 50, 34, pal.wall, 'left', FONT);
    text('CIRCUIT', 132, 50, 34, YELLOW, 'left', FONT);
    text(`CIRCUIT ${world.depth}/8 · ${pal.name.toUpperCase()}`, 24, 70, 13, INK_DIM, 'left', FONT_BODY, true);
    const par = world.recipe.parSeconds;
    const over = world.levelTime > par;
    stat(460, 'TIME', formatTime(world.levelTime), over ? RED : INK);
    stat(610, 'PAR', formatTime(par), INK_DIM);
    stat(745, 'MOVES', String(world.levelMoves), INK);
    for (let i = 0; i < 3; i++) drawHeart(925 + i * 52, 40, 17, i < world.hearts);
    text('SCORE', 1248, 30, 13, INK_DIM, 'right', FONT_BODY, true);
    text(world.score.toLocaleString('en-US'), 1248, 62, 30, YELLOW, 'right', FONT);
  }

  function stat(cx, label, value, colour) {
    text(label, cx, 28, 14, INK_DIM, 'center', FONT_BODY, true);
    text(value, cx, 64, 36, colour, 'center', FONT);
  }

  function drawMaze(world) {
    const pal = world.palette;
    const { pitch, ox, oy } = geometry(world);
    const { cols, rows, walls } = world.maze;
    panel(MAZE_X - 6, MAZE_Y - 6, MAZE_W + 12, MAZE_H + 12, '#0a1038');
    ctx.strokeStyle = pal.wall;
    ctx.lineWidth = 2;
    roundRect(MAZE_X - 6, MAZE_Y - 6, MAZE_W + 12, MAZE_H + 12, 14);
    ctx.stroke();
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const seen = world.explored.has(y * cols + x);
        ctx.fillStyle = seen ? ((x + y) % 2 ? pal.floorAlt : pal.floor) : '#10163f';
        ctx.fillRect(ox + x * pitch + 1, oy + y * pitch + 1, pitch - 2, pitch - 2);
      }
    }
    ctx.fillStyle = 'rgba(165,180,252,0.20)';
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= cols; x++) {
        ctx.beginPath();
        ctx.arc(ox + x * pitch, oy + y * pitch, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const segments = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const w = walls[y * cols + x];
        if (w & NORTH) segments.push([x, y, x + 1, y]);
        if (w & WEST) segments.push([x, y, x, y + 1]);
        if (x === cols - 1 && (w & EAST)) segments.push([x + 1, y, x + 1, y + 1]);
        if (y === rows - 1 && (w & SOUTH)) segments.push([x, y + 1, x + 1, y + 1]);
      }
    }
    const wallW = Math.max(5, Math.min(9, pitch * 0.2));
    for (const [width, colour, alpha] of [[wallW + 9, pal.wall, 0.22], [wallW, pal.wall, 1], [Math.max(2, wallW - 4), pal.wallTop, 0.9]]) {
      ctx.strokeStyle = colour;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of segments) {
        ctx.moveTo(ox + x1 * pitch, oy + y1 * pitch);
        ctx.lineTo(ox + x2 * pitch, oy + y2 * pitch);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const centre = (cx, cy) => ({ x: ox + (cx + 0.5) * pitch, y: oy + (cy + 0.5) * pitch });
    drawExit(world, centre(world.gate.x, world.gate.y), pitch);
    for (const core of world.shards) {
      if (!core.taken) drawCore(centre(core.x, core.y), pitch, world.time + core.phase);
    }
    for (const drone of world.wraiths) drawDrone(world, drone, centre(drone.x, drone.y), pitch);
    drawOrb(world, centre(world.player.x, world.player.y), pitch);
    drawParticles();
    if (world.flareFlash > 0) {
      const p = centre(world.player.x, world.player.y);
      const r = (0.55 - world.flareFlash) * 620 + 40;
      ctx.strokeStyle = `rgba(253,224,71,${(world.flareFlash * 1.4).toFixed(3)})`;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (world.messageTime > 0 && world.screen === 'playing') drawMessage(world);
  }

  function drawExit(world, c, pitch) {
    const open = gateOpen(world);
    const pulse = 0.5 + 0.5 * Math.sin(world.time * 3);
    const r = pitch * 0.42;
    const colour = open ? GREEN : MAGENTA;
    const halo = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, pitch * 1.5);
    halo.addColorStop(0, open ? `rgba(74,222,128,${0.45 + pulse * 0.25})` : 'rgba(244,114,182,0.30)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(c.x, c.y, pitch * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(4, pitch * 0.13);
    ctx.setLineDash([pitch * 0.32, pitch * 0.18]);
    ctx.lineDashOffset = -world.time * 26;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = open ? '#dcfce7' : '#3b1030';
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    text(open ? '➜' : '🔒', c.x, c.y + pitch * 0.16, Math.max(13, pitch * 0.42), open ? '#166534' : MAGENTA, 'center', FONT_BODY, true);
    const label = open ? 'EXIT — OPEN!' : 'EXIT';
    // Label above the portal, flipping below it near the maze's top edge;
    // core pips take the opposite side so neither leaves the frame.
    const labelBelow = c.y - r - 30 < MAZE_Y;
    const ly = labelBelow ? c.y + r + 20 : c.y - r - 16;
    ctx.font = `900 15px ${FONT_BODY}`;
    const lw = ctx.measureText(label).width + 22;
    ctx.fillStyle = colour;
    roundRect(c.x - lw / 2, ly - 13, lw, 26, 13);
    ctx.fill();
    text(label, c.x, ly + 5, 15, '#0a0f33', 'center', FONT_BODY, true);
    for (let i = 0; i < world.recipe.shards; i++) {
      drawCoreGlyph(c.x + (i - 1) * 20, labelBelow ? ly + 26 : c.y + r + 15, 7, i < shardsHeld(world));
    }
  }

  function drawCore(c, pitch, time) {
    const bob = Math.sin(time * 2.8) * pitch * 0.06;
    const halo = ctx.createRadialGradient(c.x, c.y + bob, 2, c.x, c.y + bob, pitch * 0.95);
    halo.addColorStop(0, 'rgba(253,224,71,0.55)');
    halo.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(c.x, c.y + bob, pitch * 0.95, 0, Math.PI * 2);
    ctx.fill();
    drawCoreGlyph(c.x, c.y + bob, pitch * 0.34, true);
    if (pitch >= 32) text('CORE', c.x, c.y + pitch * 0.52, 10, YELLOW, 'center', FONT_BODY, true);
  }

  function drawCoreGlyph(x, y, size, lit) {
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + size * 0.72, y);
    ctx.lineTo(x, y + size);
    ctx.lineTo(x - size * 0.72, y);
    ctx.closePath();
    ctx.fillStyle = lit ? YELLOW : 'rgba(100,116,180,0.55)';
    ctx.fill();
    ctx.strokeStyle = lit ? '#fff7cc' : 'rgba(165,180,252,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (lit) {
      ctx.beginPath();
      ctx.moveTo(x, y - size);
      ctx.lineTo(x + size * 0.72, y);
      ctx.lineTo(x, y + size * 0.2);
      ctx.lineTo(x - size * 0.72, y);
      ctx.closePath();
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
    }
  }

  function drawDrone(world, drone, c, pitch) {
    const stunned = drone.stunned > 0;
    const r = pitch * 0.34;
    const hover = Math.sin(world.time * 4 + drone.phase) * 2;
    const halo = ctx.createRadialGradient(c.x, c.y + hover, 2, c.x, c.y + hover, pitch);
    halo.addColorStop(0, stunned ? 'rgba(148,163,184,0.35)' : 'rgba(251,113,133,0.45)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(c.x, c.y + hover, pitch, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(c.x, c.y + hover);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = stunned ? '#64748b' : '#be123c';
    roundRect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56, r * 0.3);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = stunned ? '#cbd5e1' : MAGENTA;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y + hover - r);
    ctx.lineTo(c.x, c.y + hover - r - 8);
    ctx.stroke();
    ctx.fillStyle = stunned ? '#cbd5e1' : RED;
    ctx.beginPath();
    ctx.arc(c.x, c.y + hover - r - 11, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff1f2';
    ctx.beginPath();
    ctx.arc(c.x, c.y + hover, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = stunned ? '#475569' : '#e11d48';
    ctx.beginPath();
    ctx.arc(c.x, c.y + hover, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    if (stunned) text('✦ ✦', c.x, c.y - r - 18, 14, YELLOW, 'center', FONT_BODY, true);
    else if (pitch >= 32) text('DRONE', c.x, c.y + pitch * 0.56, 9, MAGENTA, 'center', FONT_BODY, true);
  }

  function drawOrb(world, c, pitch) {
    const p = world.player;
    trail.push({ x: c.x, y: c.y });
    if (trail.length > 16) trail.shift();
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      const f = i / trail.length;
      ctx.fillStyle = `rgba(34,211,238,${(f * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, pitch * 0.3 * f, 0, Math.PI * 2);
      ctx.fill();
    }
    const blink = p.invulnerable > 0 && Math.floor(world.time * 14) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    const r = pitch * 0.32;
    const halo = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, pitch * 1.25);
    halo.addColorStop(0, 'rgba(253,224,71,0.65)');
    halo.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(c.x, c.y, pitch * 1.25, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(c.x - r * 0.35, c.y - r * 0.35, 2, c.x, c.y, r);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.55, YELLOW);
    body.addColorStop(1, '#f59e0b');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    const ex = p.facing * r * 0.28;
    ctx.fillStyle = '#0a0f33';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(c.x + ex + s * r * 0.34, c.y - r * 0.12, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#0a0f33';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(c.x + ex, c.y + r * 0.18, r * 0.34, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  function drawMessage(world) {
    ctx.font = `900 21px ${FONT_BODY}`;
    const w = ctx.measureText(world.message).width + 44;
    const x = MAZE_X + MAZE_W / 2;
    const y = MAZE_Y + MAZE_H - 34;
    ctx.fillStyle = 'rgba(10,15,51,0.92)';
    roundRect(x - w / 2, y - 24, w, 44, 22);
    ctx.fill();
    ctx.strokeStyle = YELLOW;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(world.message, x, y + 7, 21, INK, 'center', FONT_BODY, true);
  }

  function drawPanel(world) {
    const pal = world.palette;
    const x = PANEL_X;
    panel(x, MAZE_Y - 6, PANEL_W, MAZE_H + 12, '#0d1440');
    ctx.strokeStyle = pal.wall;
    ctx.lineWidth = 2;
    roundRect(x, MAZE_Y - 6, PANEL_W, MAZE_H + 12, 14);
    ctx.stroke();
    const cx = x + PANEL_W / 2;
    text('OBJECTIVE', cx, MAZE_Y + 34, 15, INK_DIM, 'center', FONT_BODY, true);
    text('Collect 3 cores → EXIT opens', cx, MAZE_Y + 64, 20, INK, 'center', FONT_BODY, true);
    text('Dodge the drones!', cx, MAZE_Y + 92, 20, MAGENTA, 'center', FONT_BODY, true);
    for (let i = 0; i < world.recipe.shards; i++) {
      drawCoreGlyph(cx + (i - 1) * 64, MAZE_Y + 138, 24, i < shardsHeld(world));
    }
    text(`CORES  ${shardsHeld(world)} / ${world.recipe.shards}`, cx, MAZE_Y + 184, 19, YELLOW, 'center', FONT_BODY, true);
    const open = gateOpen(world);
    ctx.fillStyle = open ? GREEN : '#3b1030';
    roundRect(x + 36, MAZE_Y + 202, PANEL_W - 72, 44, 22);
    ctx.fill();
    ctx.strokeStyle = open ? GREEN : MAGENTA;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(open ? 'EXIT OPEN — GO!' : 'EXIT LOCKED 🔒', cx, MAZE_Y + 231, 21, open ? '#052e16' : MAGENTA, 'center', FONT_BODY, true);
    const exploredPct = Math.round((world.explored.size / (world.maze.cols * world.maze.rows)) * 100);
    text(`MAP — EXPLORED ${exploredPct}%`, cx, MAZE_Y + 282, 16, INK_DIM, 'center', FONT_BODY, true);
    drawMinimap(world, x + 36, MAZE_Y + 296, PANEL_W - 72, 196);
    const pulseReady = world.flareCooldown <= 0;
    text(pulseReady ? 'PULSE READY — SPACE' : `PULSE ${world.flareCooldown.toFixed(0)}s`, x + 36, MAZE_Y + 530, 16, pulseReady ? YELLOW : INK_DIM, 'left', FONT_BODY, true);
    meter(x + 36, MAZE_Y + 542, PANEL_W - 72, 14, pulseReady ? 1 : 1 - world.flareCooldown / 9, YELLOW);
    text('DASH — HOLD SHIFT', x + 36, MAZE_Y + 584, 16, INK_DIM, 'left', FONT_BODY, true);
    meter(x + 36, MAZE_Y + 596, PANEL_W - 72, 14, world.player.stamina, '#22d3ee');
    text('WASD / ←↑↓→ move · click = walk there', cx, MAZE_Y + 648, 15, INK_DIM, 'center', FONT_BODY, true);
    text('P pause · H help · R restart · M mute', cx, MAZE_Y + 674, 15, INK_DIM, 'center', FONT_BODY, true);
  }

  function drawMinimap(world, x, y, w, h) {
    const { cols, rows, walls } = world.maze;
    const pitch = Math.min(w / cols, h / rows);
    const ox = x + (w - pitch * cols) / 2;
    const oy = y + (h - pitch * rows) / 2;
    ctx.fillStyle = '#070c2e';
    roundRect(x - 6, y - 6, w + 12, h + 12, 10);
    ctx.fill();
    for (let cy = 0; cy < rows; cy++) {
      for (let cx2 = 0; cx2 < cols; cx2++) {
        if (!world.explored.has(cy * cols + cx2)) continue;
        ctx.fillStyle = '#1e2a6e';
        ctx.fillRect(ox + cx2 * pitch, oy + cy * pitch, pitch, pitch);
      }
    }
    ctx.strokeStyle = world.palette.wall;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let cy = 0; cy < rows; cy++) {
      for (let cx2 = 0; cx2 < cols; cx2++) {
        if (!world.explored.has(cy * cols + cx2)) continue;
        const wl = walls[cy * cols + cx2];
        if (wl & NORTH) { ctx.moveTo(ox + cx2 * pitch, oy + cy * pitch); ctx.lineTo(ox + (cx2 + 1) * pitch, oy + cy * pitch); }
        if (wl & WEST) { ctx.moveTo(ox + cx2 * pitch, oy + cy * pitch); ctx.lineTo(ox + cx2 * pitch, oy + (cy + 1) * pitch); }
        if (wl & EAST) { ctx.moveTo(ox + (cx2 + 1) * pitch, oy + cy * pitch); ctx.lineTo(ox + (cx2 + 1) * pitch, oy + (cy + 1) * pitch); }
        if (wl & SOUTH) { ctx.moveTo(ox + cx2 * pitch, oy + (cy + 1) * pitch); ctx.lineTo(ox + (cx2 + 1) * pitch, oy + (cy + 1) * pitch); }
      }
    }
    ctx.stroke();
    for (const core of world.shards) {
      if (core.taken || !world.explored.has(core.y * cols + core.x)) continue;
      drawCoreGlyph(ox + (core.x + 0.5) * pitch, oy + (core.y + 0.5) * pitch, 5, true);
    }
    if (world.explored.has(world.gate.y * cols + world.gate.x) || gateOpen(world)) {
      ctx.fillStyle = gateOpen(world) ? GREEN : MAGENTA;
      ctx.beginPath();
      ctx.arc(ox + (world.gate.x + 0.5) * pitch, oy + (world.gate.y + 0.5) * pitch, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = YELLOW;
    ctx.beginPath();
    ctx.arc(ox + (world.player.x + 0.5) * pitch, oy + (world.player.y + 0.5) * pitch, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  function overlay(alpha = 0.72) {
    ctx.fillStyle = `rgba(5,8,31,${alpha})`;
    ctx.fillRect(0, 76, VIEW_W, VIEW_H - 76);
  }

  function drawTitle(world) {
    overlay(0.66);
    const pal = world.palette;
    text('NEON', 640, 228, 92, pal.wall, 'center', FONT);
    text('CIRCUIT', 640, 322, 92, YELLOW, 'center', FONT);
    text('Charge cores · Dodge drones · Escape the grid', 640, 374, 25, INK, 'center', FONT_BODY, true);
    text('◆ Collect 3 power cores to open the EXIT', 640, 434, 24, YELLOW, 'center', FONT_BODY, true);
    text('◆ Drones hunt you — a touch costs a heart (you have 3)', 640, 472, 24, MAGENTA, 'center', FONT_BODY, true);
    text('◆ SPACE pulses: stuns drones + reveals the map', 640, 510, 24, '#22d3ee', 'center', FONT_BODY, true);
    drawButtons(world, 'title');
    text('8 circuits · every run timed vs par and counted in moves', 640, 724, 18, INK_DIM, 'center', FONT_BODY, true);
  }

  function drawSummary(world, heading) {
    overlay(0.62);
    const run = world.lastRun ?? { time: world.levelTime, moves: world.levelMoves, par: world.recipe.parSeconds, timeBonus: 0, heartBonus: 0 };
    card(400, 196, 480, 340);
    text(heading, 640, 268, 44, GREEN, 'center', FONT);
    text(`Circuit ${world.depth} · ${world.palette.name}`, 640, 308, 21, INK_DIM, 'center', FONT_BODY, true);
    const rows = [
      ['TIME', `${formatTime(run.time)}  (par ${formatTime(run.par)})`],
      ['MOVES', String(run.moves)],
      ['TIME BONUS', `+${run.timeBonus}`],
      ['HEART BONUS', `+${run.heartBonus}`],
      ['SCORE', world.score.toLocaleString('en-US')],
    ];
    rows.forEach(([label, value], i) => {
      const y = 356 + i * 36;
      text(label, 470, y, 19, INK_DIM, 'left', FONT_BODY, true);
      text(value, 810, y, 21, i === rows.length - 1 ? YELLOW : INK, 'right', FONT_BODY, true);
    });
    drawButtons(world, world.screen);
  }

  function drawGameOver(world) {
    overlay(0.7);
    card(400, 220, 480, 300);
    text('SIGNAL LOST', 640, 300, 48, RED, 'center', FONT);
    text(`The drones got you on circuit ${world.depth}.`, 640, 348, 22, INK, 'center', FONT_BODY, true);
    text(`SCORE  ${world.score.toLocaleString('en-US')}`, 640, 404, 28, YELLOW, 'center', FONT);
    text(`TIME ${formatTime(world.totalTime)} · MOVES ${world.totalMoves}`, 640, 448, 20, INK_DIM, 'center', FONT_BODY, true);
    drawButtons(world, 'gameOver');
  }

  function drawPaused(world) {
    overlay(0.66);
    text('⏸ PAUSED', 640, 400, 52, INK, 'center', FONT);
    drawButtons(world, 'paused');
  }

  function drawHelp(world) {
    overlay(0.78);
    card(340, 170, 600, 470);
    text('HOW TO PLAY', 640, 238, 40, YELLOW, 'center', FONT);
    const lines = [
      ['Move', 'WASD / arrow keys, or click a corridor'],
      ['Dash', 'Hold SHIFT (stamina drains)'],
      ['Pulse', 'SPACE — stuns drones, reveals map'],
      ['Goal', 'Collect 3 cores, then reach the EXIT'],
      ['Drones', 'A touch costs 1 of your 3 hearts'],
      ['Map', 'Fills in only where you explore'],
      ['Score', 'Beat par time, keep hearts, advance'],
      ['Keys', 'P pause · H help · R restart · M mute'],
    ];
    lines.forEach(([label, value], i) => {
      const y = 292 + i * 42;
      text(label.toUpperCase(), 400, y, 19, world.palette.wall, 'left', FONT_BODY, true);
      text(value, 540, y, 19, INK, 'left', FONT_BODY, true);
    });
    text('Press H or click to close', 640, 614, 17, INK_DIM, 'center', FONT_BODY, true);
  }

  function drawButtons(world, screen) {
    for (const b of buttonRects(screen)) {
      const hover = world.hoverButton === b.id;
      ctx.fillStyle = hover ? YELLOW : world.palette.wall;
      roundRect(b.x, b.y, b.w, b.h, 16);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 9, 25, '#0a0f33', 'center', FONT);
    }
  }

  function drainEvents(world) {
    for (const e of world.events.splice(0)) {
      if (e.type === 'shard') burst(world, e.x, e.y, YELLOW, 22);
      else if (e.type === 'hurt') burst(world, e.x, e.y, RED, 18);
      else if (e.type === 'flare') burst(world, e.x, e.y, '#22d3ee', 26);
      else if (e.type === 'gate') burst(world, world.gate.x, world.gate.y, GREEN, 40);
    }
  }

  function burst(world, cx, cy, colour, n) {
    const { pitch, ox, oy } = geometry(world);
    const x = ox + (cx + 0.5) * pitch;
    const y = oy + (cy + 0.5) * pitch;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 60 + Math.random() * 170;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7, colour });
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / 0.7);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHeart(x, y, size, full) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.85);
    ctx.bezierCurveTo(-size * 1.5, -size * 0.1, -size * 0.72, -size * 1.15, 0, -size * 0.42);
    ctx.bezierCurveTo(size * 0.72, -size * 1.15, size * 1.5, -size * 0.1, 0, size * 0.85);
    ctx.fillStyle = full ? RED : 'rgba(100,116,180,0.35)';
    ctx.fill();
    ctx.strokeStyle = full ? '#fecdd3' : 'rgba(165,180,252,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function meter(x, y, w, h, frac, colour) {
    ctx.fillStyle = '#1e2a6e';
    roundRect(x, y, w, h, h / 2);
    ctx.fill();
    if (frac > 0.01) {
      ctx.fillStyle = colour;
      roundRect(x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2);
      ctx.fill();
    }
  }

  function panel(x, y, w, h, colour) {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  }

  function card(x, y, w, h) {
    ctx.fillStyle = 'rgba(13,20,64,0.96)';
    roundRect(x, y, w, h, 20);
    ctx.fill();
    ctx.strokeStyle = YELLOW;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function text(str, x, y, size, colour, align = 'left', font = FONT_BODY, bold = false) {
    ctx.font = `${bold || font === FONT ? '900 ' : ''}${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = colour;
    ctx.fillText(str, x, y);
  }

  return { draw };
}
