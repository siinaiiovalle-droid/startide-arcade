/* ==========================================================================
   打地鼠 2 Whack-a-Mole 2（双锤道具版 whack2）
   4×3 地鼠阵 + 全局挥锤冷却。新鼠种：
   · 🔵 双锤鼠：敲中激活双锤 6 秒，冷却归零连击不停
   · 💣 炸弹鼠：敲中 -40 分并断连击，要放它一马
   得到 500 分立即胜利结算（剩余时间折分）；时间到未达标为失败。
   ========================================================================== */
(function () {
  'use strict';

  var TIME_LIMIT = 40;
  var TARGET = 500;
  var COLS = 4, ROWS = 3, CELL = 112, GAP = 12;
  var CD = 0.32; /* 挥锤冷却（秒） */

  GameKit.register({
    id: 'whack2',
    name: { zh: '打地鼠 2', en: 'Whack-a-Mole 2' },
    desc: { zh: '打地鼠进阶版！4×3 大场地 + 挥锤冷却：敲中蓝色双锤鼠激活 6 秒无冷却双锤狂欢，炸弹鼠千万别碰。冲上 500 分提前获得胜利结算！', en: 'Advanced whack-a-mole! Hit blue duo-moles for 6s of no-cooldown double hammer madness, avoid bomb moles. Reach 500 points for an instant win!' },
    genre: { zh: '休闲反应', en: 'Reflex' },
    icon: '🔨', hue: '#fb923c',
    tags: [{ zh: '手速', en: 'Speed' }, { zh: '道具', en: 'Power-up' }],
    plays: 5000, hot: false, isNew: true,
    script: 'assets/js/games/whack2.js',
    ratio: 'portrait', duration: '1 分钟',
    logical: { w: 560, h: 700 },
    touchControls: ['left', 'right', 'up', 'down', 'a'],

    create: function (env) {
      var W = env.W, H = env.H, ctx = env.ctx, sfx = env.sfx;
      var GW = CELL * COLS + GAP * (COLS - 1);
      var X0 = (W - GW) / 2, Y0 = 190, R = 44;

      var moles, timeLeft, score, hits, combo, maxCombo, over, ended;
      var spawnT, cursor, cd, duoT, floats, prev, lastTick, whackedBombs;

      function holePos(i) {
        var c = i % COLS, r = Math.floor(i / COLS);
        return { x: X0 + c * (CELL + GAP) + CELL / 2, y: Y0 + r * (CELL + GAP) + CELL / 2 };
      }
      function progress() { return 1 - timeLeft / TIME_LIMIT; }
      function addFloat(x, y, txt, color) { floats.push({ x: x, y: y, txt: txt, color: color, t: 1 }); }

      function reset() {
        moles = []; timeLeft = TIME_LIMIT; score = 0; hits = 0;
        combo = 0; maxCombo = 0; over = false; ended = false;
        spawnT = 0.35; cursor = 5; cd = 0; duoT = 0;
        floats = []; prev = {}; lastTick = TIME_LIMIT; whackedBombs = 0;
        syncHud();
      }
      function syncHud() {
        env.hud({
          score: score, lives: 1, level: 1,
          extra: (duoT > 0 ? '⚡双锤 ' + duoT.toFixed(1) + 's · ' : '') +
            '目标 ' + TARGET + ' · ' + Math.ceil(Math.max(0, timeLeft)) + 's'
        });
      }
      function freeHole() {
        var used = {}, i;
        for (i = 0; i < moles.length; i++) if (moles[i].phase !== 'down') used[moles[i].hole] = 1;
        var pool = [];
        for (i = 0; i < COLS * ROWS; i++) if (!used[i]) pool.push(i);
        return pool.length ? pool[Math.floor(Math.random() * pool.length)] : -1;
      }
      function spawn() {
        var h = freeHole();
        if (h < 0) return;
        var stay = (1.1 - progress() * 0.5) * (0.85 + Math.random() * 0.3);
        var roll = Math.random();
        var type = roll < 0.72 ? 'normal' : roll < 0.86 ? 'golden' : roll < 0.94 ? 'duo' : 'bomb';
        moles.push({
          hole: h, phase: 'up', t: 0, rise: 0.11, fall: 0.15,
          stay: Math.max(0.42, stay), type: type, hit: false
        });
      }
      function whack(idx) {
        if (over || ended || cd > 0) return;
        cd = duoT > 0 ? 0 : CD;
        var target = null;
        for (var i = 0; i < moles.length; i++) {
          var m = moles[i];
          if (m.hole === idx && !m.hit && (m.phase === 'up' || m.phase === 'stay')) { target = m; break; }
        }
        if (!target) { combo = 0; sfx.play('block'); return; }
        target.hit = true; target.phase = 'down'; target.t = 0;
        var p = holePos(idx);
        if (target.type === 'bomb') {
          whackedBombs++;
          combo = 0;
          score = Math.max(0, score - 40);
          sfx.play('explosion');
          addFloat(p.x, p.y - 44, '💣 -40', '#ff5d6c');
        } else {
          combo++; maxCombo = Math.max(maxCombo, combo); hits++;
          var base = target.type === 'golden' ? 50 : target.type === 'duo' ? 30 : 10;
          var bonus = target.type === 'normal' ? Math.min(30, (combo - 1) * 5) : 0;
          score += base + bonus;
          if (target.type === 'duo') {
            duoT = 6;
            sfx.play('levelup');
            addFloat(p.x, p.y - 60, '⚡ 双锤 6 秒！', '#38bdf8');
            addFloat(p.x, p.y - 44, '+' + base, '#38bdf8');
          } else {
            sfx.play(target.type === 'golden' ? 'coin' : 'punch');
            addFloat(p.x, p.y - 44, '+' + (base + bonus) + (combo > 2 ? ' x' + combo : ''),
              target.type === 'golden' ? '#ffd166' : '#ff4d9d');
          }
        }
        syncHud();
        /* 双锤期 + 达标：胜利 */
        if (score >= TARGET && !ended) {
          ended = true; over = true;
          sfx.play('levelup');
          env.win({
            score: score + Math.ceil(Math.max(0, timeLeft)) * 8,
            extra: '提前达标！命中 ' + hits + ' · 最高连击 x' + maxCombo
          });
        }
      }
      function timeUp() {
        over = true;
        if (ended) return;
        ended = true;
        env.gameOver({
          win: false, score: score,
          extra: '差 ' + (TARGET - score) + ' 分达标 · 命中 ' + hits + ' · 最高连击 x' + maxCombo + (whackedBombs ? ' · 误炸 ' + whackedBombs : '')
        });
      }

      function update(dt) {
        var i;
        if (cd > 0) cd -= dt;
        if (duoT > 0) duoT = Math.max(0, duoT - dt);
        for (i = floats.length - 1; i >= 0; i--) {
          var f = floats[i]; f.t -= dt / 0.8; f.y -= dt * 52;
          if (f.t <= 0) floats.splice(i, 1);
        }
        for (i = moles.length - 1; i >= 0; i--) {
          var m = moles[i];
          m.t += dt;
          if (m.phase === 'up') { if (m.t >= m.rise) { m.phase = 'stay'; m.t = 0; } }
          else if (m.phase === 'stay') { if (m.t >= m.stay) { m.phase = 'down'; m.t = 0; if (!m.hit && m.type !== 'bomb') combo = 0; } }
          else if (m.phase === 'down') { if (m.t >= m.fall) moles.splice(i, 1); }
        }
        if (over || ended) return;

        /* pad 边沿：A 挥锤 / 方向移动光标 */
        var act = null;
        ['left', 'right', 'up', 'down', 'a'].forEach(function (k) {
          if (env.pad[k] && !prev[k]) act = k;
          prev[k] = env.pad[k];
        });
        if (act === 'a') whack(cursor);
        else if (act) {
          var c = cursor % COLS, r = Math.floor(cursor / COLS);
          if (act === 'left') c = (c + COLS - 1) % COLS;
          else if (act === 'right') c = (c + 1) % COLS;
          else if (act === 'up') r = (r + ROWS - 1) % ROWS;
          else if (act === 'down') r = (r + 1) % ROWS;
          cursor = r * COLS + c;
          sfx.play('rotate');
        }

        spawnT -= dt;
        if (spawnT <= 0) {
          spawn();
          spawnT = Math.max(0.2, (0.85 - progress() * 0.4) * (0.7 + Math.random() * 0.5));
        }

        timeLeft -= dt;
        var tick = Math.max(0, Math.ceil(timeLeft));
        if (tick !== lastTick) {
          lastTick = tick;
          if (tick <= 5 && tick > 0) sfx.play('warn');
          syncHud();
        }
        if (timeLeft <= 0) { timeLeft = 0; timeUp(); }
      }

      function drawMole(m) {
        var p = holePos(m.hole);
        var up = m.phase === 'up' ? m.t / m.rise : (m.phase === 'stay' ? 1 : Math.max(0, 1 - m.t / m.fall));
        if (up <= 0.02) return;
        ctx.save();
        ctx.translate(p.x, p.y + 22 - 58 * up);
        if (m.hit) ctx.scale(1, 0.6);
        var hue = m.type === 'golden' ? '#ffd166' : m.type === 'duo' ? '#38bdf8' : m.type === 'bomb' ? '#4b5563' : '#c8875a';
        if (m.type === 'golden' || m.type === 'duo') { ctx.shadowColor = hue; ctx.shadowBlur = 16; }
        ctx.fillStyle = hue;
        ctx.beginPath(); ctx.ellipse(0, 0, R * 0.8, R * 0.7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#2b1b12';
        ctx.beginPath(); ctx.ellipse(-13, -8, 4.2, 5.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(13, -8, 4.2, 5.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, 11, 6.5, 4.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (m.type === 'golden') { ctx.fillStyle = '#fff8dc'; ctx.font = 'bold 18px system-ui'; ctx.fillText('★', 0, -32); }
        if (m.type === 'duo') { ctx.font = '17px system-ui'; ctx.fillText('⚡', 0, -32); }
        if (m.type === 'bomb') {
          ctx.fillStyle = '#ef4444'; ctx.font = 'bold 17px system-ui';
          ctx.fillText('💣', 0, -30);
        }
        ctx.restore();
      }

      function render() {
        var g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#2a1408'); g.addColorStop(1, '#3a2410');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

        for (var i = 0; i < COLS * ROWS; i++) {
          var p = holePos(i);
          ctx.fillStyle = 'rgba(0,0,0,.45)';
          ctx.beginPath(); ctx.ellipse(p.x, p.y + 8, R, R * 0.6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(p.x, p.y + 8, R, R * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
        }
        moles.forEach(drawMole);

        if (!over && !ended) {
          var cp = holePos(cursor);
          ctx.strokeStyle = duoT > 0 ? 'rgba(56,189,248,.95)' : 'rgba(56,225,255,.9)';
          ctx.lineWidth = 3;
          ctx.shadowColor = duoT > 0 ? 'rgba(56,189,248,.8)' : 'rgba(56,225,255,.7)';
          ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.arc(cp.x, cp.y, R * 0.98, 0, Math.PI * 2); ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = '24px system-ui';
          ctx.fillText(duoT > 0 ? '⚡🔨' : '🔨', cp.x, cp.y - R - 12);
          /* 冷却环 */
          if (cd > 0) {
            ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(cp.x, cp.y, R * 1.12, -Math.PI / 2, -Math.PI / 2 + (1 - cd / CD) * Math.PI * 2);
            ctx.stroke();
          }
        }

        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        floats.forEach(function (f) {
          ctx.globalAlpha = Math.max(0, f.t);
          ctx.fillStyle = f.color; ctx.font = 'bold 21px system-ui';
          ctx.fillText(f.txt, f.x, f.y);
          ctx.globalAlpha = 1;
        });

        /* 顶栏 */
        ctx.fillStyle = 'rgba(6,12,24,.4)'; ctx.fillRect(0, 0, W, 80);
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(249,246,242,.7)'; ctx.font = '13px system-ui';
        ctx.fillText('得分 · 命中 ' + hits, 24, 22);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 26px Consolas, monospace';
        ctx.fillText(String(score) + ' / ' + TARGET, 24, 52);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(249,246,242,.7)'; ctx.font = '13px system-ui';
        ctx.fillText(duoT > 0 ? '⚡双锤 ' + duoT.toFixed(1) + 's' : '剩余时间', W - 24, 22);
        ctx.fillStyle = duoT > 0 ? '#38bdf8' : (timeLeft <= 10 ? '#ff5d6c' : '#ffd166');
        ctx.font = 'bold 26px Consolas, monospace';
        ctx.fillText(Math.ceil(Math.max(0, timeLeft)) + 's', W - 24, 52);
        /* 目标进度条 */
        ctx.fillStyle = 'rgba(255,255,255,.1)';
        env.roundRect(24, 92, W - 48, 8, 4); ctx.fill();
        ctx.fillStyle = '#fb923c';
        env.roundRect(24, 92, Math.min(1, score / TARGET) * (W - 48), 8, 4); ctx.fill();
      }

      reset();

      var unbindKey = env.onKey(function (e, type) {
        if (type !== 'down' || over || ended) return;
        if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'Enter' || e.code === 'NumpadEnter') whack(cursor);
      });

      env.canvas.addEventListener('pointerdown', function (e) {
        var p = env.pointer(e);
        var best = -1, bestD = Infinity;
        for (var i = 0; i < COLS * ROWS; i++) {
          var h = holePos(i);
          var d = Math.pow(p.x - h.x, 2) + Math.pow(p.y - h.y, 2);
          if (d < bestD) { bestD = d; best = i; }
        }
        if (bestD <= Math.pow(CELL / 2 + GAP, 2)) whack(best);
      });

      env.loop(function (dt) { update(dt); render(); });

      env.canvas.__auto = {
        state: function () {
          return {
            score: score, timeLeft: timeLeft, combo: combo, duoT: duoT, cd: cd,
            over: over, ended: ended, cursor: cursor, hits: hits, whackedBombs: whackedBombs,
            moles: moles.map(function (m) { return { hole: m.hole, type: m.type, phase: m.phase, hit: m.hit }; })
          };
        },
        whack: function (i) { whack(i); },
        setCursor: function (i) { cursor = env.clamp(i, 0, COLS * ROWS - 1); },
        spawnAt: function (hole, type) { /* 测试钩子 */
          moles.push({ hole: hole, phase: 'up', t: 0, rise: 0.11, fall: 0.15, stay: 1.2, type: type || 'normal', hit: false });
        },
        hurry: function () { timeLeft = Math.min(timeLeft, 0.3); }
      };

      return {
        start: function () { syncHud(); },
        restart: function () { reset(); },
        destroy: function () { if (unbindKey) unbindKey(); }
      };
    }
  });
})(window);
