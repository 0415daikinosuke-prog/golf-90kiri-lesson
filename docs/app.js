(function () {
  'use strict';

  var LINE_ID = '@966ksyhp';
  var LINE_ADD_URL = 'https://line.me/R/ti/p/' + LINE_ID;
  // Lステップ側の受信設定と対になっている。形式を変えないこと。
  function lineMessageUrl(code) {
    return 'https://line.me/R/oaMessage/' + LINE_ID + '/?' + encodeURIComponent(code);
  }

  /* =========================================================
   * 90切り現在地診断
   * ========================================================= */

  var AXES = {
    A: { name: 'ティーショット' },
    B: { name: '攻め方・マネジメント' },
    C: { name: '100ヤード以内' },
    D: { name: 'パター' },
    E: { name: '再現性' }
  };
  var AXIS_ORDER = ['A', 'B', 'C', 'D', 'E'];

  // options: [選択肢の文面, 点数]。点数は悪い状態ほど高い（0〜2）。axis が null の質問は採点対象外。
  var QUESTIONS = [
    { axis: null, text: '平均スコアは？', options: [['90〜94', 0], ['95〜99', 0], ['100前後', 0], ['89以下', 0]] },
    { axis: null, text: '月に何回ラウンドしますか？', options: [['1回未満', 0], ['1〜2回', 0], ['3回以上', 0]] },

    { axis: 'A', text: '直近3ラウンドで、ティーショットのOB・ペナルティは何回ありましたか？', options: [['0回', 0], ['1〜2回', 1], ['3回以上', 2]] },
    { axis: 'A', text: 'ティーショットで「右か左か分からない」大曲がりが出るのは？', options: [['ほぼない', 0], ['ラウンドに1〜2回', 1], ['後半に増える', 2]] },
    { axis: 'A', text: '苦手なティーショットはありますか？', options: [['狭いホール', 1], ['左がOB', 1], ['朝イチ・最終ホール', 1]] },

    { axis: 'B', text: 'グリーンまで残り200ヤード以上、どう打ちますか？', options: [['一番飛ぶクラブで狙う', 2], ['得意な距離を残す', 0], ['その時の気分', 1]] },
    { axis: 'B', text: 'ピンが端にある時、狙うのは？', options: [['ピンを狙う', 2], ['グリーン中央', 0], ['場合による', 1]] },
    { axis: 'B', text: '林やバンカーに入った時、どうしますか？', options: [['出せる所へ出す', 0], ['グリーンを狙う', 2], ['ハマりやすい', 1]] },
    { axis: 'B', text: '「今日は調子がいい」と感じたホールで大叩きした経験は？', options: [['よくある', 2], ['たまに', 1], ['ほぼない', 0]] },

    { axis: 'C', text: '残り100ヤード以内から、グリーンに乗るのは何回に何回？', options: [['8割以上', 0], ['半分くらい', 1], ['半分以下', 2]] },
    { axis: 'C', text: 'グリーン周りでザックリ・トップは？', options: [['ほぼない', 0], ['ラウンドに1〜2回', 1], ['3回以上', 2]] },
    { axis: 'C', text: 'バンカーから1回で出せるのは？', options: [['ほぼ出せる', 0], ['半分', 1], ['苦手で避けたい', 2]] },

    { axis: 'D', text: '1ラウンドの3パットは？', options: [['0〜1回', 0], ['2〜3回', 1], ['4回以上', 2]] },
    { axis: 'D', text: '1m前後のパットを外すのは？', options: [['ほぼない', 0], ['たまに', 1], ['プレッシャーがかかる場面で増える', 2]] },
    { axis: 'D', text: 'ロングパットで、カップから1m以上離れるのは？', options: [['ほぼない', 0], ['半分くらい', 1], ['よくある', 2]] },

    { axis: 'E', text: '練習場とコースのスイングは？', options: [['ほぼ同じ', 0], ['少し違う', 1], ['別人に感じる', 2]] },
    { axis: 'E', text: '後半9ホールでスコアが崩れるのは？', options: [['ほぼない', 0], ['たまに', 1], ['よくある', 2]] },
    { axis: 'E', text: 'ミスした直後のホールで、引きずって崩れるのは？', options: [['切り替えられる', 0], ['たまに', 1], ['よくある', 2]] }
  ];

  var TYPES = {
    A: {
      name: 'OB1発で終わる型', code: '診断結果A',
      hit: '練習量の問題じゃありません。1ラウンドのOBで打数を落としています',
      step: 'ティーショットだけ、狙い幅を決める（ドライバーの許容ラインを先に決める）',
      bridge: '曲がりの原因がスイングか狙い方かは、動画を見れば分かります'
    },
    B: {
      name: '攻め損ない型', code: '診断結果B',
      hit: '技術より判断で落としています。プロでもやらない攻め方を選んでいる場面があります',
      step: '残り距離で『狙う／残す』を先に決めるルールを1つだけ持つ',
      bridge: 'スコアカードと動画を合わせると、落とした判断の場面が特定できます'
    },
    C: {
      name: '100ヤード以内で漏れる型', code: '診断結果C',
      hit: 'グリーンに近づくほど打数が増えています。ここは練習の配分を変えるだけで一番早く減る場所です',
      step: 'アプローチは1クラブに絞って距離感を作る',
      bridge: 'ザックリ・トップの出方は動画の構えで大体分かります'
    },
    D: {
      name: '3パット型', code: '診断結果D',
      hit: 'ショットが良くても、最後で返しています',
      step: 'ロングパットは『1mの円に入れる』だけを目標にする',
      bridge: 'ストロークの軌道は正面動画で確認できます'
    },
    E: {
      name: 'コースで別人型', code: '診断結果E',
      hit: '技術は足りています。崩れるのは後半とミスの直後。再現性の問題です',
      step: '後半用に、調子が落ちた時の『逃げの1クラブ・1ルーティン』を決めておく',
      bridge: '練習場の動画と比べて、コースで変わる動きを特定します'
    }
  };

  // 全軸がこの割合以下なら「突出した落とし場所なし」とする（各軸の満点に対する割合）
  var LOW_THRESHOLD = 1 / 3;

  // 軸ごとの満点を質問データから算出
  AXIS_ORDER.forEach(function (k) { AXES[k].max = 0; });
  QUESTIONS.forEach(function (q) {
    if (!q.axis) return;
    AXES[q.axis].max += Math.max.apply(null, q.options.map(function (o) { return o[1]; }));
  });

  function score(answers) {
    var s = {};
    AXIS_ORDER.forEach(function (k) { s[k] = 0; });
    QUESTIONS.forEach(function (q, i) {
      if (q.axis && answers[i] != null) s[q.axis] += q.options[answers[i]][1];
    });
    return s;
  }

  // 満点が軸ごとに違うため、割合（得点÷満点）で比べる。同点判定は誤差を避けて整数の掛け算で行う。
  function judge(scores) {
    var top = AXIS_ORDER[0];
    AXIS_ORDER.forEach(function (k) {
      if (scores[k] * AXES[top].max > scores[top] * AXES[k].max) top = k;
    });
    var tied = AXIS_ORDER.filter(function (k) {
      return scores[k] * AXES[top].max === scores[top] * AXES[k].max;
    });
    var topRatio = scores[top] / AXES[top].max;
    if (topRatio <= LOW_THRESHOLD + 1e-9) return { kind: 'low', tied: tied };
    if (tied.length > 1) return { kind: 'tie', tied: tied };
    return { kind: 'type', type: top, tied: tied, ratio: topRatio };
  }

  // 回答の傾向からのごく粗い目安。実測ではない旨を必ず併記する。
  function lossEstimate(ratio) {
    if (ratio >= 0.8) return '4〜5';
    if (ratio >= 0.5) return '2〜3';
    return '1〜2';
  }

  var app = document.getElementById('diag-app');
  var diagSection = document.getElementById('diagnosis');
  var introHtml = app.innerHTML;
  var answers = [];
  var current = 0;
  var lastResult = '';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function toTop() {
    var y = diagSection.getBoundingClientRect().top + window.pageYOffset;
    window.scrollTo(0, y);
  }

  function showIntro() {
    app.innerHTML = introHtml;
    document.getElementById('diag-start').addEventListener('click', startDiag);
  }

  function startDiag() {
    answers = [];
    current = 0;
    renderQuestion();
    toTop();
  }

  function renderQuestion() {
    var q = QUESTIONS[current];
    var total = QUESTIONS.length;
    app.innerHTML = '';

    var top = el('div', 'q-top');
    top.appendChild(el('span', 'q-axis', q.axis ? AXES[q.axis].name : '基本'));
    top.appendChild(el('span', null, '質問 ' + (current + 1) + ' / ' + total));
    app.appendChild(top);

    var prog = el('div', 'progress');
    prog.setAttribute('role', 'progressbar');
    prog.setAttribute('aria-valuemin', '0');
    prog.setAttribute('aria-valuemax', String(total));
    prog.setAttribute('aria-valuenow', String(current));
    var fill = el('i');
    fill.style.width = (current / total * 100) + '%';
    prog.appendChild(fill);
    app.appendChild(prog);

    var h = el('h2', 'q-text', q.text);
    h.tabIndex = -1;
    app.appendChild(h);

    var opts = el('div', 'q-opts');
    q.options.forEach(function (o, i) {
      var b = el('button', 'q-opt' + (answers[current] === i ? ' is-picked' : ''), o[0]);
      b.type = 'button';
      b.addEventListener('click', function () { pick(i, b); });
      opts.appendChild(b);
    });
    app.appendChild(opts);

    if (current > 0) {
      var back = el('button', 'q-back', '前の質問に戻る');
      back.type = 'button';
      back.addEventListener('click', function () { current--; renderQuestion(); });
      app.appendChild(back);
    }
  }

  var locking = false;
  function pick(i, btn) {
    if (locking) return;
    locking = true;
    answers[current] = i;
    Array.prototype.forEach.call(app.querySelectorAll('.q-opt'), function (b) { b.classList.remove('is-picked'); });
    btn.classList.add('is-picked');
    setTimeout(function () {
      locking = false;
      if (current < QUESTIONS.length - 1) {
        current++;
        renderQuestion();
      } else {
        renderResult();
        toTop();
      }
    }, 180);
  }

  function block(title) {
    var d = el('div', 'result-block');
    d.appendChild(el('h3', null, title));
    return d;
  }

  function linkBtn(cls, text, href, newTab) {
    var a = el('a', 'btn btn-block ' + cls, text);
    a.href = href;
    if (newTab) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }

  function renderResult() {
    var scores = score(answers);
    var r = judge(scores);
    var names = r.tied.map(function (k) { return '「' + AXES[k].name + '」'; }).join('と');
    app.innerHTML = '';

    app.appendChild(el('p', 'result-label', 'あなたの診断結果'));

    var t = TYPES[r.type];
    if (r.kind === 'type') {
      lastResult = t.name;
      app.appendChild(el('h2', 'result-type', t.name));
      app.appendChild(el('p', 'result-hit', t.hit + '。'));

      var lb = block('推定ロス');
      var lp = el('p', 'loss');
      lp.appendChild(document.createTextNode(AXES[r.type].name + 'で、1ラウンドあたり'));
      lp.appendChild(el('b', null, '約' + lossEstimate(r.ratio) + '打'));
      lb.appendChild(lp);
      lb.appendChild(el('p', 'small', '回答の傾向から出した目安です。実際のスコアを測った数字ではありません。'));
      app.appendChild(lb);
    } else if (r.kind === 'tie') {
      lastResult = '絞り切れず（' + r.tied.map(function (k) { return AXES[k].name; }).join('・') + '）';
      app.appendChild(el('h2', 'result-type', '絞り切れませんでした'));
      app.appendChild(el('p', 'result-hit', names + 'が同じ高さで並びました。今回の回答だけでは、落とし場所を1つに断定できません。'));
    } else {
      lastResult = '突出した落とし場所なし';
      app.appendChild(el('h2', 'result-type', '突出した落とし場所はありませんでした'));
      app.appendChild(el('p', 'result-hit', '5つの場面のどれも点数が低く、打数が特定の場面に集まっているとは言えない結果でした。無理に1つのタイプには当てはめません。'));
    }

    var bb = block('5つの場面のスコア（高いほど打数を落としやすい）');
    var bars = el('div', 'bars');
    AXIS_ORDER.forEach(function (k) {
      var row = el('div', 'bar-row' + (r.kind !== 'low' && r.tied.indexOf(k) >= 0 ? ' is-top' : ''));
      var head = el('div', 'bar-head');
      head.appendChild(el('span', null, AXES[k].name));
      head.appendChild(el('span', null, scores[k] + ' / ' + AXES[k].max));
      row.appendChild(head);
      var bar = el('div', 'bar');
      var f = el('i');
      f.style.width = Math.round(scores[k] / AXES[k].max * 100) + '%';
      bar.appendChild(f);
      row.appendChild(bar);
      bars.appendChild(row);
    });
    bb.appendChild(bars);
    app.appendChild(bb);

    var sb = block('最初にやること1つ');
    var stepText;
    if (r.kind === 'type') stepText = t.step;
    else if (r.kind === 'tie') stepText = '次のラウンドで、' + names + 'の打数だけをスコアカードにメモする。どちらで多く落としているかが分かります';
    else stepText = '次の1ラウンドだけ、スコアカードに「打数を落とした場面」をメモする。偏りが見えてきます';
    sb.appendChild(el('p', 'first-step', stepText + '。'));
    app.appendChild(sb);

    var mb = block('モニターレッスンのご案内');
    var bridge = r.kind === 'type'
      ? t.bridge + '。'
      : 'スイング動画2本があれば、どこで打数を落としているかを林大貴が直接確認します。';
    mb.appendChild(el('p', 'bridge', bridge + 'オンラインレッスンのモニターを先着5名・2,980円で募集しています。'));
    var cta = el('div', 'result-cta');
    cta.appendChild(linkBtn('btn-primary', 'モニターに申し込む', '#apply', false));
    var lineWrap = el('div');
    if (r.kind === 'type') {
      lineWrap.appendChild(linkBtn('btn-line', 'LINEで明日のアドバイスを受け取る', lineMessageUrl(t.code), true));
      lineWrap.appendChild(el('p', 'line-note', 'ボタンを押すとLINEが開きます。そのまま送信すると、明日からタイプ別のアドバイスが届きます'));
    } else {
      lineWrap.appendChild(linkBtn('btn-line', 'LINEで相談する', LINE_ADD_URL, true));
    }
    cta.appendChild(lineWrap);
    mb.appendChild(cta);
    app.appendChild(mb);

    var retry = el('button', 'q-back retry', 'もう一度診断する');
    retry.type = 'button';
    retry.addEventListener('click', function () { showIntro(); toTop(); });
    app.appendChild(retry);
  }

  document.getElementById('diag-start').addEventListener('click', startDiag);

  /* =========================================================
   * 申込フォーム
   * ========================================================= */

  var form = document.getElementById('apply-form');
  var closedBox = document.getElementById('apply-closed');
  var doneBox = document.getElementById('apply-done');
  var errBox = document.getElementById('form-error');
  var submitBtn = document.getElementById('apply-submit');
  var remainNote = document.getElementById('remain-note');
  var priceStatus = document.getElementById('price-status');
  var config = { endpoint: '', accepting: true, stripeUrl: '' };

  var CLOSED = {
    full: ['モニターの受付は終了しました', '先着5名の定員に達したため、申込を締め切りました。次回の募集は公式LINEでお知らせします。'],
    closed: ['ただいま申込の受付を停止しています', '受付の再開は公式LINEでお知らせします。'],
    preparing: ['申込フォームは準備中です', '受付開始は公式LINEでお知らせします。'],
    unknown: ['受付状況を確認できませんでした', '通信環境をご確認のうえ、ページを読み込み直してください。解決しない場合は公式LINEからご連絡ください。']
  };

  function showClosed(reason) {
    var c = CLOSED[reason] || CLOSED.closed;
    document.getElementById('closed-title').textContent = c[0];
    document.getElementById('closed-text').textContent = c[1];
    form.hidden = true;
    closedBox.hidden = false;
    remainNote.textContent = '';
    priceStatus.hidden = reason !== 'full' && reason !== 'closed';
    priceStatus.textContent = reason === 'full' ? '定員に達したため受付を終了しました' : '現在、受付を停止しています';
  }

  function showOpen(remaining) {
    closedBox.hidden = true;
    form.hidden = false;
    if (typeof remaining === 'number') {
      remainNote.textContent = '現在の残り枠：' + remaining + '名';
      priceStatus.hidden = false;
      priceStatus.textContent = '残り' + remaining + '名';
    }
  }

  function getJson(url, opts) {
    return fetch(url, opts).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  function init() {
    getJson('config.json', { cache: 'no-store' })
      .then(function (c) { config = c; })
      .catch(function () { /* 既定値のまま続行 */ })
      .then(function () {
        if (config.accepting === false) return showClosed('closed');
        if (!config.endpoint) return showClosed('preparing');
        return getJson(config.endpoint, { cache: 'no-store' }).then(function (s) {
          if (!s.accepting) return showClosed('closed');
          if (s.full) return showClosed('full');
          showOpen(s.remaining);
        });
      })
      .catch(function () { showClosed('unknown'); });
  }

  function fieldOf(input) {
    var n = input;
    while (n && !(n.classList && n.classList.contains('field'))) n = n.parentNode;
    return n;
  }

  function validate() {
    var firstBad = null;
    Array.prototype.forEach.call(form.querySelectorAll('.field'), function (f) { f.classList.remove('is-error'); });
    Array.prototype.forEach.call(form.querySelectorAll('[required]'), function (input) {
      var ok;
      if (input.type === 'radio') ok = !!form.querySelector('input[name="' + input.name + '"]:checked');
      else if (input.type === 'checkbox') ok = input.checked;
      else ok = input.value.trim() !== '';
      if (!ok) {
        var f = fieldOf(input);
        if (f) f.classList.add('is-error');
        if (!firstBad) firstBad = input;
      }
    });
    return firstBad;
  }

  function showError(msg) {
    errBox.textContent = msg;
    errBox.hidden = false;
  }

  function val(name) {
    var n = form.elements[name];
    return n && n.value != null ? String(n.value).trim() : '';
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    errBox.hidden = true;
    var bad = validate();
    if (bad) {
      showError('未入力の必須項目があります。赤く表示された項目をご確認ください。');
      var f = fieldOf(bad);
      if (f) f.scrollIntoView({ block: 'center' });
      return;
    }
    if (form.elements.website.value) return; // ボット対策

    var data = {
      name: val('name'), lineName: val('lineName'), avgScore: val('avgScore'), bestScore: val('bestScore'),
      years: val('years'), lossScene: val('lossScene'), focus: val('focus'), goal: val('goal'),
      survey: val('survey'), publish: val('publish'), agree: '同意', diagnosis: lastResult
    };

    submitBtn.disabled = true;
    submitBtn.textContent = '送信中…';
    // Content-Type を text/plain にしているのは、Apps Script がプリフライト（OPTIONS）に応答できないため
    getJson(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(data)
    }).then(function (res) {
      if (res.ok) {
        if (typeof res.remaining === 'number') {
          priceStatus.textContent = res.remaining > 0 ? '残り' + res.remaining + '名' : '定員に達したため受付を終了しました';
        }
        return showDone(res.stripeUrl || config.stripeUrl);
      }
      if (res.reason === 'full' || res.reason === 'closed') return showClosed(res.reason);
      throw new Error(res.reason || 'error');
    }).catch(function () {
      submitBtn.disabled = false;
      submitBtn.textContent = 'この内容で申し込む';
      showError('送信できませんでした。通信環境をご確認のうえ、もう一度お試しください。解決しない場合は公式LINEからご連絡ください。');
    });
  });

  function showDone(stripeUrl) {
    form.hidden = true;
    remainNote.textContent = '';
    var pay = document.getElementById('pay-link');
    var text = document.getElementById('done-text');
    if (stripeUrl && /^https:\/\//.test(stripeUrl)) {
      pay.href = stripeUrl;
      pay.hidden = false;
      text.textContent = 'ありがとうございます。下のボタンからお支払いを済ませたあと、公式LINEのトークにスイング動画2本（正面・後方）をお送りください。';
    } else {
      text.textContent = 'ありがとうございます。お支払い方法は公式LINEでご案内します。公式LINEを開いて、フォームにご記入の表示名でメッセージをお送りください。';
    }
    doneBox.hidden = false;
    doneBox.scrollIntoView({ block: 'center' });
    doneBox.focus({ preventScroll: true });
  }

  init();
})();
