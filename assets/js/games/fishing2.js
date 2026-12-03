/* ==========================================================================
   捕鱼达人 Fish Master（金币炮台版 fishing2）
   海底炮台：指针瞄准 / 左右转炮，A 或点击发射炮弹（按炮台等级扣金币）。
   命中鱼群按概率捕获，鱼越大金币越多但越难捕；河豚必捕但倒扣。
   上下键换炮台等级（威力更高、耗币更多）。60 秒结算，金币即分数。
   破产（金币不足最低炮弹价）立即出局；达标获得胜利结算。
   ========================================================================== */
(function () {
  'use strict';

  var DIFF = {
    easy:   { coins: 340, speed: 0.9, target: 420, label: '轻松' },
    normal: { coins: 300, speed: 1.0, target: 500, label: '标准' },
    hard:   { coins: 240, speed: 1.15, target: 600, label: '困难' }
  };
  var LEVELS = [
    { cost: 10, name: '青铜炮', hue: '#9ca3af' },
    { cost: 22, name: '白银炮', hue: '#e5e7eb' },
    { cost: 38, name: '黄金炮', hue: '#fbbf24' }
  ];
  var KINDS = [
    { id: 'sm',      r: 14, coin: 25,  speed: 200, hue: '#5ab7ff', prob: 0.9,  label: '小鱼' },
    { id: 'md',      r: 20, coin: 55,  speed: 150, hue: '#4dd07c', prob: 0.62, label: '中鱼' },
    { id: 'lg',      r: 28, coin: 130, speed: 105, hue: '#ff9d5c', prob: 0.38, label: '大鱼' },
    { id: 'lantern', r: 23, coin: 280, speed: 85,  hue: '#ffd166', prob: 0.24, label: '灯笼鱼' },
    { id: 'puffer',  r: 17, coin: -40, speed: 130, hue: '#ff5d6c', prob: 1,    label: '河豚' }
  ];
  var GAME_TIME = 60;

  GameKit.register({
    id: 'fishing2',
    name: { zh: '捕鱼达人', en: 'Fish Master' },
    desc: { zh: '金币炮台打鱼！瞄准发射炮弹按概率捕获，鱼越大金币越多越难捕；上下键换炮台等级提升威力。60 秒结束时金币就是分数，别打破产啦！', en: 'Fire cannon shots to catch fish for coins! Bigger fish pay more but are harder to net. Upgrade your cannon — coins are your score when time runs out!' },
    genre: { zh: '休闲街机', en: 'Arcade' },
    icon: '🐟', hue: '#38bdf8',
    tags: [{ zh: '金币', en: 'Coins' }, { zh: '射击', en: 'Shooting' }],
    plays: 5000, hot: false, isNew: true,
    script: 'assets/js/games/fishing2.js',
    ratio: 'portrait', duration: '1-2 分钟',
    logical: { w: 560, h: 700 },
    touchControls: ['left', 'right', 'up', 'down', 'a'],

    create: function (env) {
      var W = env.W, H = env.H, ctx = env.ctx, sfx = env.sfx;
      var diff = 'normal';
      try {
        var gc = window.Store && window.Store.get && window.Store.get().gameConfig;
        if (gc && gc.difficulty) diff = gc.difficulty;
      } catch (e) { }
      if (!DIFF[diff]) diff = 'normal';
      var cfg = DIFF[diff];

      var CANNON = { x: W / 2, y: 640 };
      var fishes, bullets, nets, coins, score, timeLeft, over, ended;
      var aim, level, fireCd, spawnT, floats, prev, caught, bankruptWarn, shakeT;
      /* aim = 相对正上方的偏角（弧度），发射向量 = (sin aim, -cos aim) */

      function reset() {
        fishes = []; bullets = []; nets = []; floats = [];
        coins = cfg.coins; score = 0; timeLeft = GAME_TIME;
        over = false; ended = false;
        aim = 0; level = 0; fireCd = 0; spawnT = 0.2;
        prev = { a: false, up: false, down: false };
        caught = 0; bankruptWarn = false; shakeT = 0;
        for (var i = 0; i < 10; i++) spawnFish(true);
        syncHud();
      }
      function syncHud() {
        env.hud({
          score: Math.max(0, coins),
          lives: 1, level: level + 1,
          extra: cfg.label + ' · ' + LEVELS[level].name + ' · 金币 ' + coins + ' · ' + Math.ceil(timeLeft) + 's'
        });
      }
      function spawnFish(init) {
        var roll = Math.random();
        var k = roll < 0.36 ? KINDS[0] : roll < 0.62 ? KINDS[1] : roll < 0.82 ? KINDS[2] : roll < 0.93 ? KINDS[3] : KINDS[4];
        var dir = Math.random() < 0.5 ? 1 : -1;
        fishes.push({
          kind: k,
          x: init ? env.rand(40, W - 40) : (dir > 0 ? -60 : W + 60),
          y: env.rand(150, 480),
          vx: k.speed * dir * cfg.speed,
          wob: Math.random() * 6.28,
          flip: 0
        });
      }
      function addFloat(x, y, txt, color) { floats.push({ x: x, y: y, txt: txt, color: color, t: 1 }); }

      function fire() {
        if (over || ended || fireCd > 0) return;
        var lv = LEVELS[level];
        if (coins < lv.cost) {
          if (!bankruptWarn) { addFloat(CANNON.x, CANNON.y - 70, '金币不足！', '#ff5d6c'); bankruptWarn = true; }
          sfx.play('block');
          return;
        }
        bankruptWarn = false;
        coins -= lv.cost;
        fireCd = 0.28;
        bullets.push({ x: CANNON.x, y: CANNON.y - 30, vx: Math.sin(aim) * 560, vy: -Math.cos(aim) * 560, lv: level });
        sfx.play('shoot');
        syncHud();
      }

      function tryCatch(fish, bullet) {
        var k = fish.kind;
        var p = k.prob * (1 + bullet.lv * 0.12);
        /* 河豚必上钩（惩罚鱼） */
        var got = Math.random() < Math.min(0.96, p);
        var pt = fish.x, py = fish.y;
        nets.push({ x: pt, y: py, r: k.r + 26, t: 0.35 });
        if (got) {
          caught++;
          coins += k.coin;
          score += Math.max(0, k.coin);
          if (k.coin < 0) {
            sfx.play('warn');
            shakeT = 0.3;
            addFloat(pt, py - 20, '河豚！' + k.coin, '#ff5d6c');
          } else {
            sfx.play(k.coin >= 130 ? 'coin' : 'eat');
            addFloat(pt, py - 20, '+' + k.coin + ' ' + k.label, k.coin >= 130 ? '#fbbf24' : '#a7f3d0');
          }
        } else {
          sfx.play('back');
          addFloat(pt, py - 20, '跑了…', 'rgba(255,255,255,.7)');
        }
        syncHud();
      }

      function finish(win, why) {
        if (ended) return;
        ended = true; over = true;
        var total = Math.max(0, coins) + (win ? 200 : 0);
        if (win) env.win({ score: total, extra: cfg.label + ' · 捕获 ' + caught + ' 条 · ' + why });
        else env.gameOver({ win: false, score: total, extra: why });
      }

      /* ---- 输入 ---- */
      function aimAt(p) {
        var dx = env.clamp(p.x, 20, W - 20) - CANNON.x;
        var dy = env.clamp(p.y, 120, CANNON.y - 30) - CANNON.y;
        aim = env.clamp(Math.atan2(dx, -Math.min(dy, -10)), -1.22, 1.22);
      }
      function onDown(e) { aimAt(env.pointer(e)); fire(); }
      function onMove(e) { if (env.canvas.__drag2) aimAt(env.pointer(e)); }
      env.canvas.addEventListener('pointerdown', function (e) { env.canvas.__drag2 = true; onDown(e); });
      env.canvas.addEventListener('pointermove', onMove);
      env.canvas.addEventListener('pointerup', function () { env.canvas.__drag2 = false; });

      var unbindKey = env.onKey(function (e, type) {
        if (over || ended || type !== 'down') return;
        if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'Enter' || e.code === 'NumpadEnter') fire();
        if (e.code === 'KeyQ' || e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
          level = e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : e.code === 'KeyQ' ? (level + 2) % 3 : 1;
          sfx.play('select');
          syncHud();
        }
      });

      function update(dt) {
        var i, j;
        if (shakeT > 0) shakeT -= dt;
        for (i = floats.length - 1; i >= 0; i--) {
          var f = floats[i]; f.t -= dt / 0.9; f.y -= dt * 40;
          if (f.t <= 0) floats.splice(i, 1);
        }
        for (i = nets.length - 1; i >= 0; i--) {
          nets[i].t -= dt;
          if (nets[i].t <= 0) nets.splice(i, 1);
        }
        if (over || ended) return;

        /* pad：左右转炮 / 上下换炮 / A 发射 */
        if (env.pad.left) { aim -= 2.6 * dt; if (aim < -1.22) aim = -1.22; }
        if (env.pad.right) { aim += 2.6 * dt; if (aim > 1.22) aim = 1.22; }
        if (env.pad.up && !prev.up) { level = (level + 1) % 3; sfx.play('select'); syncHud(); }
        if (env.pad.down && !prev.down) { level = (level + 2) % 3; sfx.play('select'); syncHud(); }
        if (env.pad.a && !prev.a) fire();
        prev.a = env.pad.a; prev.up = env.pad.up; prev.down = env.pad.down;
        if (fireCd > 0) fireCd -= dt;

        /* 计时 */
        timeLeft -= dt;
        if (timeLeft <= 0) {
          timeLeft = 0;
          finish(coins >= cfg.target, '终局金币 ' + coins + '（目标 ' + cfg.target + '）');
          return;
        }

        /* 鱼群 */
        spawnT -= dt;
        if (spawnT <= 0 && fishes.length < 16) { spawnFish(false); spawnT = env.rand(1.0, 2.0); }
        for (i = fishes.length - 1; i >= 0; i--) {
          var fish = fishes[i];
          fish.x += fish.vx * dt;
          fish.wob += dt * 2.6;
          fish.y += Math.sin(fish.wob) * 10 * dt;
          if (fish.x < -80 || fish.x > W + 80) fishes.splice(i, 1);
        }

        /* 炮弹 */
        for (i = bullets.length - 1; i >= 0; i--) {
          var b = bullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x < -10 || b.x > W + 10 || b.y < -10 || b.y > H + 10) { bullets.splice(i, 1); continue; }
          for (j = fishes.length - 1; j >= 0; j--) {
            var fh = fishes[j];
            if (Math.hypot(b.x - fh.x, b.y - fh.y) < fh.kind.r + 9) {
              bullets.splice(i, 1);
              tryCatch(fh, b);
              fishes.splice(j, 1);
              break;
            }
          }
        }

        /* 破产判定：金币不足最低炮弹价且场上无己方炮弹可回本 */
        if (coins < LEVELS[0].cost && !bullets.length) {
          finish(false, '破产了！金币 ' + coins + ' · 捕获 ' + caught + ' 条');
        }
      }

      /* ---------- 渲染 ---------- */
      function drawFish(fh) {
        var k = fh.kind, dir = fh.vx >= 0 ? 1 : -1;
        ctx.save();
        ctx.translate(fh.x, fh.y);
        ctx.scale(dir, 1);
        if (k.id === 'lantern') { ctx.shadowColor = 'rgba(255,209,102,.9)'; ctx.shadowBlur = 18; }
        ctx.fillStyle = k.hue;
        ctx.beginPath(); ctx.ellipse(0, 0, k.r, k.r * 0.62, 0, 0, 7); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(-k.r * 0.9, 0);
        ctx.lineTo(-k.r * 1.5, -k.r * 0.55);
        ctx.lineTo(-k.r * 1.5, k.r * 0.55);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = k.id === 'puffer' ? '#fff' : 'rgba(10,30,50,.85)';
        ctx.beginPath(); ctx.arc(k.r * 0.45, -k.r * 0.15, 2.8, 0, 7); ctx.fill();
        if (k.id === 'lantern') {
          ctx.fillStyle = '#fff7d6';
          ctx.beginPath(); ctx.arc(k.r * 0.9, -k.r * 0.75, 5, 0, 7); ctx.fill();
        }
        if (k.id === 'puffer') {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(k.r * 0.2, -k.r * 0.5); ctx.lineTo(k.r * 0.7, k.r * 0.2);
          ctx.moveTo(k.r * 0.7, -k.r * 0.5); ctx.lineTo(k.r * 0.2, k.r * 0.2);
          ctx.stroke();
        }
        ctx.restore();
      }

      function render() {
        var i;
        ctx.save();
        if (shakeT > 0) ctx.translate(env.rand(-4, 4), env.rand(-4, 4));
        /* 海水 */
        var sea = ctx.createLinearGradient(0, 0, 0, H);
        sea.addColorStop(0, '#155e8f');
        sea.addColorStop(0.6, '#0d3f6e');
        sea.addColorStop(1, '#082c50');
        ctx.fillStyle = sea; ctx.fillRect(0, 0, W, H);
        /* 水面光带 */
        ctx.fillStyle = 'rgba(255,255,255,.08)';
        ctx.fillRect(0, 0, W, 60);
        ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2;
        ctx.beginPath();
        for (var x = 0; x <= W; x += 14) ctx.lineTo(x, 60 + Math.sin(x / 40 + performance.now() / 420) * 3);
        ctx.stroke();

        /* 鱼群 */
        for (i = 0; i < fishes.length; i++) drawFish(fishes[i]);

        /* 渔网特效 */
        for (i = 0; i < nets.length; i++) {
          var nt = nets[i];
          ctx.globalAlpha = Math.max(0, nt.t / 0.35);
          ctx.strokeStyle = '#e2f3ff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(nt.x, nt.y, nt.r * (1 - nt.t / 0.35) + 6, 0, 7); ctx.stroke();
          ctx.beginPath(); ctx.arc(nt.x, nt.y, (nt.r * (1 - nt.t / 0.35) + 6) * 0.6, 0, 7); ctx.stroke();
          ctx.globalAlpha = 1;
        }

        /* 炮弹 */
        for (i = 0; i < bullets.length; i++) {
          var b = bullets[i];
          ctx.fillStyle = LEVELS[b.lv].hue;
          ctx.beginPath(); ctx.arc(b.x, b.y, 7, 0, 7); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.5)';
          ctx.beginPath(); ctx.arc(b.x, b.y, 10, 0, 7); ctx.stroke();
        }

        /* 瞄准线 */
        ctx.save();
        ctx.setLineDash([5, 10]);
        ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(CANNON.x, CANNON.y - 24);
        ctx.lineTo(CANNON.x + Math.sin(aim) * 620, CANNON.y - 24 - Math.cos(aim) * 620);
        ctx.stroke();
        ctx.restore();

        /* 炮台 */
        ctx.save();
        ctx.translate(CANNON.x, CANNON.y);
        ctx.rotate(aim);
        ctx.fillStyle = LEVELS[level].hue;
        env.roundRect(-9, -46, 18, 46, 5); ctx.fill();
        ctx.restore();
        ctx.fillStyle = LEVELS[level].hue;
        ctx.beginPath(); ctx.arc(CANNON.x, CANNON.y, 26, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(CANNON.x, CANNON.y, 26, 0, 7); ctx.stroke();

        /* 浮字 */
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (i = 0; i < floats.length; i++) {
          var fl = floats[i];
          ctx.globalAlpha = Math.max(0, Math.min(1, fl.t * 1.4));
          ctx.fillStyle = fl.color; ctx.font = 'bold 17px system-ui';
          ctx.fillText(fl.txt, fl.x, fl.y);
          ctx.globalAlpha = 1;
        }

        /* 顶部信息 */
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '13px system-ui';
        ctx.fillText('💰 金币', 24, 30);
        ctx.fillStyle = '#fde047'; ctx.font = 'bold 26px Consolas, monospace';
        ctx.fillText(String(coins), 24, 58);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '13px system-ui';
        ctx.fillText(Math.ceil(timeLeft) + 's · 目标 ' + cfg.target, W - 24, 30);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui';
        ctx.fillText(LEVELS[level].name + '（' + LEVELS[level].cost + ' 币）', W - 24, 58);

        /* 底部提示 */
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = '12px system-ui';
        ctx.fillText('点屏瞄准发射 · 左右转炮 · 上下换炮台', CANNON.x, H - 12);
        ctx.restore();
      }

      reset();
      env.loop(function (dt) { update(dt); render(); });

      env.canvas.__auto = {
        state: function () {
          return {
            coins: coins, score: score, timeLeft: timeLeft, over: over, ended: ended,
            level: level, aim: aim, caught: caught, fishes: fishes.length, bullets: bullets.length
          };
        },
        fire: function () { fire(); },
        aimTo: function (deg) { aim = env.clamp(deg, -70, 70) * Math.PI / 180; },
        setLevel: function (l) { level = env.clamp(l, 0, 2); },
        setCoins: function (v) { coins = v; syncHud(); },
        spawnAt: function (deg, dist) { /* 测试钩子：在炮口指向的 dist 处生成一条小鱼 */
          var t = env.clamp(deg, -70, 70) * Math.PI / 180;
          fishes.push({
            kind: KINDS[0],
            x: CANNON.x + Math.sin(t) * (dist || 180),
            y: CANNON.y - 30 - Math.cos(t) * (dist || 180),
            vx: 0, wob: 0
          });
        },
        hurry: function () { timeLeft = Math.min(timeLeft, 0.4); },
        drain: function () { coins = 0; }
      };

      return {
        start: function () { syncHud(); },
        restart: function () { reset(); },
        destroy: function () {
          if (unbindKey) unbindKey();
          env.canvas.__drag2 = false;
        }
      };
    }
  });
})(window);
