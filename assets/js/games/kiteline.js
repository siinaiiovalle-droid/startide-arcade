/* ==========================================================================
   风筝断线 Kite Line
   手中牵着风筝线：按住收线上升（张力上涨），松手放线滑降。
   张力拉满不断泄力，线就会崩断！躲开雷云与飞鸟，捡星星加分。
   3 条命，撑过 60 秒就是放风筝大师。
   ========================================================================== */
(function () {
  'use strict';

  var DIFF = {
    easy:   { wind: 60,  obst: 0.85, label: '轻松' },
    normal: { wind: 95,  obst: 1.0,  label: '标准' },
    hard:   { wind: 130, obst: 1.15, label: '困难' }
  };
  var WIN_TIME = 60, SNAP_HOLD = 0.38, LIVES = 3;
  var GROUND = 640, CEIL = 40;

  GameKit.register({
    id: 'kiteline',
    name: { zh: '风筝断线', en: 'Kite Line' },
    desc: { zh: '按住收线让风筝爬升，松手放线滑降——但张力涨满线会崩断！躲开雷云与飞鸟，捡星星加分，撑过 60 秒！', en: 'Hold to reel in and climb, release to glide down — but the string snaps if tension maxes out! Dodge clouds and birds, grab stars, survive 60s!' },
    genre: { zh: '休闲反应', en: 'Reflex' },
    icon: '🪁', hue: '#22d3ee',
    tags: [{ zh: '飞行', en: 'Flying' }, { zh: '操控', en: 'Skill' }],
    plays: 5000, hot: false, isNew: true,
    script: 'assets/js/games/kiteline.js',
    ratio: 'portrait', duration: '1-2 分钟',
    logical: { w: 560, h: 700 },
    touchControls: ['a', 'b'],

    create: function (env) {
      var W = env.W, H = env.H, ctx = env.ctx, sfx = env.sfx;
      var diff = 'normal';
      try {
        var gc = window.Store && window.Store.get && window.Store.get().gameConfig;
        if (gc && gc.difficulty) diff = gc.difficulty;
      } catch (e) { }
      if (!DIFF[diff]) diff = 'normal';
      var cfg = DIFF[diff];

      var ky, kyv, tension, snapT, lives, timeLeft, score, stars, over, ended;
      var obsts, pickups, windDir, windT, spawnT, pickT, prevPad, holding, hurtT, banner, bannerT;

      function reset() {
        ky = 300; kyv = -80;
        tension = 20; snapT = 0;
        lives = LIVES; timeLeft = WIN_TIME; score = 0; stars = 0;
        over = false; ended = false;
        obsts = []; pickups = [];
        windDir = 1; windT = 3; spawnT = 1.2; pickT = 2; prevPad = {};
        holding = false; hurtT = 0; banner = ''; bannerT = 0;
        syncHud();
      }
      function syncHud() {
        env.hud({
          score: score, lives: lives, level: 1,
          extra: cfg.label + ' · ' + Math.ceil(timeLeft) + 's · 张力 ' + Math.round(tension) + '%'
        });
      }
      function finish(win) {
        if (ended) return;
        ended = true; over = true;
        var total = score + (win ? 500 + Math.round(timeLeft) * 8 : 0);
        if (win) env.win({ score: total, extra: cfg.label + ' · 放风筝大师！星星 ' + stars + ' 颗' });
        else env.gameOver({ win: false, score: total, extra: banner || (cfg.label + ' · 风筝坠落 · 星星 ' + stars + ' 颗') });
      }
      function hurt(reason) {
        if (over || ended) return;
        lives--;
        hurtT = 1.2;
        banner = reason;
        bannerT = 1.4;
        sfx.play('explosion');
        syncHud();
        if (lives <= 0) { finish(false); return; }
        /* 受击后拉回安全高度，避免连环坠地 */
        ky = Math.min(ky, GROUND - 180);
        kyv = -140;
        /* 无敌 1.2s，清除近身障碍 */
        obsts = obsts.filter(function (o) { return Math.abs(o.x - 210) > 120; });
      }
      function snapLine() {
        if (over || ended) return;
        ended = true; over = true;
        sfx.play('gameover');
        env.gameOver({
          win: false, score: score,
          extra: cfg.label + ' · 线断了！张力拉满 ' + Math.round(SNAP_HOLD * 1000) + 'ms · 星星 ' + stars + ' 颗'
        });
      }

      /* ---- 输入：按住 = 收线 ---- */
      function onDown() { env.canvas.__holdPointer = true; }
      function onUp() { env.canvas.__holdPointer = false; }
      env.canvas.addEventListener('pointerdown', onDown);
      env.canvas.addEventListener('pointerup', onUp);
      env.canvas.addEventListener('pointercancel', onUp);
      env.canvas.addEventListener('pointerleave', onUp);

      function updateInput() {
        holding = !!(env.pad.a || env.pad.up || env.canvas.__holdPointer);
        if (over || ended) holding = false;
      }

      function spawn() {
        /* 障碍：0=雷云（大，慢），1=飞鸟（小，快） */
        var kind = Math.random() < 0.55 ? 0 : 1;
        var r = kind === 0 ? 34 + Math.random() * 22 : 16;
        var y = env.rand(90, GROUND - 110);
        var sp = (kind === 0 ? 90 : 190) * cfg.obst;
        obsts.push({ kind: kind, x: W + r + 10, y: y, r: r, sp: sp, wob: Math.random() * 6.28 });
      }
      function spawnPickup() {
        pickups.push({ x: W + 24, y: env.rand(110, GROUND - 130), r: 11, got: false });
      }

      function update(dt) {
        var i;
        updateInput();
        if (over || ended) {
          if (hurtT > 0) hurtT -= dt;
          if (bannerT > 0) bannerT -= dt;
          return;
        }
        /* 风向阵风 */
        windT -= dt;
        if (windT <= 0) { windT = env.rand(2.5, 5); windDir = Math.random() < 0.5 ? -1 : 1; }

        /* 收线/放线物理 */
        var wind = windDir * cfg.wind;
        if (holding) {
          tension += 46 * dt;
          kyv -= (560 + wind * 0.6) * dt;
        } else {
          tension -= 34 * dt;
          kyv += (420 + wind) * dt;
        }
        tension = env.clamp(tension, 0, 100);
        if (tension >= 100) {
          snapT += dt;
          if (snapT >= SNAP_HOLD) { snapLine(); return; }
        } else snapT = Math.max(0, snapT - dt * 0.8);

        kyv = env.clamp(kyv, -330, 380);
        ky += kyv * dt;
        /* 天空/地面边界：碰顶反弹一点点，落地摔一命 */
        if (ky < CEIL) { ky = CEIL; kyv = Math.abs(kyv) * 0.4; }
        if (ky > GROUND - 26) {
          ky = GROUND - 26;
          if (hurtT <= 0) { hurt('风筝坠地了！'); }
          kyv = -160;
          return;
        }
        if (hurtT > 0) hurtT -= dt;
        if (bannerT > 0) bannerT -= dt;

        timeLeft -= dt;
        score += dt * 10;
        if (timeLeft <= 0) { timeLeft = 0; syncHud(); finish(true); return; }

        /* 生成 */
        spawnT -= dt;
        if (spawnT <= 0) { spawn(); spawnT = env.rand(0.8, 1.6) / cfg.obst; }
        pickT -= dt;
        if (pickT <= 0) { spawnPickup(); pickT = env.rand(1.6, 3.2); }

        /* 移动与碰撞 */
        var KX = 210;
        for (i = obsts.length - 1; i >= 0; i--) {
          var o = obsts[i];
          o.x -= o.sp * dt;
          o.wob += dt * 2;
          o.y += Math.sin(o.wob) * 22 * dt;
          if (o.x < -o.r - 20) { obsts.splice(i, 1); continue; }
          if (hurtT <= 0) {
            var dx = KX - o.x, dy = ky - o.y;
            var rr = o.r + 16;
            if (dx * dx + dy * dy < rr * rr) {
              hurt(o.kind === 0 ? '撞上雷云！' : '被飞鸟撞了！');
              if (over || ended) return;
            }
          }
        }
        for (i = pickups.length - 1; i >= 0; i--) {
          var p = pickups[i];
          p.x -= 150 * dt;
          if (p.x < -24) { pickups.splice(i, 1); continue; }
          var ddx = KX - p.x, ddy = ky - p.y;
          if (ddx * ddx + ddy * ddy < (p.r + 20) * (p.r + 20)) {
            pickups.splice(i, 1);
            stars++;
            score += 25;
            sfx.play('coin');
          }
        }
        syncHud();
      }

      function drawKite(x, y, tilt) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(tilt);
        /* 线 */
        ctx.strokeStyle = 'rgba(255,255,255,.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(-60, 60, -140, GROUND + 40); ctx.stroke();
        /* 菱形风筝 */
        ctx.beginPath();
        ctx.moveTo(0, -34); ctx.lineTo(24, 0); ctx.lineTo(0, 30); ctx.lineTo(-24, 0);
        ctx.closePath();
        ctx.fillStyle = hurtT > 0 ? '#ef4444' : '#f472b6';
        ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, 30); ctx.moveTo(-24, 0); ctx.lineTo(24, 0);
        ctx.stroke();
        /* 尾巴 */
        ctx.beginPath();
        ctx.moveTo(0, 30); ctx.quadraticCurveTo(14, 48, 4, 62);
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      }

      function render() {
        var i;
        /* 天空 */
        var sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#0e7490');
        sky.addColorStop(0.7, '#22d3ee');
        sky.addColorStop(1, '#a5f3fc');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);
        /* 云底纹 */
        ctx.fillStyle = 'rgba(255,255,255,.16)';
        for (i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc((i * 170 + (performance.now() / 90) % 700 - 60), 90 + i * 40, 26, 0, Math.PI * 2);
          ctx.fill();
        }
        /* 地面 */
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(0, GROUND, W, H - GROUND);
        ctx.fillStyle = '#166534';
        ctx.fillRect(0, GROUND, W, 8);

        /* 障碍 */
        for (i = 0; i < obsts.length; i++) {
          var o = obsts[i];
          if (o.kind === 0) {
            ctx.beginPath();
            ctx.arc(o.x - o.r * 0.5, o.y, o.r * 0.66, 0, Math.PI * 2);
            ctx.arc(o.x + o.r * 0.5, o.y, o.r * 0.66, 0, Math.PI * 2);
            ctx.arc(o.x, o.y - o.r * 0.4, o.r * 0.8, 0, Math.PI * 2);
            ctx.fillStyle = '#475569'; ctx.fill();
            /* 小闪电 */
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(o.x - 5, o.y + o.r * 0.6); ctx.lineTo(o.x + 5, o.y + o.r * 0.6);
            ctx.lineTo(o.x - 2, o.y + o.r * 1.1); ctx.lineTo(o.x + 6, o.y + o.r * 1.05);
            ctx.lineTo(o.x - 4, o.y + o.r * 1.6); ctx.lineTo(o.x, o.y + o.r * 1.05);
            ctx.closePath(); ctx.fill();
          } else {
            ctx.fillStyle = '#1e293b';
            ctx.beginPath();
            ctx.ellipse(o.x, o.y, o.r, o.r * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(o.x - 2, o.y); ctx.lineTo(o.x - o.r - 9, o.y - 8 + Math.sin(o.wob * 3) * 5);
            ctx.lineTo(o.x - 2, o.y + 5);
            ctx.fillStyle = '#334155'; ctx.fill();
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath(); ctx.arc(o.x + o.r * 0.55, o.y - 3, 3.4, 0, Math.PI * 2); ctx.fill();
          }
        }

        /* 星星 */
        for (i = 0; i < pickups.length; i++) {
          var p = pickups[i];
          ctx.fillStyle = '#fde047';
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(performance.now() / 600);
          ctx.beginPath();
          for (var k = 0; k < 5; k++) {
            var a = -Math.PI / 2 + k * 2.513;
            ctx.lineTo(Math.cos(a) * p.r, Math.sin(a) * p.r);
            a += 1.257;
            ctx.lineTo(Math.cos(a) * p.r * 0.45, Math.sin(a) * p.r * 0.45);
          }
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }

        /* 风筝 */
        drawKite(210, ky, env.clamp(kyv / 1400, -0.3, 0.3));

        /* 张力表 */
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.fillRect(24, 24, 200, 20);
        ctx.fillStyle = tension > 82 ? '#ef4444' : (tension > 60 ? '#fbbf24' : '#34d399');
        ctx.fillRect(26, 26, 196 * tension / 100, 16);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.fillText('张力', 30, 34);
        if (tension >= 100) {
          ctx.fillStyle = '#ef4444';
          ctx.font = 'bold 16px system-ui, sans-serif';
          ctx.fillText('⚠ 快松手！', 236, 34);
        }
        /* 风向指示 */
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,.45)';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText(windDir > 0 ? '↑ 上升气流' : '↓ 下沉气流', W - 90, 34);

        /* 顶部标题 */
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        ctx.font = 'bold 20px system-ui, sans-serif';
        ctx.fillText('🪁 风筝断线 · 按住收线 / 松手放线', W / 2, 66);

        /* 提示横幅 */
        if (bannerT > 0 && banner) {
          ctx.fillStyle = '#ef4444';
          ctx.font = 'bold 22px system-ui, sans-serif';
          ctx.fillText(banner + ' 剩 ' + lives + ' 命', W / 2, H / 2 - 60);
        }
      }

      reset();
      env.loop(function (dt) { update(dt); render(); });

      env.canvas.__auto = {
        state: function () {
          return {
            ky: ky, kyv: kyv, tension: tension, snapT: snapT, lives: lives,
            timeLeft: timeLeft, score: Math.round(score), stars: stars,
            over: over, ended: ended, holding: holding
          };
        },
        setHold: function (v) { env.canvas.__holdPointer = !!v; },
        addTime: function (t) { timeLeft = Math.max(0, timeLeft + t); },
        hurt: function () { hurt('测试受击'); }
      };

      return {
        start: function () { syncHud(); },
        restart: function () { reset(); },
        destroy: function () {
          env.canvas.removeEventListener('pointerdown', onDown);
          env.canvas.removeEventListener('pointerup', onUp);
          env.canvas.removeEventListener('pointercancel', onUp);
          env.canvas.removeEventListener('pointerleave', onUp);
        }
      };
    }
  });
})(window);
