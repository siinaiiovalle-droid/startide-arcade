/* ==========================================================================
   记忆数字 Memory Digits（memnum）
   数字序列闪现 → 凭记忆复现：键盘数字键 / 触屏数字键盘 / 手柄 dpad 选位 + A。
   序列从 3 位起，答对加长一位；答错 -1 命并重播当前序列。
   3 命耗尽为失败；复现 9 位序列提前获得胜利结算。
   ========================================================================== */
(function () {
  'use strict';

  var START_LEN = 3, WIN_LEN = 9, GAP_SHOW = 0.25, DIGIT_SHOW = 0.75;

  GameKit.register({
    id: 'memnum',
    name: { zh: '记忆数字', en: 'Memory Digits' },
    desc: { zh: '数字一闪而过！记住闪现的数字序列并按原顺序复现，每答对一位加长一位；键盘数字键或触屏键盘输入，三命机制，看你能记到几位！', en: 'Watch the digits flash, then repeat the sequence in order! Keyboard or on-screen numpad; each round adds a digit. How far can your memory go?' },
    genre: { zh: '益智记忆', en: 'Memory' },
    icon: '🔢', hue: '#f472b6',
    tags: [{ zh: '记忆', en: 'Memory' }, { zh: '脑力', en: 'Brain' }],
    plays: 5000, hot: false, isNew: true,
    script: 'assets/js/games/memnum.js',
    ratio: 'portrait', duration: '1-3 分钟',
    logical: { w: 560, h: 700 },
    touchControls: ['left', 'right', 'up', 'down', 'a'],

    create: function (env) {
      var W = env.W, H = env.H, ctx = env.ctx, sfx = env.sfx;
      /* 数字键盘布局 3x4 */
      var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
      var KW = 118, KH = 74, KX0 = (560 - 3 * KW - 2 * 12) / 2, KY0 = 330;

      var seq, input, phase, showT, showIdx, round, score, lives, over, ended;
      var sel, flashKey, wrongT, prev, lastTick, bestLen;

      function reset() {
        seq = []; input = [];
        round = 0; score = 0; lives = 3; bestLen = 0;
        over = false; ended = false;
        sel = 9; flashKey = -1; wrongT = 0;
        prev = { up: false, down: false, left: false, right: false, a: false };
        lastTick = -1;
        newRound();
      }
      function newRound() {
        round++;
        var len = START_LEN + round - 1;
        seq = [];
        for (var i = 0; i < len; i++) seq.push(Math.floor(Math.random() * 10));
        input = [];
        phase = 'show';
        showT = 0; showIdx = -1;
        syncHud();
      }
      function syncHud() {
        env.hud({
          score: score, lives: lives, level: round,
          extra: phase === 'show' ? '看好…' : '输入 ' + input.length + '/' + seq.length
        });
      }
      function addFloat(txt, color) { floats.push({ txt: txt, color: color || '#fff', t: 1 }); }
      var floats = [];

      function keyRect(k) {
        var col = k % 3, row = Math.floor(k / 3);
        return { x: KX0 + col * (KW + 12), y: KY0 + row * (KH + 12), w: KW, h: KH };
      }
      function pressDigit(d) {
        if (over || ended || phase !== 'input') return;
        input.push(d);
        flashKey = -1;
        sfx.play('click');
        if (input[input.length - 1] !== seq[input.length - 1]) {
          /* 答错 */
          lives--;
          wrongT = 0.6;
          sfx.play('explosion');
          addFloat('记错了！' + (lives > 0 ? '还剩 ' + lives + ' 命' : '最后一命用完'), '#ff5d6c');
          if (lives <= 0) {
            over = true; ended = true;
            env.gameOver({
              win: false, score: score,
              extra: '在第 ' + round + ' 轮（' + seq.length + ' 位）记错 · 最佳 ' + bestLen + ' 位'
            });
          } else {
            input = [];
            phase = 'show';
            showT = 0; showIdx = -1;
          }
          syncHud();
          return;
        }
        if (input.length === seq.length) {
          /* 本轮全对 */
          score += 100 * round;
          bestLen = Math.max(bestLen, seq.length);
          sfx.play('coin');
          addFloat('+' + 100 * round + ' · ' + seq.length + ' 位全对！', '#7bffa8');
          if (seq.length >= WIN_LEN) {
            over = true; ended = true;
            sfx.play('levelup');
            env.win({ score: score + 200, extra: '复现 ' + seq.length + ' 位序列通关！' });
            return;
          }
          setTimeout(function () { if (!over) newRound(); }, 500);
          phase = 'gap';
        }
        syncHud();
      }
      function backspace() {
        if (phase !== 'input' || !input.length) return;
        input.pop();
        sfx.play('back');
        syncHud();
      }

      function onPointer(e) {
        if (over || ended) return;
        var p = env.pointer(e);
        for (var k = 0; k < KEYS.length; k++) {
          if (!KEYS[k]) continue;
          var r = keyRect(k);
          if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
            if (KEYS[k] === '⌫') backspace();
            else pressDigit(+KEYS[k]);
            return;
          }
        }
      }
      env.canvas.addEventListener('pointerdown', onPointer);

      var unbindKey = env.onKey(function (e, type) {
        if (type !== 'down' || over || ended) return;
        var c = e.code;
        if (c.indexOf('Digit') === 0 || c.indexOf('Numpad') === 0) {
          var d = +c.slice(-1);
          if (!isNaN(d)) pressDigit(d);
        } else if (c === 'Backspace') backspace();
      });

      function update(dt) {
        var i;
        for (i = floats.length - 1; i >= 0; i--) {
          floats[i].t -= dt;
          if (floats[i].t <= 0) floats.splice(i, 1);
        }
        if (wrongT > 0) wrongT -= dt;
        if (flashKey >= 0) { flashT -= dt; if (flashT <= 0) flashKey = -1; }
        if (over || ended) return;

        /* 手柄 dpad 在键盘上移动 + A 按下 */
        var moved = false;
        ['left', 'right', 'up', 'down'].forEach(function (k) {
          if (env.pad[k] && !prev[k]) {
            var col = sel % 3, row = Math.floor(sel / 3);
            if (k === 'left') col = (col + 2) % 3;
            else if (k === 'right') col = (col + 1) % 3;
            else if (k === 'up') row = (row + 2) % 4;
            else row = (row + 1) % 4;
            var nk = row * 3 + col;
            if (KEYS[nk]) { sel = nk; moved = true; }
          }
          prev[k] = env.pad[k];
        });
        if (env.pad.a && !prev.a) {
          var kk = KEYS[sel];
          if (kk === '⌫') backspace();
          else if (kk) { pressDigit(+kk); flashKey = sel; flashT = 0.15; }
        }
        prev.a = env.pad.a;
        if (moved) sfx.play('rotate');

        /* 闪现阶段推进 */
        if (phase === 'show') {
          showT += dt;
          var idx = Math.floor(showT / (DIGIT_SHOW + GAP_SHOW));
          if (idx >= seq.length) {
            phase = 'input';
            input = [];
            sfx.play('select');
            syncHud();
          }
        }
      }
      var flashT = 0;

      function render() {
        var g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#241028'); g.addColorStop(1, '#170c22');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

        /* 顶部信息 */
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f9a8d4';
        ctx.font = 'bold 22px system-ui';
        ctx.fillText('🔢 记忆数字 · 第 ' + round + ' 轮', W / 2, 44);
        ctx.fillStyle = 'rgba(255,255,255,.6)';
        ctx.font = '14px system-ui';
        ctx.fillText(phase === 'show' ? '记住数字顺序…' : '按顺序输入 ' + seq.length + ' 位数字',
          W / 2, 76);
        /* 命 */
        var hearts = '';
        for (var i = 0; i < lives; i++) hearts += '❤';
        ctx.fillStyle = '#ff5d6c'; ctx.font = '18px system-ui';
        ctx.fillText(hearts, W / 2, 106);

        /* 闪现大数字 */
        if (phase === 'show') {
          var idx = Math.min(seq.length, Math.floor(showT / (DIGIT_SHOW + GAP_SHOW)));
          var inDigit = showT % (DIGIT_SHOW + GAP_SHOW);
          ctx.font = 'bold 120px Consolas, monospace';
          if (idx < seq.length && inDigit < DIGIT_SHOW) {
            ctx.fillStyle = '#fff';
            ctx.shadowColor = '#f472b6'; ctx.shadowBlur = 30;
            ctx.fillText('' + seq[idx], W / 2, 220);
            ctx.shadowBlur = 0;
            /* 进度点 */
            for (var d = 0; d < seq.length; d++) {
              ctx.fillStyle = d < idx ? 'rgba(249,168,212,.9)' : 'rgba(255,255,255,.2)';
              ctx.beginPath(); ctx.arc(W / 2 - (seq.length - 1) * 12 + d * 24, 290, 5, 0, 7); ctx.fill();
            }
          }
        } else if (phase === 'input' || phase === 'gap') {
          /* 输入槽 */
          var slots = seq.length;
          for (var s = 0; s < slots; s++) {
            var x = W / 2 - (slots - 1) * 26 + s * 52;
            ctx.strokeStyle = s < input.length ? '#f472b6' : 'rgba(255,255,255,.25)';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(x, 220, 22, 0, 7); ctx.stroke();
            if (s < input.length) {
              ctx.fillStyle = '#fff'; ctx.font = 'bold 26px Consolas, monospace';
              ctx.fillText('' + input[s], x, 221);
            }
          }
        }

        /* 错误红闪 */
        if (wrongT > 0) {
          ctx.globalAlpha = wrongT / 0.6 * 0.35;
          ctx.fillStyle = '#ff5d6c'; ctx.fillRect(0, 0, W, H);
          ctx.globalAlpha = 1;
        }

        /* 数字键盘 */
        for (var k = 0; k < KEYS.length; k++) {
          if (!KEYS[k]) continue;
          var r = keyRect(k);
          var selHere = k === sel && !over && !ended;
          ctx.fillStyle = flashKey === k ? '#f9a8d4' : (selHere ? '#7c3aed' : '#43204f');
          env.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill();
          if (selHere) {
            ctx.strokeStyle = 'rgba(249,168,212,.7)'; ctx.lineWidth = 2;
            env.roundRect(r.x, r.y, r.w, r.h, 12); ctx.stroke();
          }
          ctx.fillStyle = '#fff'; ctx.font = 'bold 26px Consolas, monospace';
          ctx.fillText(KEYS[k], r.x + r.w / 2, r.y + r.h / 2);
        }

        /* 浮字 */
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (i = 0; i < floats.length; i++) {
          var f = floats[i];
          ctx.globalAlpha = Math.max(0, Math.min(1, f.t * 1.4));
          ctx.fillStyle = f.color; ctx.font = 'bold 19px system-ui';
          ctx.fillText(f.txt, W / 2, 300 - (1 - f.t) * 24);
          ctx.globalAlpha = 1;
        }

        /* 底部提示 */
        ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.font = '12px system-ui';
        ctx.fillText('键盘数字键 / 点键盘 / 手柄 dpad+A · 目标 ' + WIN_LEN + ' 位', W / 2, 680);
      }

      reset();
      env.loop(function (dt) { update(dt); render(); });

      env.canvas.__auto = {
        state: function () {
          return {
            seq: seq.slice(), input: input.slice(), phase: phase, round: round,
            score: score, lives: lives, over: over, ended: ended, bestLen: bestLen
          };
        },
        press: function (d) { pressDigit(d); },
        skipShow: function () { /* 测试钩子：跳过闪现直接进输入 */
          if (phase === 'show') { phase = 'input'; input = []; syncHud(); }
        },
        setSeq: function (a) { seq = a.slice(); phase = 'input'; input = []; }
      };

      return {
        start: function () { syncHud(); },
        restart: function () { reset(); floats = []; },
        destroy: function () { unbindKey(); env.canvas.removeEventListener('pointerdown', onPointer); }
      };
    }
  });
})(window);
