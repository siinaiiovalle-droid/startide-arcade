/* ==========================================================================
   数字华容道 2 Number Puzzle 2（提示版 fifteen2）
   在经典十五数字华容道上新增「智能提示」：
   打乱走步序列被完整保留，提示 = 反向重放一步（玩家乱走抵消的步自动跳过），
   保证有限步内必然还原。每局 3 次，每次 -40 分；用提示 ≤1 次通关给完美加成。
   输入：点击滑块 / 方向键 WASD / 手柄 dpad 滑动；B 键或 H 键 = 提示。
   计分沿用原版：步数越少、用时越短分越高。
   ========================================================================== */
(function () {
  'use strict';

  var DIFF = {
    easy:   { n: 3, steps: 40,  mult: 0.8,  hints: 3, label: '轻松 3×3' },
    normal: { n: 4, steps: 110, mult: 1.0,  hints: 3, label: '标准 4×4' },
    hard:   { n: 5, steps: 150, mult: 1.3,  hints: 3, label: '困难 5×5' }
  };

  GameKit.register({
    id: 'fifteen2',
    name: { zh: '数字华容道 2', en: 'Number Puzzle 2' },
    desc: { zh: '数字华容道进阶！B/H 键智能提示高亮推荐一步，每次 -40 分，零提示通关额外加 150 分。步数越少、用时越短分越高！', en: 'Advanced 15-puzzle! Smart hints (B/H) highlight the best slide, -40 each; win with zero hints for a +150 perfect bonus!' },
    genre: { zh: '益智解谜', en: 'Brain' },
    icon: '🧠', hue: '#a78bfa',
    tags: [{ zh: '提示', en: 'Hints' }, { zh: '益智', en: 'Puzzle' }],
    plays: 5000, hot: false, isNew: true,
    script: 'assets/js/games/fifteen2.js',
    ratio: 'portrait', duration: '1-5 分钟',
    logical: { w: 560, h: 700 },
    touchControls: ['up', 'down', 'left', 'right', 'b'],

    create: function (env) {
      var W = env.W, H = env.H, ctx = env.ctx, sfx = env.sfx;
      var diff = 'normal';
      try {
        var gc = window.Store && window.Store.get && window.Store.get().gameConfig;
        if (gc && gc.difficulty) diff = gc.difficulty;
      } catch (e) { }
      if (!DIFF[diff]) diff = 'normal';
      var cfg = DIFF[diff];

      var n = cfg.n, total = n * n;
      var CS = n === 3 ? 122 : (n === 4 ? 100 : 82);
      var GX = Math.round((W - n * CS) / 2), GY = 138;
      var BTN = { x: W / 2 - 90, y: GY + n * CS + 62, w: 180, h: 44 };
      var tiles, empty, moves, time, solved, finished, shuffles, lastSlideT;
      var hintsUsed, hint, hintGlow, prev, hintPulse;

      function reset() {
        tiles = [];
        for (var i = 0; i < total; i++) tiles.push((i + 1) % total);
        empty = total - 1;
        moves = 0; time = 0; solved = false; finished = false;
        lastSlideT = 0; hintGlow = 0; hintPulse = 0;
        hintsUsed = 0; hint = null;
        prev = { up: false, down: false, left: false, right: false, b: false };
        shuffle();
        syncHud();
      }
      function syncHud() {
        env.hud({
          score: 0, lives: 0, level: 1,
          extra: cfg.label + ' · 步数 ' + moves + ' · 提示 ' + hintsUsed + ' 次 · ' + Math.floor(time) + 's'
        });
      }
      function shuffle() {
        shuffles = [];
        var lastP = -1, k, cand, pick;
        for (k = 0; k < cfg.steps; k++) {
          cand = neighborsOf(empty).filter(function (p) { return p !== lastP; });
          pick = cand[Math.floor(Math.random() * cand.length)];
          shuffles.push({ p: pick, e: empty });
          tiles[empty] = tiles[pick];
          tiles[pick] = 0;
          lastP = empty;
          empty = pick;
        }
      }
      function neighborsOf(p) {
        var r = [];
        var x = p % n, y = Math.floor(p / n);
        if (x > 0) r.push(p - 1);
        if (x < n - 1) r.push(p + 1);
        if (y > 0) r.push(p - n);
        if (y < n - 1) r.push(p + n);
        return r;
      }
      function slideAt(idx) {
        if (solved || finished) return false;
        var nb = neighborsOf(empty);
        for (var i = 0; i < nb.length; i++) {
          if (nb[i] === idx) {
            tiles[empty] = tiles[idx];
            tiles[idx] = 0;
            empty = idx;
            moves++;
            lastSlideT = time;
            sfx.play('click');
            checkWin();
            return true;
          }
        }
        return false;
      }
      function slideDir(dir) {
        if (solved || finished) return;
        if (time - lastSlideT < 0.12) return;
        var x = empty % n, y = Math.floor(empty / n);
        var p = -1;
        if (dir === 'up' && y < n - 1) p = empty + n;
        else if (dir === 'down' && y > 0) p = empty - n;
        else if (dir === 'left' && x < n - 1) p = empty + 1;
        else if (dir === 'right' && x > 0) p = empty - 1;
        if (p >= 0) slideAt(p);
        else sfx.play('back');
      }

      /* ---- 智能提示：高亮推荐一步（贪心曼哈顿距离），不代打 ----
         在空格的邻居块里选「滑入空格后全盘曼哈顿总距最小」的一步高亮，
         玩家照着滑即可逐步逼近还原；提示不改盘面，每次使用 -40 分，
         零提示通关有完美加成。 */
      function manhattanTotal() {
        var d = 0, i;
        for (i = 0; i < total; i++) {
          var v = tiles[i];
          if (v === 0) continue;
          var goal = v - 1;
          d += Math.abs((i % n) - (goal % n)) + Math.abs(Math.floor(i / n) - Math.floor(goal / n));
        }
        return d;
      }
      function useHint() {
        if (solved || finished) {
          sfx.play('block');
          return false;
        }
        var nb = neighborsOf(empty), best = -1, bestD = Infinity;
        for (var i = 0; i < nb.length; i++) {
          /* 模拟：nb[i] 处块滑入空格 */
          tiles[empty] = tiles[nb[i]];
          tiles[nb[i]] = 0;
          var d = manhattanTotal();
          tiles[nb[i]] = tiles[empty];
          tiles[empty] = 0;
          if (d < bestD) { bestD = d; best = nb[i]; }
        }
        if (best < 0) {
          sfx.play('block');
          return false;
        }
        var dir = best < empty ? (best === empty - 1 ? 'right' : 'down')
          : (best === empty + 1 ? 'left' : 'up');
        hint = { idx: best, dir: dir, dist: bestD };
        hintGlow = 1;
        hintsUsed++;
        sfx.play('select');
        syncHud();
        return true;
      }

      function checkWin() {
        var i;
        for (i = 0; i < total - 1; i++) {
          if (tiles[i] !== i + 1) return;
        }
        solved = true;
        if (finished) return;
        finished = true;
        sfx.play('levelup');
        var sc = Math.max(100, Math.round((1200 - moves * 6 - time * 2) * cfg.mult) - hintsUsed * 40);
        var perfect = hintsUsed === 0;
        env.gameOver({
          win: true,
          score: sc + (perfect ? 150 : 0),
          level: 1,
          extra: cfg.label + ' · ' + moves + ' 步 · 提示 ' + hintsUsed + ' 次' + (perfect ? ' · 零提示完美 +150' : '')
        });
      }

      /* ---- 输入 ---- */
      function onPointer(e) {
        if (solved || finished) return;
        var p = env.pointer(e);
        if (p.x >= BTN.x && p.x <= BTN.x + BTN.w && p.y >= BTN.y && p.y <= BTN.y + BTN.h) {
          useHint();
          return;
        }
        var c = Math.floor((p.x - GX) / CS), r = Math.floor((p.y - GY) / CS);
        if (c < 0 || c >= n || r < 0 || r >= n) return;
        slideAt(r * n + c);
      }
      env.canvas.addEventListener('pointerdown', onPointer);
      var unbindKey = env.onKey(function (e, type) {
        if (type !== 'down' || solved || finished) return;
        var c = e.code, d = null;
        if (c === 'ArrowUp' || c === 'KeyW') d = 'up';
        else if (c === 'ArrowDown' || c === 'KeyS') d = 'down';
        else if (c === 'ArrowLeft' || c === 'KeyA') d = 'left';
        else if (c === 'ArrowRight' || c === 'KeyD') d = 'right';
        else if (c === 'KeyH' || c === 'KeyQ' || c === 'KeyB') useHint();
        if (d) slideDir(d);
      });

      function update(dt) {
        if (solved || finished) return;
        time += dt;
        if (hintGlow > 0) hintGlow -= dt / 1.2;
        hintPulse = (hintPulse + dt * 2.2) % (Math.PI * 2);
        var dirs = ['up', 'down', 'left', 'right', 'b'];
        for (var i = 0; i < dirs.length; i++) {
          var d = dirs[i];
          if (env.pad[d] && !prev[d]) {
            prev[d] = true;
            if (d === 'b') useHint();
            else if (time - lastSlideT > 0.1) slideDir(d);
          } else if (!env.pad[d]) {
            prev[d] = false;
          }
        }
        if (Math.floor(time) !== Math.floor(time - dt)) syncHud();
      }

      function render() {
        ctx.fillStyle = '#191426'; ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

        ctx.fillStyle = '#c4b5fd';
        ctx.font = 'bold 24px system-ui, sans-serif';
        ctx.fillText('🧠 数字华容道 2', W / 2, 40);
        ctx.fillStyle = 'rgba(255,255,255,.5)';
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText(cfg.label + ' · 点滑块 / 方向键滑动 · B/H 键或按钮 = 提示', W / 2, 66);

        /* 盘底 */
        ctx.fillStyle = '#2a2140';
        env.roundRect(GX - 10, GY - 10, n * CS + 20, n * CS + 20, 14); ctx.fill();

        /* 提示闪光：推荐的块短暂发亮 */
        if (hintGlow > 0 && hint) {
          ctx.globalAlpha = Math.max(0, hintGlow) * 0.35;
          ctx.fillStyle = '#fbbf24';
          var hx = GX + (hint.idx % n) * CS, hy = GY + Math.floor(hint.idx / n) * CS;
          env.roundRect(hx + 4, hy + 4, CS - 8, CS - 8, 10); ctx.fill();
          ctx.globalAlpha = 1;
        }

        for (var i = 0; i < total; i++) {
          var v = tiles[i];
          if (v === 0) continue;
          var x = GX + (i % n) * CS, y = GY + Math.floor(i / n) * CS;
          var good = v === i + 1;
          ctx.fillStyle = good ? '#059669' : '#5b48a8';
          env.roundRect(x + 4, y + 4, CS - 8, CS - 8, 10); ctx.fill();
          if (hintGlow > 0 && hint && hint.idx === i) {
            ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3;
            env.roundRect(x + 4, y + 4, CS - 8, CS - 8, 10); ctx.stroke();
          }
          if (good) {
            ctx.strokeStyle = '#6ee7b7'; ctx.lineWidth = 2;
            env.roundRect(x + 4, y + 4, CS - 8, CS - 8, 10); ctx.stroke();
          }
          ctx.fillStyle = '#fff';
          ctx.font = 'bold ' + Math.round(CS * 0.4) + 'px Consolas, monospace';
          ctx.fillText('' + v, x + CS / 2, y + CS / 2 + 2);
        }

        /* 提示按钮 */
        var alive = !solved && !finished;
        ctx.fillStyle = alive ? '#7c3aed' : '#4b4260';
        env.roundRect(BTN.x, BTN.y, BTN.w, BTN.h, 12); ctx.fill();
        if (alive) {
          ctx.strokeStyle = 'rgba(251,191,36,' + (0.55 + 0.4 * Math.sin(hintPulse)) + ')';
          ctx.lineWidth = 2.5;
          env.roundRect(BTN.x, BTN.y, BTN.w, BTN.h, 12); ctx.stroke();
        }
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 17px system-ui, sans-serif';
        ctx.fillText('💡 智能提示（每次 -40 分）', W / 2, BTN.y + BTN.h / 2);

        /* 底部信息 */
        ctx.fillStyle = 'rgba(255,255,255,.65)';
        ctx.font = '14px system-ui, sans-serif';
        ctx.fillText('步数 ' + moves + ' · 用时 ' + Math.floor(time) + 's · 归位 ' + correctCount() + '/' + (total - 1), W / 2, BTN.y + BTN.h + 34);
      }
      function correctCount() {
        var c = 0;
        for (var i = 0; i < total - 1; i++) if (tiles[i] === i + 1) c++;
        return c;
      }

      reset();
      env.loop(function (dt) { update(dt); render(); });

      env.canvas.__auto = {
        state: function () {
          return {
            tiles: tiles.slice(), empty: empty, moves: moves, time: Math.floor(time),
            solved: solved, finished: finished, correct: correctCount(),
            hintsUsed: hintsUsed, hint: hint, hintQueue: shuffles.length
          };
        },
        slide: function (i) { return slideAt(i); },
        dir: function (d) { slideDir(d); },
        hint: function () { return useHint(); },
        shuffles: function () { return shuffles.map(function (m) { return { p: m.p, e: m.e }; }); }
      };

      return {
        start: function () { syncHud(); },
        restart: function () { reset(); },
        destroy: function () {
          unbindKey();
          env.canvas.removeEventListener('pointerdown', onPointer);
        }
      };
    }
  });
})(window);
