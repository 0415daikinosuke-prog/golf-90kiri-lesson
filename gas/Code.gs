/**
 * 林大貴 オンラインレッスン 申込受付（Google Apps Script）
 *
 * スプレッドシートに紐づけて使う。
 *   - 「申込一覧」シート：申込が1行ずつ入る
 *   - 「設定」シート　　：受付ON/OFF・定員・Stripe決済リンク・通知先メール
 * 最初に1回だけ setup を実行し、ウェブアプリとしてデプロイする（手順は README.md）。
 */

// スプレッドシートに紐づけずに単独のスクリプトとして使う場合は、ここにスプレッドシートのIDを入れる。
// （URL の /d/ と /edit の間の文字列。紐づけて使う場合は空のままでよい）
var SPREADSHEET_ID = '';

var SHEET_APPS = '申込一覧';
var SHEET_CONF = '設定';
var CANCEL = 'キャンセル';

var HEADERS = [
  '受付日時', 'ステータス', 'お名前', 'LINEの表示名', '平均スコア', 'ベストスコア', 'ゴルフ歴',
  '一番落としている場面', '見てほしいクラブ・場面', '90切りの目標',
  '感想アンケート', '感想の掲載', '注意事項への同意', '診断結果（参考）'
];
var FIELDS = [
  'name', 'lineName', 'avgScore', 'bestScore', 'years',
  'lossScene', 'focus', 'goal', 'survey', 'publish', 'agree', 'diagnosis'
];
var REQUIRED = ['name', 'lineName', 'avgScore', 'years', 'lossScene', 'focus', 'goal', 'survey', 'publish', 'agree'];

function book_() {
  return SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

/** 最初に1回だけ実行する。シートと設定欄を作る。 */
function setup() {
  var ss = book_();

  var apps = ss.getSheetByName(SHEET_APPS) || ss.insertSheet(SHEET_APPS);
  if (apps.getLastRow() === 0) {
    apps.appendRow(HEADERS);
    apps.setFrozenRows(1);
    apps.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  }

  var conf = ss.getSheetByName(SHEET_CONF) || ss.insertSheet(SHEET_CONF);
  if (conf.getLastRow() === 0) {
    conf.getRange(1, 1, 5, 3).setValues([
      ['項目', '値', '説明'],
      ['受付', 'ON', 'ON で受付中、OFF で受付停止。'],
      ['定員', 5, '申込一覧の件数（ステータスが「キャンセル」の行を除く）がこの数に達すると自動で締め切り。'],
      ['Stripe決済リンク', '', '申込完了画面の「お支払いに進む」ボタンのリンク先。空欄ならLINEで案内する文面になる。'],
      ['通知先メール', Session.getEffectiveUser().getEmail(), '申込が入ったときに通知するメールアドレス。カンマ区切りで複数可。']
    ]);
    conf.getRange(1, 1, 1, 3).setFontWeight('bold');
    conf.getRange('B2').setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(['ON', 'OFF'], true).build()
    );
    conf.setColumnWidth(1, 150);
    conf.setColumnWidth(2, 320);
    conf.setColumnWidth(3, 560);
  }
}

function readConf_() {
  var sheet = book_().getSheetByName(SHEET_CONF);
  var rows = sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 2).getValues();
  var c = {};
  rows.forEach(function (r) { c[String(r[0]).trim()] = r[1]; });
  var capacity = parseInt(c['定員'], 10);
  return {
    accepting: String(c['受付']).trim().toUpperCase() === 'ON',
    capacity: isNaN(capacity) ? 5 : capacity,
    stripeUrl: String(c['Stripe決済リンク'] || '').trim(),
    notify: String(c['通知先メール'] || '').trim()
  };
}

function countApps_() {
  var sheet = book_().getSheetByName(SHEET_APPS);
  var last = sheet.getLastRow();
  if (last < 2) return 0;
  return sheet.getRange(2, 1, last - 1, 2).getValues().filter(function (r) {
    return r[0] !== '' && String(r[1]).trim() !== CANCEL;
  }).length;
}

function status_() {
  var c = readConf_();
  var count = countApps_();
  var remaining = Math.max(c.capacity - count, 0);
  return { accepting: c.accepting, capacity: c.capacity, remaining: remaining, full: remaining === 0 };
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** 文字列が数式として解釈されないようにする */
function safe_(v) {
  var s = String(v == null ? '' : v).slice(0, 500);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** 受付状況の照会（サイトがページ表示時に呼ぶ） */
function doGet() {
  return json_(status_());
}

/** 申込の受付 */
function doPost(e) {
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, reason: 'invalid' });
  }
  for (var i = 0; i < REQUIRED.length; i++) {
    if (!String(data[REQUIRED[i]] || '').trim()) return json_({ ok: false, reason: 'invalid' });
  }

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
  } catch (err) {
    return json_({ ok: false, reason: 'busy' });
  }

  var conf, remainingAfter;
  try {
    conf = readConf_();
    if (!conf.accepting) return json_({ ok: false, reason: 'closed' });
    var count = countApps_();
    if (count >= conf.capacity) return json_({ ok: false, reason: 'full' });

    var row = [new Date(), '申込'].concat(FIELDS.map(function (k) { return safe_(data[k]); }));
    book_().getSheetByName(SHEET_APPS).appendRow(row);
    remainingAfter = conf.capacity - count - 1;
  } finally {
    lock.releaseLock();
  }

  // 通知の失敗で申込そのものを失敗扱いにしない（行は既に保存済み）
  try {
    if (conf.notify) {
      MailApp.sendEmail(
        conf.notify,
        '【モニター申込】' + data.name + ' 様（残り' + remainingAfter + '枠）',
        HEADERS.slice(2).map(function (h, idx) { return h + '：' + (data[FIELDS[idx]] || ''); }).join('\n') +
          '\n\n一覧：' + book_().getUrl()
      );
    }
  } catch (err) {
    console.error('通知メールの送信に失敗: ' + err);
  }

  return json_({ ok: true, stripeUrl: conf.stripeUrl, remaining: remainingAfter });
}
