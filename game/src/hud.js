// hud.js — everything around the maze: the top score bar (level, timer,
// steps, embers, keys, score), the sidebar objective and lantern-oil gauge,
// the controls footer, and the title / pause / level-complete / game-over
// panels. Text is sized to stay readable when a screenshot shrinks.

import { roundRectPath, drawBrassKey, drawOilFlask, glowDot } from './render.js';

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(s / 60);
  const seconds = s % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function drawTopBar(ctx, game) {
  ctx.fillStyle = 'rgba(13,17,34,0.96)';
  ctx.fillRect(0, 0, 1280, 68);
  ctx.fillStyle = 'rgba(255,217,138,0.4)';
  ctx.fillRect(0, 68, 1280, 2);

  ctx.textAlign = 'left';
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('EMBERWICK', 22, 32);
  ctx.font = '14px Georgia, serif';
  ctx.fillStyle = '#aebadd';
  ctx.fillText(`the lantern maze · ${game.world.theme.name}`, 22, 55);

  const stats = [
    ['LEVEL', String(game.level)],
    ['TIME', formatClock(game.levelTime)],
    ['STEPS', String(game.steps)],
    ['EMBERS', `${game.embersCollected}`],
    ['KEYS', `${game.keysHeld} / ${game.world.recipe.keysNeeded}`],
    ['SCORE', String(game.score)],
  ];
  let x = 400;
  for (const [label, value] of stats) {
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillStyle = '#8fa0cc';
    ctx.fillText(label, x, 26);
    ctx.font = 'bold 27px Georgia, serif';
    ctx.fillStyle = label === 'KEYS' && game.keysHeld >= game.world.recipe.keysNeeded
      ? '#7dffbe' : '#ffffff';
    ctx.fillText(value, x, 57);
    x += Math.max(92, ctx.measureText(value).width + 42);
  }
}

export function drawSidebar(ctx, game, timeSeconds) {
  const x = 928;
  const y = 424;
  ctx.fillStyle = 'rgba(16,20,40,0.92)';
  roundRectPath(ctx, x, y, 336, 252, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.35)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, x, y, 336, 252, 12);
  ctx.stroke();

  // Objective line: always says the next thing worth doing.
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillStyle = '#8fa0cc';
  ctx.fillText('OBJECTIVE', x + 18, y + 28);
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillStyle = '#ffffff';
  wrapText(ctx, objectiveText(game), x + 18, y + 54, 300, 23, 2);

  drawOilGauge(ctx, game, x + 18, y + 108, 300);
  drawCompassGauge(ctx, game, x + 18, y + 158, 300);

  // Run totals, counted across the whole escape.
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#c9d3f2';
  const totals = [
    `Run time  ${formatClock(game.runTime)}`,
    `Total steps  ${game.totalSteps}`,
    `Maze charted  ${Math.round(game.chartedPercent())}%`,
  ];
  totals.forEach((line, i) => ctx.fillText(line, x + 18, y + 196 + i * 21));

  if (game.messageTimer > 0 && game.message) {
    // Toast banner along the bottom of the maze view.
    ctx.font = 'bold 17px Georgia, serif';
    const w = ctx.measureText(game.message).width + 36;
    ctx.fillStyle = 'rgba(10,14,28,0.88)';
    roundRectPath(ctx, 462 - w / 2, 636, w, 34, 17);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,0.6)';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, 462 - w / 2, 636, w, 34, 17);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'center';
    ctx.fillText(game.message, 462, 659);
    ctx.textAlign = 'left';
  }
}

export function objectiveText(game) {
  const needed = game.world.recipe.keysNeeded;
  if (game.keysHeld < needed) {
    const missing = needed - game.keysHeld;
    return missing === 1
      ? 'Find the brass key, then reach the EXIT gate'
      : `Find ${missing} brass keys, then reach the EXIT gate`;
  }
  return 'Gate unlocked — escape through the EXIT!';
}

function drawOilGauge(ctx, game, x, y, w) {
  drawOilFlask(ctx, x + 8, y + 6);
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillStyle = '#c9d3f2';
  ctx.textAlign = 'left';
  ctx.fillText('LANTERN OIL', x + 26, y + 2);
  ctx.textAlign = 'right';
  ctx.fillStyle = game.oil < 25 ? '#ff9a7d' : '#ffffff';
  ctx.fillText(`${Math.ceil(game.oil)}%`, x + w, y + 2);
  ctx.textAlign = 'left';
  gaugeBar(ctx, x, y + 10, w, 14, game.oil / 100,
    game.oil < 25 ? '#ff7d5a' : '#ffc46b');
  if (game.oil < 25) {
    ctx.font = '13px Georgia, serif';
    ctx.fillStyle = '#ff9a7d';
    ctx.fillText('Oil low — find a blue flask!', x, y + 40);
  }
}

function drawCompassGauge(ctx, game, x, y, w) {
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillStyle = '#c9d3f2';
  const ready = game.compassCooldown <= 0;
  ctx.fillText(ready ? 'COMPASS  [Q] ready' : 'COMPASS  [Q] recharging', x, y + 2);
  const fraction = ready ? 1 : 1 - game.compassCooldown / game.compassCooldownMax;
  gaugeBar(ctx, x, y + 10, w, 10, fraction, ready ? '#ffd95a' : '#7d86a8');
}

function gaugeBar(ctx, x, y, w, h, fraction, colour) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fill();
  const filled = Math.max(0, Math.min(1, fraction)) * w;
  if (filled > 2) {
    const gradient = ctx.createLinearGradient(x, 0, x + w, 0);
    gradient.addColorStop(0, colour);
    gradient.addColorStop(1, '#fff3cf');
    ctx.fillStyle = gradient;
    roundRectPath(ctx, x, y, filled, h, h / 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.stroke();
}

export function drawControlsFooter(ctx, game) {
  ctx.fillStyle = 'rgba(13,17,34,0.96)';
  ctx.fillRect(0, 684, 1280, 36);
  ctx.fillStyle = 'rgba(255,217,138,0.4)';
  ctx.fillRect(0, 684, 1280, 2);
  ctx.font = '15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c9d3f2';
  ctx.fillText(
    'WASD / arrows move   ·   Shift sprint (burns oil)   ·   Click maze = walk there   ·   '
    + 'Space chalk mark   ·   Q compass   ·   P pause   ·   M mute',
    640, 707,
  );
}

export function drawTouchPads(ctx, input) {
  if (!input.touchSeen) return;
  ctx.globalAlpha = 0.28;
  for (const pad of input.touchPads) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#10142a';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    const arrow = pad.id === 'up' ? '▲' : pad.id === 'down' ? '▼' : pad.id === 'left' ? '◀' : '▶';
    ctx.fillText(arrow, pad.x, pad.y + 7);
  }
  ctx.globalAlpha = 1;
}

function dimScreen(ctx, alpha) {
  ctx.fillStyle = `rgba(6,8,18,${alpha})`;
  ctx.fillRect(0, 0, 1280, 720);
}

function centredPanel(ctx, w, h) {
  const x = (1280 - w) / 2;
  const y = (720 - h) / 2;
  ctx.fillStyle = 'rgba(15,19,38,0.94)';
  roundRectPath(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.65)';
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, x, y, w, h, 18);
  ctx.stroke();
  return { x, y, w, h };
}

export function drawTitleScreen(ctx, game, timeSeconds) {
  dimScreen(ctx, 0.45);
  const panel = centredPanel(ctx, 720, 520);
  const cx = 640;
  ctx.textAlign = 'center';

  glowDot(ctx, cx, panel.y + 92, 70, 'rgba(255,205,110,0.5)');
  drawTitleLantern(ctx, cx, panel.y + 92, timeSeconds);

  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('EMBERWICK', cx, panel.y + 185);
  ctx.font = 'italic 23px Georgia, serif';
  ctx.fillStyle = '#c9d3f2';
  ctx.fillText('— the lantern maze —', cx, panel.y + 218);

  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = '#ffffff';
  const lines = [
    'You keep the last lantern in a maze that regrows at dusk.',
    'Find the brass key, unlock the EXIT gate, and escape',
    'before your oil runs dry. The map fills as you explore;',
    'embers reward detours, wisps send you back to the start.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, panel.y + 258 + i * 27));

  ctx.font = '16px Georgia, serif';
  ctx.fillStyle = '#aebadd';
  ctx.fillText('WASD / arrows move · Shift sprint · Click = walk there', cx, panel.y + 392);
  ctx.fillText('Space chalk mark · Q compass pulse · P pause · M mute', cx, panel.y + 418);

  const pulse = 0.75 + Math.sin(timeSeconds * 4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillStyle = '#7dffbe';
  ctx.fillText('Press ENTER or click to light the lantern', cx, panel.y + 472);
  ctx.globalAlpha = 1;
}

function drawTitleLantern(ctx, x, y, timeSeconds) {
  const sway = Math.sin(timeSeconds * 2) * 3;
  ctx.save();
  ctx.translate(x + sway, y);
  ctx.strokeStyle = '#8a6a1f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -26, 9, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#3a2c14';
  roundRectPath(ctx, -17, -26, 34, 46, 7);
  ctx.fill();
  const flame = ctx.createRadialGradient(0, -2, 2, 0, -2, 16);
  flame.addColorStop(0, '#fff7dd');
  flame.addColorStop(0.6, '#ffc46b');
  flame.addColorStop(1, '#e07b2a');
  ctx.fillStyle = flame;
  roundRectPath(ctx, -11, -19, 22, 32, 6);
  ctx.fill();
  ctx.restore();
}

export function drawPausePanel(ctx, game) {
  dimScreen(ctx, 0.55);
  const panel = centredPanel(ctx, 460, 260);
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('PAUSED', 640, panel.y + 82);
  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Level ${game.level} · ${game.world.theme.name}`, 640, panel.y + 128);
  ctx.fillText(`Time ${formatClock(game.levelTime)} · Steps ${game.steps} · Score ${game.score}`,
    640, panel.y + 160);
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillStyle = '#7dffbe';
  ctx.fillText('Press P or Esc to keep walking', 640, panel.y + 214);
}

export function drawLevelCompletePanel(ctx, game, timeSeconds) {
  dimScreen(ctx, 0.42);
  const panel = centredPanel(ctx, 620, 470);
  const cx = 640;
  const stats = game.lastLevelStats;
  ctx.textAlign = 'center';
  glowDot(ctx, cx, panel.y + 74, 62, 'rgba(120,255,190,0.45)');
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillStyle = '#7dffbe';
  ctx.fillText(`LEVEL ${stats.level} ESCAPED!`, cx, panel.y + 92);
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillStyle = '#c9d3f2';
  ctx.fillText(`Out of ${stats.themeName} with the lantern still lit`, cx, panel.y + 126);

  const rows = [
    ['Escape time', formatClock(stats.time)],
    ['Steps taken', String(stats.steps)],
    ['Embers gathered', `${stats.embers}  (+${stats.embers * 25})`],
    ['Maze charted', `${Math.round(stats.charted * 100)}%`],
    ['Oil remaining', `${Math.ceil(stats.oilLeft)}%  (+${stats.oilBonus})`],
    ['Time bonus', `+${stats.timeBonus}`],
  ];
  ctx.font = '21px Georgia, serif';
  rows.forEach(([label, value], i) => {
    const y = panel.y + 172 + i * 36;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#aebadd';
    ctx.fillText(label, panel.x + 90, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, panel.x + panel.w - 90, y);
  });

  ctx.textAlign = 'center';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText(`SCORE  ${game.score}`, cx, panel.y + 172 + rows.length * 36 + 8);
  const pulse = 0.75 + Math.sin(timeSeconds * 4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillStyle = '#7dffbe';
  ctx.fillText(`Press ENTER for level ${game.level + 1} — deeper, darker, more wisps`,
    cx, panel.y + panel.h - 30);
  ctx.globalAlpha = 1;
}

export function drawGameOverPanel(ctx, game, timeSeconds) {
  dimScreen(ctx, 0.62);
  const panel = centredPanel(ctx, 600, 430);
  const cx = 640;
  ctx.textAlign = 'center';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillStyle = '#ff9a7d';
  ctx.fillText('THE LANTERN DIED', cx, panel.y + 88);
  ctx.font = '20px Georgia, serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Out of oil in the dark of ' + game.world.theme.name + '.', cx, panel.y + 130);
  const rows = [
    ['Reached level', String(game.level)],
    ['Run time', formatClock(game.runTime)],
    ['Total steps', String(game.totalSteps)],
    ['Embers gathered', String(game.totalEmbers)],
    ['Final score', String(game.score)],
  ];
  ctx.font = '21px Georgia, serif';
  rows.forEach(([label, value], i) => {
    const y = panel.y + 182 + i * 37;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#aebadd';
    ctx.fillText(label, panel.x + 100, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, panel.x + panel.w - 100, y);
  });
  ctx.textAlign = 'center';
  const pulse = 0.75 + Math.sin(timeSeconds * 4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillStyle = '#7dffbe';
  ctx.fillText('Press ENTER to relight and try again', cx, panel.y + panel.h - 34);
  ctx.globalAlpha = 1;
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '';
  let drawn = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + drawn * lineHeight);
      drawn++;
      if (drawn >= maxLines) return;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && drawn < maxLines) ctx.fillText(line, x, y + drawn * lineHeight);
}
