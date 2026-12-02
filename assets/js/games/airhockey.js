/* ==========================================================================
   桌上冰球 Air Hockey
   竖屏冰桌：拖动/方向键/手柄控制底部球拍，把冰球打进对面球门。
   先得 7 分获胜；AI 速度与预判随难度递增。冰球有摩擦，撞墙反弹。
   ========================================================================== */
(function () {
  'use strict';

  var DIFF = {
    easy:   { ai: 300, predict: 0.25, label: '轻松' },
    normal: { ai: 420, predict: 0.5,  label: '标准' },
    hard:   { ai: 560, predict: 0.75, label: '困难' }
  };
  var WIN_SCORE = 7;
  var TABLE = { x: 30, y: 30, w: 500, h: 640 };
  var GOAL_W = 170;
  var PUCK_R = 17, PAD_R = 38;
  var FRICTION = 0.9955, MAX_PUCK_SPEED = 980;

  GameKit.register({
    id: 'airhockey',
    name: { zh: '桌上冰球', en: 'Air Hockey' },
    desc: { zh: '经典桌上冰球对决！拖动球拍拦截冰球并反击，把球打进对面球门。先得 7 分者获胜——AI 的手速可不慢！', en: 'Classic air hockey duel! Drag your mallet to block and strike, shoot the puck into the goal. First to 7 wins!' },
    genre: { zh: '街机竞技', en: 'Arcade' },
    icon: '🥌', hue: '#0ea5e9',
    tags: [{ zh: '对战', en: 'Versus' }, { zh: '手感', en: 'Skill' }],
    plays: 5000, hot: false, isNew: true,
    script: 'assets/js/games/airhockey.js',
    ratio: 'portrait', duration: '1-3 分钟',
    logical: { w: 560, h: 700 },
    touchControls: ['left', 'right', 'a'],

    create: function (env) {
      var W = env.W, H = env.H, ctx = env.ctx, sfx = env.sfx;
      var diff = 'normal';
      try {
        var gc = window.Store && window.Store.get && window.Store.get().gameConfig;
        if (gc && gc.difficulty) diff = gc.difficulty;
      } catch (e) { }
      if (!DIFF[diff]) diff = 'normal';
      var cfg = DIFF[diff];

      var you, ai, puck, scoreYou, scoreAi, over, ended, prevPad, flash, rally;
      var padCd = 0; /* 键盘移动方向切换去重（ms） */

      function resetRound(dir) {
        puck.x = W / 2; puck.y = H / 2;
        puck.vx = 0; puck.vy = 0;
        /* 得分方获得发球权，球稍偏向对方 */
        puck.vy = (dir === 'ai' ? 1 : -1) * 240;
        puck.vx = env.rand(-120, 120);
        you.x = W / 2; you.y = TABLE.y + TABLE.h - 70;
        you.vx = 0; you.vy = 0;
        ai.x = W / 2; ai.y = TABLE.y + 70;
        ai.vx = 0; ai.vy = 0;
        rally = 0;
      }
      function reset() {
        you = { x: W / 2, y: TABLE.y + TABLE.h - 70, vx: 0, vy: 0 };
        ai = { x: W / 2, y: TABLE.y + 70, vx: 0, vy: 0 };
        puck = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
        scoreYou = 0; scoreAi = 0;
        over = false; ended = false; prevPad = {}; flash = 0; rally = 0; padCd = 0;
        syncHud();
      }
      function syncHud() {
        env.hud({
          score: scoreYou * 100 + Math.max(0, rally),
          lives: 0, level: 1,
          extra: cfg.label + ' · ' + scoreYou + ' : ' + scoreAi + ' · 先到 ' + WIN_SCORE
        });
      }
      function finish(win) {
        if (ended) return;
        ended = true; over = true;
        var total = scoreYou * 100 + (win ? 300 : 0) + Math.max(0, scoreYou - scoreAi) * 60;
        if (win) env.win({ score: total, extra: cfg.label + ' · ' + scoreYou + ' : ' + scoreAi + ' 获胜！' });
        else env.gameOver({ win: false, score: total, extra: cfg.label + ' · ' + scoreYou + ' : ' + scoreAi + ' 惜败' });
      }
      function goal(who) {
        if (over) return;
        if (who === 'you') { scoreYou++; sfx.play('coin'); flash = 0.5; }
        else { scoreAi++; sfx.play('warn'); flash = 0.5; }
        syncHud();
        if (scoreYou >= WIN_SCORE) { finish(true); return; }
        if (scoreAi >= WIN_SCORE) { finish(false); return; }
        resetRound(who === 'you' ? 'ai' : 'you');
      }

      /* ---- 球拍碰撞：把球弹开并继承球拍速度 ---- */
      function collide(pad, isTop) {
        var dx = puck.x - pad.x, dy = puck.y - pad.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > PUCK_R + PAD_R || dist === 0) return;
        var nx = dx / dist, ny = dy / dist;
        /* 推出重叠 */
        puck.x = pad.x + nx * (PUCK_R + PAD_R + 0.5);
        puck.y = pad.y + ny * (PUCK_R + PAD_R + 0.5);
        /* 相对速度沿法线反弹 */
        var rvx = puck.vx - pad.vx, rvy = puck.vy - pad.vy;
        var vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          puck.vx -= 1.7 * vn * nx;
          puck.vy -= 1.7 * vn * ny;
        }
        rally++;
        if (rally % 2 === 0) env.score(scoreYou * 100 + rally);
        sfx.play('punch');
        limitPuck();
      }
      function limitPuck() {
        var sp = Math.sqrt(puck.vx * puck.vx + puck.vy * puck.vy);
        if (sp > MAX_PUCK_SPEED) { puck.vx *= MAX_PUCK_SPEED / sp; puck.vy *= MAX_PUCK_SPEED / sp; }
      }

      /* ---- 输入：拖动球拍（指针 y 限制在下半场） ---- */
      function dragTo(p) {
        if (over) return;
        var nx = env.clamp(p.x, TABLE.x + PAD_R, TABLE.x + TABLE.w - PAD_R);
        var ny = env.clamp(p.y, H / 2 + 24, TABLE.y + TABLE.h - PAD_R);
        you.vx = (nx - you.x) * 26;
        you.vy = (ny - you.y) * 26;
        you.x = nx; you.y = ny;
      }
      function onDown(e) { dragTo(env.pointer(e)); }
      function onMove(e) { if (env.canvas.__dragging) dragTo(env.pointer(e)); }
      env.canvas.addEventListener('pointerdown', function (e) { env.canvas.__dragging = true; onDown(e); });
      env.canvas.addEventListener('pointermove', onMove);
      env.canvas.addEventListener('pointerup', function () { env.canvas.__dragging = false; });

      var offKey = env.onKey(function (e, type) {
        if (over || type !== 'down') return;
        if (e.code === 'KeyR') reset();
      });

      /* 键盘左右：持续位移 + 上下小幅；手柄 pad 同步（engine 已映射方向键+WASD） */
      function keyMove(dt) {
        if (over) return;
        var dx = 0, dy = 0;
        if (env.pad.left) dx -= 1;
        if (env.pad.right) dx += 1;
        if (env.pad.up) dy -= 1;
        if (env.pad.down) dy += 1;
        if (dx || dy) {
          var sp = 520 * dt;
          var nx = env.clamp(you.x + dx * sp, TABLE.x + PAD_R, TABLE.x + TABLE.w - PAD_R);
          var ny = env.clamp(you.y + dy * sp, H / 2 + 24, TABLE.y + TABLE.h - PAD_R);
          you.vx = (nx - you.x) / Math.max(dt, 0.001);
          you.vy = (ny - you.y) / Math.max(dt, 0.001);
          you.x = nx; you.y = ny;
        } else {
          you.vx *= 0.8; you.vy *= 0.8;
        }
      }

      function aiMove(dt) {
        if (over) return;
        /* 预测球到达 AI 半场时的 x */
        var tx = puck.x, ty = puck.y;
        if (cfg.predict > 0 && puck.vy < 0) {
          var t = (ai.y - puck.y) / puck.vy;
          if (t > 0 && t < 1.2) tx = puck.x + puck.vx * t * cfg.predict;
        } else {
          tx = W / 2; /* 回防中路 */
        }
        tx = env.clamp(tx, TABLE.x + PAD_R, TABLE.x + TABLE.w - PAD_R);
        var ty2 = puck.vy < 0 ? env.clamp(puck.y - 6, TABLE.y + PAD_R, H / 2 - 30) : TABLE.y + 70;
        var dx = tx - ai.x, dy = ty2 - ai.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d > 4) {
          var sp = Math.min(cfg.ai * dt, d);
          ai.vx = dx / d * cfg.ai; ai.vy = dy / d * cfg.ai;
          ai.x += dx / d * sp; ai.y += dy / d * sp;
        } else { ai.vx = 0; ai.vy = 0; }
        ai.x = env.clamp(ai.x, TABLE.x + PAD_R, TABLE.x + TABLE.w - PAD_R);
        ai.y = env.clamp(ai.y, TABLE.y + PAD_R, H / 2 - 30);
      }

      function puckStep(dt) {
        if (over) return;
        puck.x += puck.vx * dt;
        puck.y += puck.vy * dt;
        puck.vx *= FRICTION; puck.vy *= FRICTION;
        /* 左右墙 */
        if (puck.x < TABLE.x + PUCK_R) { puck.x = TABLE.x + PUCK_R; puck.vx = Math.abs(puck.vx) * 0.92; sfx.play('bounce'); }
        if (puck.x > TABLE.x + TABLE.w - PUCK_R) { puck.x = TABLE.x + TABLE.w - PUCK_R; puck.vx = -Math.abs(puck.vx) * 0.92; sfx.play('bounce'); }
        /* 上下墙（避开球门口） */
        var gl = (TABLE.x + TABLE.w - GOAL_W) / 2, gr = gl + GOAL_W;
        if (puck.y < TABLE.y + PUCK_R) {
          if (puck.x > gl && puck.x < gr) {
            if (puck.y < TABLE.y - PUCK_R) goal('you');
          } else { puck.y = TABLE.y + PUCK_R; puck.vy = Math.abs(puck.vy) * 0.92; sfx.play('bounce'); }
        }
        if (puck.y > TABLE.y + TABLE.h - PUCK_R) {
          if (puck.x > gl && puck.x < gr) {
            if (puck.y > TABLE.y + TABLE.h + PUCK_R) goal('ai');
          } else { puck.y = TABLE.y + TABLE.h - PUCK_R; puck.vy = -Math.abs(puck.vy) * 0.92; sfx.play('bounce'); }
        }
        collide(you, false);
        collide(ai, true);
      }

      function update(dt) {
        if (over) return;
        keyMove(dt);
        aiMove(dt);
        puckStep(dt);
        if (flash > 0) flash -= dt;
      }

      function render() {
        ctx.fillStyle = '#0b2239';
        ctx.fillRect(0, 0, W, H);
        /* 冰桌 */
        ctx.fillStyle = '#123a5c';
        ctx.fillRect(TABLE.x, TABLE.y, TABLE.w, TABLE.h);
        ctx.fillStyle = '#0f2f4a';
        ctx.fillRect(TABLE.x, TABLE.y, TABLE.w, TABLE.h / 2);
        /* 中圈 */
        ctx.strokeStyle = 'rgba(255,255,255,.25)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(W / 2, H / 2, 64, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(TABLE.x, H / 2); ctx.lineTo(TABLE.x + TABLE.w, H / 2); ctx.stroke();
        /* 球门 */
        var gl = (TABLE.x + TABLE.w - GOAL_W) / 2;
        ctx.fillStyle = flash > 0 ? 'rgba(253,224,71,.55)' : 'rgba(255,255,255,.15)';
        ctx.fillRect(gl - 6, TABLE.y - 6, GOAL_W + 12, 8);
        ctx.fillRect(gl - 6, TABLE.y + TABLE.h - 2, GOAL_W + 12, 8);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,.5)';
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.fillText('AI ' + scoreAi, W / 2, 14);
        ctx.fillText(scoreYou + ' 你', W / 2, TABLE.y + TABLE.h + 16);

        /* 球拍 */
        ctx.beginPath(); ctx.arc(ai.x, ai.y, PAD_R, 0, Math.PI * 2);
        ctx.fillStyle = '#f472b6'; ctx.fill();
        ctx.beginPath(); ctx.arc(ai.x, ai.y, PAD_R - 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fill();
        ctx.beginPath(); ctx.arc(you.x, you.y, PAD_R, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8'; ctx.fill();
        ctx.beginPath(); ctx.arc(you.x, you.y, PAD_R - 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fill();

        /* 冰球 + 拖尾 */
        ctx.beginPath(); ctx.arc(puck.x, puck.y, PUCK_R + 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fill();
        ctx.beginPath(); ctx.arc(puck.x, puck.y, PUCK_R, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a'; ctx.fill();
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3; ctx.stroke();
      }

      reset();
      env.loop(function (dt) { update(dt); render(); });

      env.canvas.__auto = {
        state: function () {
          return {
            scoreYou: scoreYou, scoreAi: scoreAi, over: over, rally: rally,
            you: { x: you.x, y: you.y }, ai: { x: ai.x, y: ai.y },
            puck: { x: puck.x, y: puck.y, vx: puck.vx, vy: puck.vy }
          };
        },
        dragTo: function (x, y) { dragTo({ x: x, y: y }); },
        goal: function (who) { goal(who); },
        reset: function () { reset(); }
      };

      return {
        start: function () { syncHud(); },
        restart: function () { reset(); },
        destroy: function () {
          if (offKey) offKey();
          env.canvas.__dragging = false;
        }
      };
    }
  });
})(window);
