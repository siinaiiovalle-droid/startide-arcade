/* ==========================================================================
   单词拼图 Word Tiles
   看中文释义，从打乱的字母块中依次点击拼出英文单词。
   键盘直接敲字母 / Backspace 回退；触屏点块；手柄左右选中 + A 拾取 B 回退。
   限时拼完全部单词获胜；拼对越快、连击越高分越多。
   ========================================================================== */
(function () {
  'use strict';

  var WORDS = [
    { w: 'APPLE', zh: '苹果' }, { w: 'TIGER', zh: '老虎' }, { w: 'HOUSE', zh: '房子' },
    { w: 'SMILE', zh: '微笑' }, { w: 'DREAM', zh: '梦想' }, { w: 'LIGHT', zh: '光' },
    { w: 'MUSIC', zh: '音乐' }, { w: 'WATER', zh: '水' }, { w: 'PANDA', zh: '熊猫' },
    { w: 'CLOUD', zh: '云' }, { w: 'HEART', zh: '心' }, { w: 'OCEAN', zh: '海洋' },
    { w: 'BRIDGE', zh: '桥' }, { w: 'GUITAR', zh: '吉他' }, { w: 'PLANET', zh: '行星' },
    { w: 'CASTLE', zh: '城堡' }, { w: 'ROCKET', zh: '火箭' }, { w: 'DIAMOND', zh: '钻石' },
    { w: 'MOUNTAIN', zh: '山' }, { w: 'BUTTERFLY', zh: '蝴蝶' }, { w: 'RAINBOW', zh: '彩虹' },
    { w: 'PYRAMID', zh: '金字塔' }, { w: 'GALAXY', zh: '星系' }, { w: 'FESTIVAL', zh: '节日' },
    { w: 'NOTEBOOK', zh: '笔记本' }, { w: 'SANDWICH', zh: '三明治' }, { w: 'UMBRELLA', zh: '雨伞' },
    { w: 'KANGAROO', zh: '袋鼠' }, { w: 'VOLCANO', zh: '火山' }, { w: 'LANTERN', zh: '灯笼' }
  ];
  var DIFF = {
    easy:   { minL: 4, maxL: 5, rounds: 6, time: 100, label: '轻松' },
    normal: { minL: 5, maxL: 7, rounds: 8, time: 95,  label: '标准' },
    hard:   { minL: 6, maxL: 8, rounds: 8, time: 85,  label: '困难' }
  };
  var COLS = 5;

  GameKit.register({
    id: 'wordtiles',
    name: { zh: '单词拼图', en: 'Word Tiles' },
    desc: { zh: '看中文释义拼单词！从打乱的字母块中依次点选拼出答案，敲键盘也行；拼对越快连击越高，限时完成全部单词！', en: 'Spell the word from scrambled letter tiles by its Chinese meaning! Type or tap — beat the clock and finish them all!' },
    genre: { zh: '益智教育', en: 'Education' },
    icon: '🔤', hue: '#f59e0b',
    tags: [{ zh: '英语', en: 'Words' }, { zh: '益智', en: 'Brain' }],
    plays: 5000, hot: false, isNew: true,
    script: 'assets/js/games/wordtiles.js',
    ratio: 'portrait', duration: '2-4 分钟',
    logical: { w: 560, h: 700 },
    touchControls: ['left', 'right', 'a', 'b'],

    create: function (env) {
      var W = env.W, H = env.H, ctx = env.ctx, sfx = env.sfx;
      var diff = 'normal';
      try {
        var gc = window.Store && window.Store.get && window.Store.get().gameConfig;
        if (gc && gc.difficulty) diff = gc.difficulty;
      } catch (e) { }
      if (!DIFF[diff]) diff = 'normal';
      var cfg = DIFF[diff];

      var words, wi, tiles, picked, answer, timeLeft, score, streak, bestStreak, over, ended, prevPad, sel, shakeT, popMsg, popT, lastTickSec;

      function pickWords() {
        var pool = WORDS.filter(function (x) { return x.w.length >= cfg.minL && x.w.length <= cfg.maxL; });
        words = [];
        while (words.length < cfg.rounds && pool.length) {
          var i = Math.floor(Math.random() * pool.length);
          words.push(pool[i]); pool.splice(i, 1);
        }
        /* 保底：若池子太小，从全表补 */
        var rest = WORDS.slice();
        while (words.length < cfg.rounds && rest.length) {
          var j = Math.floor(Math.random() * rest.length);
          if (words.indexOf(rest[j]) < 0) words.push(rest[j]);
          rest.splice(j, 1);
        }
      }
      function makeTiles(word) {
        var letters = word.split('');
        /* 打乱（确保不等于原序） */
        for (var i = letters.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var t = letters[i]; letters[i] = letters[j]; letters[j] = t;
        }
        if (letters.join('') === word && word.length > 1) {
          var t2 = letters[0]; letters[0] = letters[1]; letters[1] = t2;
        }
        tiles = letters.map(function (ch, idx) {
          return { ch: ch, i: idx, used: false };
        });
      }
      function loadWord() {
        answer = words[wi];
        picked = [];
        makeTiles(answer.w);
        sel = 0;
        syncHud();
      }
      function syncHud() {
        env.hud({
          score: score, lives: words.length - wi, level: wi + 1,
          extra: cfg.label + ' · 第 ' + (wi + 1) + '/' + words.length + ' 词 · 连击 ' + streak + ' · 剩 ' + Math.ceil(timeLeft) + 's'
        });
      }
      function finish(win) {
        if (ended) return;
        ended = true; over = true;
        var total = score + (win ? 400 + Math.round(timeLeft) * 5 : 0) + bestStreak * 15;
        if (win) env.win({ score: total, extra: cfg.label + ' · 全部拼对！最大连击 ' + bestStreak });
        else env.gameOver({ win: false, score: total, extra: cfg.label + ' · 时间到，完成 ' + wi + '/' + words.length });
      }
      var popMsgColor = '#fde047';
      function pop(txt, color) { popMsg = txt; popT = 1; popMsgColor = color || '#fde047'; }

      function takeFirstFree(letter) {
        for (var i = 0; i < tiles.length; i++) {
          if (!tiles[i].used && tiles[i].ch === letter) return i;
        }
        return -1;
      }
      function undo() {
        if (over || !picked.length) return;
        var t = picked.pop();
        t.used = false;
        sfx.play('back');
      }
      function guess(letter) {
        if (over) return false;
        var idx = takeFirstFree(letter);
        if (idx < 0) { shakeT = 0.3; sfx.play('block'); return false; }
        var t = tiles[idx];
        t.used = true;
        picked.push(t);
        sfx.play('click');
        if (picked.length === answer.w.length) {
          var got = picked.map(function (x) { return x.ch; }).join('');
          if (got === answer.w) {
            streak++;
            if (streak > bestStreak) bestStreak = streak;
            var gain = answer.w.length * 60 * (1 + Math.min(1, streak * 0.15));
            score += Math.round(gain);
            pop('✓ ' + answer.zh + '  +' + Math.round(gain), '#34d399');
            sfx.play('clear');
            wi++;
            syncHud();
            if (wi >= words.length) { finish(true); return true; }
            env.delay(loadWord, 600);
            over = true; /* 过场锁输入 */
            env.delay(function () { if (!ended) over = false; }, 600);
          } else {
            /* 全填错：抖动清空 */
            shakeT = 0.4;
            streak = 0;
            picked.forEach(function (x) { x.used = false; });
            picked = [];
            sfx.play('warn');
            pop('不对，再想想', '#f87171');
            syncHud();
          }
        }
        return true;
      }

      /* ---- 输入 ---- */
      function onDown(e) {
        if (over) return;
        var p = env.pointer(e);
        var g = gridGeom();
        for (var i = 0; i < tiles.length; i++) {
          var t = tiles[i];
          if (t.used) continue;
          var pos = tileXY(g, i);
          if (p.x >= pos.x && p.x <= pos.x + g.tw && p.y >= pos.y && p.y <= pos.y + g.tw) {
            sel = i;
            guess(t.ch);
            return;
          }
        }
      }
      env.canvas.addEventListener('pointerdown', onDown);

      var offKey = env.onKey(function (e, type) {
        if (over || type !== 'down') return;
        if (e.code === 'Backspace') { undo(); return; }
        if (e.code === 'Enter' && picked.length) {
          /* 全填满时回车即校验（一般会自动触发，这里兜底容错） */
          return;
        }
        var k = (e.key || '').toUpperCase();
        if (k.length === 1 && k >= 'A' && k <= 'Z') guess(k);
      });

      function padEdge(k) {
        var v = !!env.pad[k], p = !!prevPad[k];
        prevPad[k] = v;
        return v && !p;
      }
      function freeIdx() {
        var arr = [];
        for (var i = 0; i < tiles.length; i++) if (!tiles[i].used) arr.push(i);
        return arr;
      }
      function updateInput() {
        if (over) return;
        var free = freeIdx();
        if (!free.length) return;
        var cur = free.indexOf(sel); if (cur < 0) cur = 0;
        if (padEdge('left')) { sel = free[(cur - 1 + free.length) % free.length]; sfx.play('rotate'); }
        if (padEdge('right')) { sel = free[(cur + 1) % free.length]; sfx.play('rotate'); }
        if (padEdge('a')) guess(tiles[sel].ch);
        if (padEdge('b')) undo();
      }

      function gridGeom() {
        var n = tiles.length;
        var cols = n <= COLS ? n : COLS;
        var rows = Math.ceil(n / COLS);
        var tw = Math.min(88, (W - 60 - (cols - 1) * 12) / cols);
        return { cols: cols, rows: rows, tw: tw, gap: 12, x0: (W - (cols * tw + (cols - 1) * 12)) / 2, y0: 330 };
      }
      function tileXY(g, i) {
        var r = Math.floor(i / COLS);
        var c = n2(i, g);
        return { x: g.x0 + c * (g.tw + g.gap), y: g.y0 + r * (g.tw + g.gap) };
      }
      function n2(i, g) { return g.cols === COLS ? i % COLS : i % g.cols; }

      function reset() {
        pickWords();
        wi = 0; picked = []; answer = words[0];
        timeLeft = cfg.time; score = 0; streak = 0; bestStreak = 0;
        over = false; ended = false; prevPad = {}; shakeT = 0; popT = 0; popMsg = ''; lastTickSec = -1;
        makeTiles(answer.w); sel = 0;
        syncHud();
      }

      function update(dt) {
        var i;
        updateInput();
        if (over) {
          if (!ended) { /* 过场/等待期动画照走 */ }
          if (popT > 0) popT -= dt;
          if (shakeT > 0) shakeT -= dt;
          return;
        }
        timeLeft -= dt;
        if (timeLeft <= 0) { timeLeft = 0; syncHud(); finish(false); return; }
        if (popT > 0) popT -= dt;
        if (shakeT > 0) shakeT -= dt;
        var sec = Math.ceil(timeLeft);
        if (sec <= 10 && sec !== lastTickSec) {
          lastTickSec = sec;
          sfx.play('rotate');
        }
        syncHud();
      }

      function render() {
        var i;
        ctx.save();
        if (shakeT > 0) ctx.translate(Math.sin(shakeT * 60) * 6, 0);
        ctx.fillStyle = '#1a130a';
        ctx.fillRect(-10, -10, W + 20, H + 20);
        ctx.fillStyle = '#241a0e';
        ctx.fillRect(0, 0, W, H);

        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 26px system-ui, sans-serif';
        ctx.fillText('🔤 单词拼图', W / 2, 40);
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        ctx.font = '14px system-ui, sans-serif';
        ctx.fillText('键盘敲字母 / 点块 / 手柄左右+A，B 回退', W / 2, 66);

        /* 题面 */
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 46px system-ui, sans-serif';
        ctx.fillText(answer.zh, W / 2, 140);
        ctx.fillStyle = 'rgba(255,255,255,.4)';
        ctx.font = '16px system-ui, sans-serif';
        ctx.fillText(answer.w.length + ' 个字母', W / 2, 180);

        /* 答题槽 */
        var g = gridGeom();
        var slotW = Math.min(64, (W - 40 - (answer.w.length - 1) * 10) / answer.w.length);
        var sx0 = (W - (answer.w.length * slotW + (answer.w.length - 1) * 10)) / 2;
        for (i = 0; i < answer.w.length; i++) {
          var px = sx0 + i * (slotW + 10);
          ctx.strokeStyle = picked[i] ? '#34d399' : 'rgba(255,255,255,.35)';
          ctx.lineWidth = 2;
          ctx.strokeRect(px, 230, slotW, slotW);
          if (picked[i]) {
            ctx.fillStyle = '#34d399';
            ctx.font = 'bold ' + Math.floor(slotW * 0.6) + 'px system-ui, sans-serif';
            ctx.fillText(picked[i].ch, px + slotW / 2, 230 + slotW / 2);
          }
        }

        /* 字母块 */
        for (i = 0; i < tiles.length; i++) {
          var t = tiles[i];
          var pos = tileXY(g, i);
          var isSel = i === sel && !t.used;
          ctx.fillStyle = t.used ? 'rgba(255,255,255,.08)' : (isSel ? '#f59e0b' : '#fde68a');
          ctx.beginPath();
          if (env.roundRect) env.roundRect(pos.x, pos.y, g.tw, g.tw, 12); else ctx.rect(pos.x, pos.y, g.tw, g.tw);
          ctx.fill();
          if (isSel) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); }
          ctx.fillStyle = t.used ? 'rgba(255,255,255,.25)' : '#422006';
          ctx.font = 'bold ' + Math.floor(g.tw * 0.52) + 'px system-ui, sans-serif';
          ctx.fillText(t.ch, pos.x + g.tw / 2, pos.y + g.tw / 2);
        }

        /* 进度点 */
        for (i = 0; i < words.length; i++) {
          ctx.beginPath();
          ctx.arc(W / 2 - (words.length - 1) * 12 + i * 24, 300, 6, 0, Math.PI * 2);
          ctx.fillStyle = i < wi ? '#34d399' : (i === wi ? '#fbbf24' : 'rgba(255,255,255,.25)');
          ctx.fill();
        }

        /* 反馈气泡 */
        if (popT > 0 && popMsg) {
          ctx.globalAlpha = Math.max(0, Math.min(1, popT));
          ctx.fillStyle = popMsgColor;
          ctx.font = 'bold 22px system-ui, sans-serif';
          ctx.fillText(popMsg, W / 2, 520);
          ctx.globalAlpha = 1;
        }

        /* 时间条 */
        var frac = Math.max(0, timeLeft / cfg.time);
        ctx.fillStyle = 'rgba(255,255,255,.12)';
        ctx.fillRect(60, H - 26, 440, 10);
        ctx.fillStyle = frac < 0.2 ? '#ef4444' : '#fbbf24';
        ctx.fillRect(60, H - 26, 440 * frac, 10);
        ctx.restore();
      }

      reset();
      env.loop(function (dt) { update(dt); render(); });

      env.canvas.__auto = {
        state: function () {
          return {
            wi: wi, total: words.length, score: score, streak: streak, over: over,
            timeLeft: timeLeft, answer: answer ? answer.w : '', picked: picked.length,
            tiles: tiles.map(function (t) { return t.ch + (t.used ? '*' : ''); })
          };
        },
        guess: function (ch) { return guess(ch); },
        undo: function () { undo(); },
        geom: function () { var g = gridGeom(); return { x0: g.x0, y0: g.y0, tw: g.tw, gap: g.gap }; },
        skipWord: function () { /* 测试钩子：直接答对当前词 */
          if (over) return;
          answer.w.split('').forEach(function (ch) { guess(ch); });
        },
        setTime: function (t) { timeLeft = t; }
      };

      return {
        start: function () { syncHud(); },
        restart: function () { reset(); },
        destroy: function () {
          if (offKey) offKey();
          env.canvas.removeEventListener('pointerdown', onDown);
        }
      };
    }
  });
})(window);
