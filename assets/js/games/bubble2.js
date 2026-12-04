/* ==========================================================================
   泡泡射击 2 Bubble Shooter 2（道具版 bubble2）
   泡泡龙进阶：道具球 🌈彩虹（万能色）/ 💣炸弹（3×3 连爆）/ ⚡激光（穿透直线）。
   当前球与下一球有 14% 概率为道具球；B 键或按钮与下一球交换。
   达成 800 分提前获得胜利结算；泡泡压过死线为失败。
   ========================================================================== */
(function () {
  'use strict';

  var COLS = 10, CELL = 52, R = 24;
  var TOP = 56, DEADLINE = 552;
  var SHOOT = { x: 280, y: 620 };
  var SPEED = 780;
  var DROP_EVERY = 7;
  var COLORS = ['#ff5d73', '#ffc93c', '#3ec6ff', '#7bffa8', '#c084fc'];
  var TARGET = 800;
  var POWER_TYPES = ['rainbow', 'bomb', 'laser'];

  function colX(c) { return 46 + c * CELL; }
  function rowY(r) { return TOP + R + r * CELL; }

  GameKit.register({
    id: 'bubble2',
    name: { zh: '泡泡射击 2', en: 'Bubble Shooter 2' },
    desc: { zh: '泡泡龙进阶！道具球：彩虹球万能配色、炸弹球 3×3 连爆、激光球穿透整列。B 键可换球，冲上 800 分提前获胜，别让泡泡压过死线！', en: 'Advanced bubble shooter! Power bubbles: rainbow wildcard, 3x3 bomb blast and piercing laser. Swap with B, hit 800 points for an instant win!' },
    genre: { zh: '益智射击', en: 'Puzzle Shooter' },
    icon: '🎯', hue: '#22d3ee',
    tags: [{ zh: '道具', en: 'Power-up' }, { zh: '三消', en: 'Match-3' }],
    plays: 5000, hot: false, isNew: true,
    script: 'assets/js/games/bubble2.js',
    ratio: 'portrait', duration: '2-4 分钟',
    logical: { w: 560, h: 700 },
    touchControls: ['left', 'right', 'a', 'b'],

    create: function (env) {
      var W = env.W, H = env.H, ctx = env.ctx, sfx = env.sfx;
      var grid, cur, next, aim, fly, score, shots, over, ended;
      var parts, floats, lastFireT, prev, swapFlash, laserFlash;
      var dropEvery = DROP_EVERY, colorCount = 5;

      function randColor() { return Math.floor(Math.random() * colorCount); }
      function emptyRow() { var a = [], c; for (c = 0; c < COLS; c++) a.push(null); return a; }
      function mkRow() {
        var a = [], c;
        for (c = 0; c < COLS; c++) a.push({ c: randColor(), p: Math.random() < 0.06 ? POWER_TYPES[Math.floor(Math.random() * 3)] : null });
        return a;
      }
      function gridColors() {
        var s = {}, r, c;
        for (r = 0; r < grid.length; r++)
          for (c = 0; c < grid[r].length; c++)
            if (grid[r][c] && grid[r][c].p !== 'rainbow') s[grid[r][c].c] = 1;
        var a = Object.keys(s).map(Number);
        return a.length ? a : [0, 1, 2, 3, 4].slice(0, colorCount);
      }
      function pickBall() {
        /* 14% 道具球 */
        if (Math.random() < 0.14) {
          return { c: randColor(), p: POWER_TYPES[Math.floor(Math.random() * 3)] };
        }
        var a = gridColors();
        return { c: a[Math.floor(Math.random() * a.length)], p: null };
      }
      function syncHud(extra) {
        env.hud({ score: score, lives: 1, level: grid.length, extra: extra || ('目标 ' + TARGET) });
      }
      function reset() {
        try {
          var gc = window.Store && window.Store.get && window.Store.get().gameConfig;
          var d = gc && gc.difficulty;
          if (d === 'easy') dropEvery = 9;
          else if (d === 'hard') dropEvery = 5;
          else dropEvery = DROP_EVERY;
        } catch (e) { dropEvery = DROP_EVERY; }
        grid = [];
        for (var i = 0; i < 5; i++) grid.push(mkRow());
        cur = pickBall(); next = pickBall();
        aim = 0; fly = null; score = 0; shots = 0;
        over = false; ended = false;
        parts = []; floats = [];
        lastFireT = 0; prev = {}; swapFlash = 0; laserFlash = 0;
        syncHud();
      }
      function addFloat(x, y, txt, color) { floats.push({ x: x, y: y, txt: txt, color: color, t: 1 }); }
      function burst(x, y, color, n) {
        for (var i = 0; i < (n || 8); i++) {
          parts.push({
            x: x, y: y, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.7) * 260,
            r: 3 + Math.random() * 4, c: color, t: 0.55
          });
        }
      }

      /* ---------- 消除 ---------- */
      function neighbors(r, c) {
        var out = [], odd = r % 2 === 1;
        var deltas = odd ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]]
          : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
        for (var i = 0; i < deltas.length; i++) {
          var nr = r + deltas[i][0], nc = c + deltas[i][1];
          if (nr >= 0 && nr < grid.length && nc >= 0 && nc < COLS && grid[nr][nc]) out.push([nr, nc]);
        }
        return out;
      }
      function matchCluster(r, c, color) {
        var seen = {}, stack = [[r, c]], out = [];
        seen[r + '_' + c] = 1;
        while (stack.length) {
          var rc = stack.pop();
          var cell = grid[rc[0]][rc[1]];
          if (!cell) continue;
          var same = color === null || cell.c === color || cell.p === 'rainbow';
          if (!same) continue;
          out.push(rc);
          var nbs = neighbors(rc[0], rc[1]);
          for (var i = 0; i < nbs.length; i++) {
            var k = nbs[i][0] + '_' + nbs[i][1];
            if (!seen[k]) { seen[k] = 1; stack.push(nbs[i]); }
          }
        }
        return out;
      }
      function removeCells(list) {
        var gained = 0;
        for (var i = 0; i < list.length; i++) {
          var rc = list[i];
          var cell = grid[rc[0]][rc[1]];
          if (!cell) continue;
          burst(colX(rc[1]), rowY(rc[0]), COLORS[cell.c % COLORS.length]);
          grid[rc[0]][rc[1]] = null;
          gained++;
        }
        return gained;
      }
      function dropLoose() {
        /* 连通天花板的标 true，其余坠落 */
        var rows = grid.length;
        var mark = [];
        for (var r = 0; r < rows; r++) {
          mark.push([]);
          for (var c = 0; c < COLS; c++) mark[r].push(false);
        }
        var stack = [];
        for (var c0 = 0; c0 < COLS; c0++) if (grid[0][c0]) { mark[0][c0] = true; stack.push([0, c0]); }
        while (stack.length) {
          var rc = stack.pop();
          var nbs = neighbors(rc[0], rc[1]);
          for (var i = 0; i < nbs.length; i++) {
            if (!mark[nbs[i][0]][nbs[i][1]]) { mark[nbs[i][0]][nbs[i][1]] = true; stack.push(nbs[i]); }
          }
        }
        var drop = 0;
        for (var r2 = 0; r2 < rows; r2++) {
          for (var c2 = 0; c2 < COLS; c2++) {
            if (grid[r2][c2] && !mark[r2][c2]) {
              burst(colX(c2), rowY(r2), COLORS[grid[r2][c2].c % COLORS.length]);
              grid[r2][c2] = null;
              drop++;
            }
          }
        }
        return drop;
      }
      function applyPower(cell, r, c) {
        if (!cell || !cell.p) return 0;
        var n = 0, i;
        if (cell.p === 'bomb') {
          var list = [];
          for (var rr = Math.max(0, r - 1); rr <= Math.min(grid.length - 1, r + 1); rr++)
            for (var cc = Math.max(0, c - 1); cc <= Math.min(COLS - 1, c + 1); cc++)
              if (grid[rr][cc]) list.push([rr, cc]);
          n = removeCells(list);
          sfx.play('explosion');
        } else if (cell.p === 'laser') {
          var list2 = [];
          for (var r3 = 0; r3 < grid.length; r3++) if (grid[r3][c]) list2.push([r3, c]);
          n = removeCells(list2);
          laserFlash = 0.35;
          sfx.play('shoot');
        } /* rainbow 无独立效果：作为万能色参与消除 */
        return n;
      }
      function checkWin() {
        if (score >= TARGET && !ended) {
          ended = true; over = true;
          sfx.play('levelup');
          env.win({ score: score + 150, extra: '提前达标 ' + score + '/' + TARGET + ' · 用弹 ' + shots });
        }
      }
      function checkLose() {
        for (var c = 0; c < COLS; c++) {
          if (grid[grid.length - 1] && grid[grid.length - 1][c]) {
            if (rowY(grid.length - 1) >= DEADLINE) {
              if (!ended) {
                ended = true; over = true;
                sfx.play('explosion');
                env.gameOver({ win: false, score: score, extra: '泡泡压过死线 · 得分 ' + score });
              }
              return;
            }
          }
        }
      }

      /* ---------- 发射 ---------- */
      function fire(tx, ty) {
        if (over || ended || fly) return;
        var t = performance.now();
        if (t - lastFireT < 110) return;
        lastFireT = t;
        if (tx !== undefined) {
          var dx = tx - SHOOT.x, dy = ty - SHOOT.y;
          if (dy > -24) dy = -24;
          aim = env.clamp(Math.atan2(dx, -dy), -1.25, 1.25);
        }
        fly = { x: SHOOT.x, y: SHOOT.y, vx: Math.sin(aim) * SPEED, vy: -Math.cos(aim) * SPEED, c: cur.c, p: cur.p };
        cur = next; next = pickBall();
        shots++;
        sfx.play('shoot');
        syncHud('已发射 ' + shots);
        if (shots % dropEvery === 0) {
          grid.unshift(mkRow());
          sfx.play('warn');
          checkLose();
        }
      }
      function swap() {
        if (over || ended || fly) return;
        var t = cur; cur = next; next = t;
        swapFlash = 0.4;
        sfx.play('select');
      }

      /* ---------- 飞行球吸附 ---------- */
      function snap() {
        var r = Math.round((fly.y - TOP - R) / CELL);
        var odd = r % 2 === 1;
        var c = Math.round((fly.x - 46 - (odd ? CELL / 2 : 0)) / CELL);
        r = env.clamp(r, 0, 30);
        c = env.clamp(c, 0, COLS - 1);
        if (grid[r] && grid[r][c]) { /* 被占则找下方近位 */
          for (var rr = r + 1; rr < grid.length + 3; rr++) {
            while (grid.length <= rr) grid.push(emptyRow());
            if (!grid[rr][c]) { r = rr; break; }
          }
        }
        while (grid.length <= r) grid.push(emptyRow());
        grid[r][c] = { c: fly.c, p: fly.p };
        var hitCell = grid[r][c];
        var popped = 0;

        /* 道具球效果 */
        var pn = applyPower(hitCell, r, c);
        if (pn > 0) {
          popped += pn;
          score += pn * 25;
          addFloat(colX(c), rowY(r), hitCell.p === 'bomb' ? '💣 连爆 x' + pn : '⚡ 贯穿 x' + pn, '#fbbf24');
        } else if (fly.p === 'rainbow') {
          /* 彩虹球：找相邻最多的颜色吸同色 */
          var nbs = neighbors(r, c), bestColor = null, bestN = -1, seen = {};
          for (var i = 0; i < nbs.length; i++) {
            var cell = grid[nbs[i][0]][nbs[i][1]];
            if (!cell || cell.p === 'rainbow') continue;
            var k = cell.c;
            if (seen[k]) continue;
            seen[k] = 1;
            var cl = matchCluster(r, c, cell.c);
            if (cl.length >= 2 && cl.length > bestN) { bestN = cl.length; bestColor = cell.c; }
          }
          if (bestColor !== null) {
            var cl2 = matchCluster(r, c, bestColor);
            if (cl2.length >= 2) {
              popped += removeCells(cl2);
              score += cl2.length * 20;
              addFloat(colX(c), rowY(r), '🌈 彩虹消除 x' + cl2.length, '#c084fc');
            }
          }
          if (!popped) { sfx.play('block'); addFloat(colX(c), rowY(r), '彩虹未连色', 'rgba(255,255,255,.7)'); }
          else sfx.play('coin');
        } else {
          var cl3 = matchCluster(r, c, fly.c);
          if (cl3.length >= 3) {
            popped += removeCells(cl3);
            score += cl3.length * 20;
            sfx.play(cl3.length >= 5 ? 'levelup' : 'pop');
            addFloat(colX(c), rowY(r), '+' + cl3.length * 20, '#7bffa8');
          } else {
            sfx.play('block');
          }
        }
        if (popped > 0) {
          var loose = dropLoose();
          if (loose > 0) { score += loose * 30; addFloat(W / 2, rowY(2), '坠落 +' + loose * 30, '#ffd166'); }
        }
        fly = null;
        /* 清理空行 */
        while (grid.length && grid[grid.length - 1].every(function (v) { return !v; })) grid.pop();
        checkLose();
        checkWin();
        syncHud();
      }

      function onPointer(e) {
        var p = env.pointer(e);
        fire(p.x, p.y);
      }
      env.canvas.addEventListener('pointerdown', onPointer);
      var unbindKey = env.onKey(function (e, type) {
        if (type !== 'down' || over || ended) return;
        if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'Enter' || e.code === 'ArrowUp') fire();
        if (e.code === 'KeyB' || e.code === 'KeyK') swap();
      });

      function update(dt) {
        var i;
        for (i = parts.length - 1; i >= 0; i--) {
          var p = parts[i];
          p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt;
          if (p.t <= 0) parts.splice(i, 1);
        }
        for (i = floats.length - 1; i >= 0; i--) {
          var f = floats[i]; f.t -= dt; f.y -= 34 * dt;
          if (f.t <= 0) floats.splice(i, 1);
        }
        if (swapFlash > 0) swapFlash -= dt;
        if (laserFlash > 0) laserFlash -= dt;
        if (over || ended) return;

        if (env.pad.left) { aim -= 2.4 * dt; if (aim < -1.25) aim = -1.25; }
        if (env.pad.right) { aim += 2.4 * dt; if (aim > 1.25) aim = 1.25; }
        if (env.pad.a && !prev.a) fire();
        if (env.pad.b && !prev.b) swap();
        prev.a = env.pad.a; prev.b = env.pad.b;

        if (fly) {
          fly.x += fly.vx * dt;
          fly.y += fly.vy * dt;
          if (fly.x < 44) { fly.x = 44; fly.vx = Math.abs(fly.vx); sfx.play('click'); }
          if (fly.x > 516) { fly.x = 516; fly.vx = -Math.abs(fly.vx); sfx.play('click'); }
          if (fly.y < TOP + R) { snap(); return; }
          /* 撞到已有泡泡 */
          var rr = Math.round((fly.y - TOP - R) / CELL);
          if (rr >= 0 && rr < grid.length) {
            for (var c = 0; c < COLS; c++) {
              if (grid[rr][c]) {
                var dx = fly.x - colX(c), dy = fly.y - rowY(rr);
                if (dx * dx + dy * dy < (R * 2 - 6) * (R * 2 - 6)) { snap(); return; }
              }
            }
          }
        }
      }
      function PLAY_LEFT() { return 44; }
      function PLAY_RIGHT() { return 516; }

      function drawBall(x, y, ball, r, ghost) {
        if (!ball) return;
        ctx.globalAlpha = ghost ? 0.35 : 1;
        if (ball.p === 'rainbow') {
          var g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
          g.addColorStop(0, '#ff5d73'); g.addColorStop(0.35, '#ffc93c');
          g.addColorStop(0.65, '#3ec6ff'); g.addColorStop(1, '#c084fc');
          ctx.fillStyle = g;
        } else {
          ctx.fillStyle = COLORS[ball.c];
        }
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.35, r * 0.34, 0, 7); ctx.fill();
        if (ball.p && ball.p !== 'rainbow') {
          ctx.font = 'bold 17px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fff';
          ctx.fillText(ball.p === 'bomb' ? '💣' : '⚡', x, y + 1);
        }
        ctx.globalAlpha = 1;
      }

      function render() {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#12233d'); g.addColorStop(1, '#0a1526');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

        /* 激光特效 */
        if (laserFlash > 0) {
          ctx.globalAlpha = laserFlash / 0.35 * 0.6;
          ctx.fillStyle = '#7dd3fc';
          ctx.fillRect(PLAY_LEFT() + 6, TOP, PLAY_RIGHT() - PLAY_LEFT() - 12, DEADLINE - TOP);
          ctx.globalAlpha = 1;
        }

        for (var r = 0; r < grid.length; r++)
          for (var c = 0; c < COLS; c++) drawBall(colX(c), rowY(r), grid[r][c], R - 1);

        /* 死线 */
        ctx.strokeStyle = 'rgba(255,93,115,.5)'; ctx.setLineDash([8, 8]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, DEADLINE); ctx.lineTo(W, DEADLINE); ctx.stroke();
        ctx.setLineDash([]);

        /* 瞄准线 */
        if (!fly && !over && !ended) {
          ctx.save();
          ctx.setLineDash([5, 10]);
          ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(SHOOT.x, SHOOT.y);
          ctx.lineTo(SHOOT.x + Math.sin(aim) * 560, SHOOT.y - Math.cos(aim) * 560);
          ctx.stroke();
          ctx.restore();
        }

        /* 飞行球 */
        if (fly) drawBall(fly.x, fly.y, fly, R - 2);

        /* 炮台 + 当前球/下一球 */
        drawBall(SHOOT.x, SHOOT.y, cur, R + 2);
        ctx.fillStyle = 'rgba(255,255,255,.15)';
        ctx.beginPath(); ctx.arc(SHOOT.x, SHOOT.y, R + 8, 0, 7); ctx.fill();
        drawBall(SHOOT.x + 70, SHOOT.y + 8, next, R - 8, true);
        if (swapFlash > 0) {
          ctx.globalAlpha = swapFlash / 0.4;
          ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(SHOOT.x, SHOOT.y, R + 12, 0, 7); ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '12px system-ui'; ctx.textAlign = 'center';
        ctx.fillText('下一球 · B 换', SHOOT.x + 70, SHOOT.y + 40);

        /* 粒子与浮字 */
        for (var i = 0; i < parts.length; i++) {
          var p = parts[i];
          ctx.globalAlpha = Math.max(0, p.t / 0.55);
          ctx.fillStyle = p.c;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (i = 0; i < floats.length; i++) {
          var f = floats[i];
          ctx.globalAlpha = Math.max(0, Math.min(1, f.t * 1.4));
          ctx.fillStyle = f.color; ctx.font = 'bold 18px system-ui';
          ctx.fillText(f.txt, f.x, f.y);
          ctx.globalAlpha = 1;
        }

        /* 顶栏 */
        ctx.fillStyle = 'rgba(6,12,24,.5)'; ctx.fillRect(0, 0, W, TOP);
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '13px system-ui';
        ctx.fillText('得分', 24, 22);
        ctx.fillStyle = '#fde047'; ctx.font = 'bold 20px Consolas, monospace';
        ctx.fillText(score + ' / ' + TARGET, 24, 42);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '13px system-ui';
        ctx.fillText('已发射 ' + shots, W - 24, 42);
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.font = '12px system-ui';
        ctx.fillText('←→ 瞄准 · 点击/空格发射 · B 换球', W / 2, 18);
      }

      reset();
      env.loop(function (dt) { update(dt); render(); });

      env.canvas.__auto = {
        state: function () {
          return {
            score: score, shots: shots, over: over, ended: ended, aim: aim,
            fly: fly, rows: grid.length,
            cur: cur, next: next,
            topRow: grid[0] ? grid[0].filter(Boolean).length : 0,
            lowestY: (function () { for (var r = grid.length - 1; r >= 0; r--) { for (var c = 0; c < COLS; c++) if (grid[r][c]) return rowY(r); } return 0; })()
          };
        },
        fire: function () { fire(); },
        aimTo: function (deg) { aim = env.clamp(deg, -71, 71) * Math.PI / 180; },
        swap: function () { swap(); },
        addScore: function (n) { score += n; checkWin(); },
        hurryDown: function () { grid.unshift(mkRow()); checkLose(); }
      };

      return {
        start: function () { syncHud(); },
        restart: function () { reset(); },
        destroy: function () { unbindKey(); env.canvas.removeEventListener('pointerdown', onPointer); }
      };
    }
  });
})(window);
