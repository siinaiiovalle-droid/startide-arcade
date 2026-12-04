/* ==========================================================================
   贪吃蛇对战 Snake Duel（snake2）
   同屏竞技：玩家蛇（方向键/WASD/滑动）vs AI 蛇抢食成长。
   撞墙或撞任何蛇身即出局；金色果实 +3 长 +30 分。
   击杀对手或 90 秒终局时更长的一方获胜。竖屏触屏滑动转向。
   ========================================================================== */
(function () {
  'use strict';

  var COLS = 20, TILE = 28, ROWS = 23, TOP = 56;
  var GAME_TIME = 90;

  GameKit.register({
    id: 'snake2',
    name: { zh: '贪吃蛇对战', en: 'Snake Duel' },
    desc: { zh: '同屏蛇王争霸！与 AI 蛇抢食成长，撞墙撞身即出局，金色果实一次长三节。击杀对手或终局更长的一方获胜！', en: 'Duel an AI snake for food! Crash into walls or bodies and you are out. Golden fruit grows 3 segments. Longer snake wins!' },
    genre: { zh: '街机竞技', en: 'Arcade' },
    icon: '🐍', hue: '#a3e635',
    tags: [{ zh: '对战', en: 'Versus' }, { zh: '经典', en: 'Classic' }],
    plays: 5000, hot: false, isNew: true,
    script: 'assets/js/games/snake2.js',
    ratio: 'portrait', duration: '1-2 分钟',
    logical: { w: 560, h: 700 },
    touchControls: ['left', 'right', 'up', 'down'],

    create: function (env) {
      var W = env.W, H = env.H, ctx = env.ctx, sfx = env.sfx;
      var diff = 'normal';
      try {
        var gc = window.Store && window.Store.get && window.Store.get().gameConfig;
        if (gc && gc.difficulty) diff = gc.difficulty;
      } catch (e) { }
      var aiTick = diff === 'easy' ? 0.21 : (diff === 'hard' ? 0.13 : 0.165);

      var pS, aS, dir, queue, food, gold, pAcc, aAcc, score, timeLeft, over, ended, floats, swipe, prev, lastTick, started;

      function mkSnake(x, y, dx, len, color) {
        var b = [];
        for (var i = 0; i < len; i++) b.push({ x: x - dx * i, y: y });
        return { body: b, dir: { x: dx, y: 0 }, color: color, grow: 0 };
      }
      function onBody(s, x, y, skipTail) {
        var n = s.body.length - (skipTail ? 1 : 0);
        for (var i = 0; i < n; i++) if (s.body[i].x === x && s.body[i].y === y) return true;
        return false;
      }
      function occupied(x, y) {
        return onBody(pS, x, y) || onBody(aS, x, y) || (food && food.x === x && food.y === y) || (gold && gold.x === x && gold.y === y);
      }
      function randCell() {
        for (var t = 0; t < 400; t++) {
          var x = Math.floor(Math.random() * COLS), y = Math.floor(Math.random() * ROWS);
          if (!occupied(x, y)) return { x: x, y: y };
        }
        return null;
      }
      function addFloat(txt, color) { floats.push({ txt: txt, color: color, t: 1.1 }); }

      function reset() {
        pS = mkSnake(6, 11, 1, 4, '#38e08a');
        aS = mkSnake(14, 8, -1, 4, '#ff7a59');
        dir = { x: 1, y: 0 }; queue = [];
        pAcc = 0; aAcc = 0; score = 0; timeLeft = GAME_TIME;
        over = false; ended = false; floats = []; swipe = null;
        prev = { up: false, down: false, left: false, right: false };
        lastTick = GAME_TIME;
        started = false;
        food = randCell(); gold = null;
        syncHud();
      }
      function syncHud() {
        env.hud({
          score: score, lives: 1,
          level: pS.body.length,
          extra: '我 ' + pS.body.length + ' · AI ' + aS.body.length + ' · ' + Math.ceil(timeLeft) + 's'
        });
      }
      function steer(d) {
        var last = queue.length ? queue[queue.length - 1] : pS.dir;
        if (d.x === -last.x && d.y === -last.y) return;
        if (d.x === last.x && d.y === last.y) { started = true; return; }
        queue.push(d);
        if (queue.length > 2) queue.shift();
        started = true;
        sfx.play('click');
      }

      /* AI：贪心走向食物，只走安全格（不撞墙/蛇身），顺手避开玩家蛇头前格 */
      function aiStep() {
        if (aS.__trapped) return false;
        var head = aS.body[0];
        var target = gold || food;
        var dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
        var best = null, bestD = Infinity;
        for (var i = 0; i < dirs.length; i++) {
          var d = dirs[i];
          if (d.x === -aS.dir.x && d.y === -aS.dir.y) continue;
          var nx = head.x + d.x, ny = head.y + d.y;
          if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
          if (onBody(aS, nx, ny, true) || onBody(pS, nx, ny)) continue;
          /* 避开玩家蛇头紧邻格（防迎头对撞） */
          var ph = pS.body[0];
          if (Math.abs(nx - ph.x) + Math.abs(ny - ph.y) <= 1) continue;
          var dd = Math.abs(nx - target.x) + Math.abs(ny - target.y);
          if (dd < bestD) { bestD = dd; best = d; }
        }
        if (!best) return false; /* 无路可走 */
        aS.dir = best;
        return true;
      }

      function stepSnake(s, isPlayer) {
        if (isPlayer && queue.length) {
          var nd = queue.shift();
          if (!(nd.x === -s.dir.x && nd.y === -s.dir.y)) s.dir = nd;
        }
        var head = { x: s.body[0].x + s.dir.x, y: s.body[0].y + s.dir.y };
        if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS) return 'wall';
        if (onBody(pS, head.x, head.y, true) || onBody(aS, head.x, head.y, true)) return 'body';
        s.body.unshift(head);
        var ate = null;
        if (food && head.x === food.x && head.y === food.y) ate = 'food';
        else if (gold && head.x === gold.x && head.y === gold.y) ate = 'gold';
        if (ate === 'food') {
          s.grow += 1;
          food = randCell();
          if (isPlayer) { score += 10; sfx.play('eat'); }
          else sfx.play('eat');
        } else if (ate === 'gold') {
          s.grow += 3;
          gold = null;
          if (isPlayer) { score += 30; addFloat('金果实 +3', '#ffd166'); }
          sfx.play('coin');
        } else {
          if (s.grow > 0) s.grow--;
          else s.body.pop();
        }
        /* 吃到后概率刷金果实 */
        if (ate && !gold && Math.random() < 0.22) gold = randCell();
        return null;
      }

      function finish(win, why) {
        if (ended) return;
        ended = true; over = true;
        var total = score + (win ? pS.body.length * 20 : 0);
        if (win) env.win({ score: total, extra: why });
        else env.gameOver({ win: false, score: total, extra: why });
      }

      function onPointer(e) {
        var p = env.pointer(e);
        if (!swipe) { swipe = { x: p.x, y: p.y }; return; }
        var dx = p.x - swipe.x, dy = p.y - swipe.y;
        if (Math.hypot(dx, dy) < 26) return;
        if (Math.abs(dx) > Math.abs(dy)) steer({ x: dx > 0 ? 1 : -1, y: 0 });
        else steer({ x: 0, y: dy > 0 ? 1 : -1 });
        swipe = { x: p.x, y: p.y };
      }
      function onDown(e) { swipe = { x: env.pointer(e).x, y: env.pointer(e).y }; }
      function onUp(e) {
        /* 位移小于阈值视为点按：按相对场区中心的象限转向 */
        if (!swipe) return;
        var p = env.pointer(e);
        var dx = p.x - swipe.x, dy = p.y - swipe.y;
        if (Math.hypot(dx, dy) < 26 && !over && !ended) {
          var cx = p.x - W / 2, cy = p.y - (TOP + H) / 2;
          if (Math.abs(cx) > Math.abs(cy)) steer({ x: cx > 0 ? 1 : -1, y: 0 });
          else steer({ x: 0, y: cy > 0 ? 1 : -1 });
        }
        swipe = null;
      }
      env.canvas.addEventListener('pointerdown', onDown);
      env.canvas.addEventListener('pointermove', function (e) { if (swipe) onPointer(e); });
      env.canvas.addEventListener('pointerup', onUp);

      var unbindKey = env.onKey(function (e, type) {
        if (type !== 'down' || over || ended) return;
        var c = e.code, d = null;
        if (c === 'ArrowUp' || c === 'KeyW') d = { x: 0, y: -1 };
        else if (c === 'ArrowDown' || c === 'KeyS') d = { x: 0, y: 1 };
        else if (c === 'ArrowLeft' || c === 'KeyA') d = { x: -1, y: 0 };
        else if (c === 'ArrowRight' || c === 'KeyD') d = { x: 1, y: 0 };
        if (d) steer(d);
      });

      function update(dt) {
        var i;
        for (i = floats.length - 1; i >= 0; i--) {
          floats[i].t -= dt;
          if (floats[i].t <= 0) floats.splice(i, 1);
        }
        if (over || ended) return;

        var D = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } };
        /* 待机：玩家第一次转向输入后才开跑（时间也不走） */
        if (!started) {
          ['left', 'right', 'up', 'down'].forEach(function (k) {
            if (env.pad[k] && !prev[k]) steer(D[k]);
            prev[k] = env.pad[k];
          });
          return;
        }

        /* pad 边沿转向 */
        ['left', 'right', 'up', 'down'].forEach(function (k) {
          if (env.pad[k] && !prev[k]) steer(D[k]);
          prev[k] = env.pad[k];
        });

        /* 玩家与 AI 交错步进 */
        pAcc += dt;
        var pInt = 0.145;
        while (pAcc >= pInt) {
          pAcc -= pInt;
          var r1 = stepSnake(pS, true);
          if (r1) { sfx.play('explosion'); finish(false, '撞' + (r1 === 'wall' ? '墙' : '身') + '出局 · 长度 ' + pS.body.length); return; }
        }
        aAcc += dt;
        while (aAcc >= aiTick) {
          aAcc -= aiTick;
          if (!aiStep() || stepSnake(aS, false)) {
            sfx.play('levelup');
            addFloat('AI 蛇出局！', '#ffd166');
            finish(true, 'AI 撞毁 · 我方长度 ' + pS.body.length + ' · AI ' + aS.body.length);
            return;
          }
        }

        timeLeft -= dt;
        var tick = Math.max(0, Math.ceil(timeLeft));
        if (tick !== lastTick) {
          lastTick = tick;
          if (tick <= 5 && tick > 0) sfx.play('warn');
          syncHud();
        }
        if (timeLeft <= 0) {
          timeLeft = 0;
          var win = pS.body.length >= aS.body.length;
          finish(win, '终局：我 ' + pS.body.length + ' 节 · AI ' + aS.body.length + ' 节' + (win ? ' · 获胜' : ' · 落败'));
        }
      }

      function drawSnake(s, isPlayer) {
        for (var i = s.body.length - 1; i >= 0; i--) {
          var b = s.body[i];
          var x = b.x * TILE, y = TOP + b.y * TILE;
          var t = 1 - i / (s.body.length + 4);
          ctx.fillStyle = isPlayer
            ? 'rgba(56,' + Math.round(160 + 64 * t) + ',' + Math.round(110 + 50 * t) + ',' + (0.45 + 0.55 * t) + ')'
            : 'rgba(255,' + Math.round(90 + 60 * t) + ',70,' + (0.45 + 0.55 * t) + ')';
          env.roundRect(x + 2, y + 2, TILE - 4, TILE - 4, 7); ctx.fill();
        }
        var h = s.body[0];
        ctx.fillStyle = isPlayer ? '#b7ffcf' : '#ffd0b8';
        env.roundRect(h.x * TILE + 2, TOP + h.y * TILE + 2, TILE - 4, TILE - 4, 7); ctx.fill();
        ctx.fillStyle = '#0a1a12';
        var ex = s.dir.x * 4, ey = s.dir.y * 4;
        ctx.fillRect(h.x * TILE + 8 + ex, TOP + h.y * TILE + 9 + ey, 3, 3);
        ctx.fillRect(h.x * TILE + 16 + ex, TOP + h.y * TILE + 9 + ey, 3, 3);
      }

      function render() {
        ctx.fillStyle = '#101a14'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1;
        for (var gx = 1; gx < COLS; gx++) { ctx.beginPath(); ctx.moveTo(gx * TILE, TOP); ctx.lineTo(gx * TILE, H); ctx.stroke(); }
        for (var gy = 1; gy < ROWS; gy++) { ctx.beginPath(); ctx.moveTo(0, TOP + gy * TILE); ctx.lineTo(W, TOP + gy * TILE); ctx.stroke(); }

        if (food) {
          ctx.fillStyle = '#ff5c6c';
          ctx.beginPath(); ctx.arc(food.x * TILE + TILE / 2, TOP + food.y * TILE + TILE / 2, 9, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.5)';
          ctx.beginPath(); ctx.arc(food.x * TILE + TILE / 2 - 3, TOP + food.y * TILE + TILE / 2 - 3, 2.5, 0, 7); ctx.fill();
        }
        if (gold) {
          ctx.save();
          ctx.translate(gold.x * TILE + TILE / 2, TOP + gold.y * TILE + TILE / 2);
          ctx.rotate(performance.now() / 500);
          ctx.fillStyle = '#ffd166'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 14;
          ctx.fillRect(-8, -8, 16, 16);
          ctx.restore();
        }

        drawSnake(aS, false);
        drawSnake(pS, true);

        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (var i = 0; i < floats.length; i++) {
          var f = floats[i];
          ctx.globalAlpha = Math.max(0, Math.min(1, f.t));
          ctx.fillStyle = f.color; ctx.font = 'bold 22px system-ui';
          ctx.fillText(f.txt, W / 2, 130 - (1.1 - f.t) * 30);
          ctx.globalAlpha = 1;
        }

        /* 顶栏 */
        ctx.fillStyle = 'rgba(6,12,24,.5)'; ctx.fillRect(0, 0, W, TOP);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#38e08a'; ctx.font = 'bold 15px system-ui';
        ctx.fillText('🐍 我 ' + pS.body.length, 24, 22);
        ctx.fillStyle = '#ff7a59';
        ctx.fillText('🤖 AI ' + aS.body.length, 24, 43);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '13px system-ui';
        ctx.fillText(Math.ceil(timeLeft) + 's', W - 24, 22);
        ctx.fillStyle = '#fde047'; ctx.font = 'bold 20px Consolas, monospace';
        ctx.fillText(String(score), W - 24, 42);
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.font = '12px system-ui';
        ctx.fillText('方向键/WASD 或滑动转向 · 金果实 +3 节', W / 2, 18);
      }

      reset();
      env.loop(function (dt) { update(dt); render(); });

      env.canvas.__auto = {
        state: function () {
          return {
            score: score, timeLeft: Math.max(0, timeLeft), over: over, ended: ended,
            pLen: pS.body.length, aLen: aS.body.length, dir: pS.dir,
            food: food, gold: gold,
            pHead: pS.body[0], aHead: aS.body[0]
          };
        },
        steer: function (d) { steer(d); },
        killAi: function () { /* 测试钩子：AI 无路可走 → 出局结算 */
          aS.__trapped = true;
        },
        hurry: function () { timeLeft = Math.min(timeLeft, 0.3); },
        setLen: function (n) { /* 测试钩子：加长玩家蛇 */
          while (pS.body.length < n) pS.body.push(pS.body[pS.body.length - 1]);
        },
        placeFood: function (x, y) { food = { x: x, y: y }; }
      };

      return {
        start: function () { syncHud(); },
        restart: function () { reset(); },
        destroy: function () { if (unbindKey) unbindKey(); env.canvas.__drag2 = false; }
      };
    }
  });
})(window);
