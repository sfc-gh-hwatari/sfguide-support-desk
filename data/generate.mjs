// Synthetic data for サポートデスク (fictional そらまど家電 お客様相談室). No dependencies.
//   node data/generate.mjs        -> data/*.csv (fixed seed, same output every run)
// Seed 20261210. As-of 2026-12-10 10:00 JST. Tickets 2026-06-01 .. 2026-12-10.
// All timestamps are JST wall-clock (loaded as TIMESTAMP_NTZ).
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ARTICLES } from "./kb.mjs";

const OUT = dirname(fileURLToPath(import.meta.url));
const SEED = 20261210;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEED);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const chance = (p) => rnd() < p;
const randint = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const weighted = (pairs) => {
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  let r = rnd() * total;
  for (const [v, w] of pairs) { if ((r -= w) <= 0) return v; }
  return pairs[pairs.length - 1][0];
};
function poisson(l) { let L = Math.exp(-l), k = 0, p = 1; do { k++; p *= rnd(); } while (p > L); return k - 1; }
function lognormal(median, sigma) {
  const u = 1 - rnd(), v = rnd();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return median * Math.exp(sigma * z);
}

// ---------------------------------------------------------------- time helpers (JST wall clock as UTC fields)
const T = (s) => new Date(s + "Z").getTime();
const AS_OF = T("2026-12-10T10:00:00");
const START = T("2026-06-01T00:00:00");
const HOUR = 3600_000, DAY = 24 * HOUR;
const fmt = (ms) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
const dateOnly = (ms) => new Date(ms).toISOString().slice(0, 10);
const dow = (ms) => new Date(ms).getUTCDay();

// ---------------------------------------------------------------- masters
const PRODUCTS = [
  ["P01", "ロボット掃除機", "SRMD-CL7", "ロボット掃除機 SRMD-CL7", "2025-09-01"],
  ["P02", "ロボット掃除機", "SRMD-CL5", "ロボット掃除機 SRMD-CL5", "2024-10-01"],
  ["P03", "空気清浄機", "SRMD-AP3", "空気清浄機 SRMD-AP3", "2024-09-01"],
  ["P04", "電気圧力鍋", "SRMD-PC4", "電気圧力鍋 SRMD-PC4", "2025-03-01"],
  ["P05", "衣類乾燥機", "SRMD-CD6", "衣類乾燥機 SRMD-CD6", "2024-11-01"],
  ["P06", "電気ケトル", "SRMD-KT1", "電気ケトル SRMD-KT1", "2024-04-01"],
  ["P07", "スマート家電アプリ", "APP", "そらまどアプリ", "2024-04-01"],
  ["P08", "交換フィルターの定期便", "SUB", "交換フィルターの定期便", "2024-04-01"],
];
const AGENTS = [
  ["A01", "佐々木 美咲", "一次対応"], ["A02", "中村 健太", "一次対応"], ["A03", "小林 由佳", "一次対応"],
  ["A04", "加藤 翔", "一次対応"], ["A05", "吉田 彩", "一次対応"], ["A06", "山口 大輔", "一次対応"],
  ["A07", "井上 拓也", "製品担当"], ["A08", "松本 真理子", "スーパーバイザー"],
];
const SURNAMES = ["田中", "鈴木", "高橋", "伊藤", "渡辺", "山本", "中島", "石井", "森", "清水", "林", "斎藤", "池田", "橋本", "阿部", "石川", "前田", "藤田", "岡田", "後藤", "長谷川", "村上", "近藤", "坂本", "遠藤", "青木", "西村", "福田", "太田", "三浦", "藤井", "岡本", "松田", "中川", "原田", "小野", "竹内", "金子", "和田", "中野", "野口", "菅原", "上田", "杉山", "千葉", "大野", "市川", "安藤"];
const GIVEN = ["陽子", "直樹", "恵", "大輝", "智子", "誠", "優子", "健一", "愛", "隆", "真由美", "翔太", "裕子", "和也", "美穂", "拓海", "香織", "亮", "千尋", "浩二", "里奈", "洋平", "麻衣", "修", "彩花", "達也", "由美", "悠斗", "奈々", "正樹", "春香", "勇気", "明美", "颯", "沙織", "博之", "結衣", "賢治", "舞", "蓮"];

const customers = [];
for (let i = 1; i <= 1650; i++) {
  const id = `C${String(i).padStart(5, "0")}`;
  const name = `${pick(SURNAMES)} ${pick(GIVEN)}`;
  const since = START - randint(30, 1100) * DAY;
  customers.push({ id, name, email: `c${String(i).padStart(5, "0")}@example.com`, since, owns: new Set() });
}

// Orders / product registrations
const orders = [];
let orderSeq = 50001;
const OWN_W = [["P01", 20], ["P02", 16], ["P03", 20], ["P04", 14], ["P05", 10], ["P06", 14]];
for (const c of customers) {
  const n = weighted([[1, 55], [2, 33], [3, 12]]);
  for (let k = 0; k < n; k++) {
    const p = weighted(OWN_W);
    if (c.owns.has(p)) continue;
    const launch = T(PRODUCTS.find((x) => x[0] === p)[4] + "T00:00:00");
    const from = Math.max(launch, c.since);
    const at = from + rnd() * Math.max(DAY, AS_OF - 20 * DAY - from);
    const channel = weighted([["公式ストア", 45], ["家電量販店", 35], ["通販サイト", 20]]);
    const ext = chance(0.22) && ["P01", "P02", "P03", "P05"].includes(p);
    c.owns.add(p);
    orders.push({ id: `ORD-${orderSeq++}`, customer: c.id, product: p, at, channel, warrantyUntil: at + (ext ? 3 * 365 : 365) * DAY, extended: ext });
  }
  // Subscription for filter owners
  if ((c.owns.has("P03") || c.owns.has("P01") || c.owns.has("P02")) && chance(0.35)) {
    const at = Math.max(c.since, START - randint(10, 600) * DAY);
    c.owns.add("P08");
    orders.push({ id: `ORD-${orderSeq++}`, customer: c.id, product: "P08", at, channel: "公式ストア", warrantyUntil: null, extended: false, cycle: pick(["3か月", "6か月", "12か月"]) });
  }
  if (c.owns.has("P01") || c.owns.has("P02") || c.owns.has("P03")) c.owns.add("P07");
}
const owners = (p) => customers.filter((c) => c.owns.has(p));
const OWNERS = Object.fromEntries(PRODUCTS.map(([p]) => [p, owners(p)]));
const pName = (p) => PRODUCTS.find((x) => x[0] === p);

// ---------------------------------------------------------------- text building
const PNAME_CASUAL = {
  P01: ["ロボット掃除機（SRMD-CL7）", "SRMD-CL7", "CL7", "ロボット掃除機", "お掃除ロボ"],
  P02: ["ロボット掃除機（SRMD-CL5）", "SRMD-CL5", "CL5", "ロボット掃除機"],
  P03: ["空気清浄機（SRMD-AP3）", "SRMD-AP3", "空気清浄機", "AP3"],
  P04: ["電気圧力鍋（SRMD-PC4）", "SRMD-PC4", "電気圧力鍋", "圧力鍋"],
  P05: ["衣類乾燥機（SRMD-CD6）", "SRMD-CD6", "衣類乾燥機", "乾燥機"],
  P06: ["電気ケトル（SRMD-KT1）", "SRMD-KT1", "電気ケトル", "ケトル"],
  P07: ["そらまどアプリ", "アプリ", "スマホのアプリ"],
  P08: ["フィルターの定期便", "定期便", "交換フィルターの定期便"],
};
const OPEN = {
  polite: ["お世話になっております。", "いつもお世話になっております。", "はじめてお問い合わせします。", "お忙しいところ失礼します。", "こんにちは。", ""],
  casual: ["すみません、", "こんにちは。", "質問です。", "", ""],
  angry: ["至急対応をお願いします。", "何度も困っています。", "正直かなり困っています。", "どうなっているのでしょうか。"],
};
const CLOSE = {
  polite: ["よろしくお願いいたします。", "お手数ですが、ご確認をお願いいたします。", "ご回答をお待ちしております。", "よろしくお願いします。"],
  casual: ["よろしくです。", "お願いします。", "教えてください。", "よろしくお願いします！"],
  angry: ["早急に回答してください。", "きちんと対応してください。", "今日中に連絡をください。", "返事をお待ちしています。"],
};
const OWN_CONTEXT = ["先月購入しました。", "半年ほど前に買いました。", "去年の冬から使っています。", "2年くらい使っています。", "公式ストアで買いました。", "家電量販店で購入したものです。", "引っ越しを機に買いました。", "", "", ""];
const TYPOS = [["ください", "くださぃ"], ["ありがとうございます", "ありがとうござます"], ["できません", "できまぜん"], ["のですが", "のでずが"], ["。", "、"], ["お願いします", "おねがいします"], ["確認", "確任"], ["してから", "しってから"]];

function typo(s) {
  if (!chance(0.16)) return s;
  const [a, b] = pick(TYPOS);
  const i = s.indexOf(a);
  return i < 0 ? s : s.slice(0, i) + b + s.slice(i + a.length);
}

// Topics. core: list of sentence-variant lists (one variant from each, some optional with "?" weight).
// answer: what an agent replies (KB-based). cat is the hidden ground truth (not loaded).
const TOPICS = {
  h_schedule: { cat: "使い方", products: ["P01", "P02"], subj: ["スケジュール清掃の設定方法", "決まった時間に掃除させたい", "スケジュールが動かない"], core: [["毎朝出かけたあとに自動で掃除してほしいのですが、", "平日の昼だけ動かしたいのですが、", "スケジュール清掃を使いたいのですが、"], ["どこから設定すればいいのかわかりません。", "設定のしかたがよくわかりません。", "アプリで設定したのに時間どおりに動きません。"]], answer: "アプリの機器の画面から「スケジュール」→「追加」で、開始時刻と曜日を選んで保存してください。時刻がずれる場合は「本体の時刻を合わせる」を押してください（KB-004）。" },
  h_map: { cat: "使い方", products: ["P01"], subj: ["進入禁止エリアの設定", "マップの作り直し", "ペットのトイレに入らないようにしたい"], core: [["猫のトイレの周りに入ってしまうので、", "子ども部屋のおもちゃを巻き込むので、", "模様替えをしたら掃除の順番がおかしくなり、"], ["入らないようにする方法はありますか。", "マップを作り直したほうがいいのでしょうか。", "設定の方法を教えてください。"]], answer: "アプリのマップで「進入禁止エリア」を選び、入ってほしくない場所を四角で囲んでください。模様替えのあとは「マップ作成」をやり直すと清掃のむらが減ります（KB-005）。" },
  h_cl_mop: { cat: "使い方", products: ["P02"], subj: ["モップの使い方", "水拭き機能について"], core: [["水拭きを使ってみたいのですが、", "モップユニットを付けたのですが、"], ["タンクに洗剤を入れてもいいですか。", "カーペットの部屋はどうすればいいですか。", "水が少ししか出ていない気がします。"]], answer: "水タンクには水道水だけを入れてください（洗剤・温水は不可）。カーペットの部屋は、モップユニットを外すか進入禁止エリアにしてください。水量はアプリで少・中・多を選べます（KB-016）。" },
  h_filter_reset: { cat: "使い方", products: ["P03"], subj: ["フィルター交換ランプが消えない", "交換サインのリセット方法"], core: [["フィルターを新しくしたのに、", "定期便で届いたフィルターに替えたのですが、", "交換したばかりなのに"], ["オレンジのランプが消えません。", "交換サインがついたままです。", "ランプがずっと点灯しています。"]], answer: "電源を入れた状態で「フィルター」ボタンを 5 秒押し続けると、交換サインがリセットされます。アプリの「フィルター」→「交換した」でもリセットできます（KB-017）。" },
  h_pc_basic: { cat: "使い方", products: ["P04"], subj: ["圧力鍋の減圧について", "ふたが開かない", "使い方の確認"], core: [["加圧が終わったのにふたが開きません。", "急いでいるときに早く減圧する方法はありますか。", "ピンが下がるまで何分くらい待てばいいですか。"], ["初めての圧力鍋なので不安です。", "", "説明書を読んでもよくわかりませんでした。"]], answer: "加圧が終わると自然に減圧します。圧力表示ピンが下がるまでふたを開けないでください。急ぐときは、ふきんをかぶせてから圧力切替弁を「排気」にしてください（KB-025）。" },
  h_pc_recipe: { cat: "使い方", products: ["P04"], subj: ["無水調理について", "レシピについて"], core: [["無水カレーを作ってみたいのですが、", "付属のレシピ以外にも", "子どもの離乳食に使いたいのですが、"], ["水を入れなくて本当に大丈夫ですか。", "レシピを見られる場所はありますか。", "おすすめの使い方があれば知りたいです。"]], answer: "無水調理は、玉ねぎやトマトなど水分の多い野菜を下に敷いて「無水」メニューで調理します。季節のレシピは公式サイトとアプリの「レシピ」で公開しています（KB-031）。" },
  h_cd_course: { cat: "使い方", products: ["P05"], subj: ["コースの選び方", "タオルをふんわりさせたい"], core: [["タオルがごわごわになるのですが、", "化繊のシャツを乾かしたいのですが、", "少しだけ急いで乾かしたいときは"], ["どのコースがいいですか。", "おすすめの設定を教えてください。", "どうすればいいでしょうか。"]], answer: "タオルは「ふんわり」、熱に弱い化繊は「低温」、少量を急ぐときは「お急ぎ」（2kg まで 40 分）がおすすめです（KB-034）。" },
  h_kt_temp: { cat: "使い方", products: ["P06"], subj: ["温度設定と保温", "保温の時間"], core: [["緑茶をいれるのに", "赤ちゃんのミルク用に", "コーヒー用に"], ["何度に設定するのがいいですか。", "保温はどれくらい続きますか。", "70℃ で保温しておくことはできますか。"]], answer: "温度は 60℃〜沸騰の 5 段階です。設定温度になったあと「保温」を押すと 60 分保温します。緑茶は 70〜80℃ がおすすめです（KB-041）。" },
  h_app_share: { cat: "使い方", products: ["P07"], subj: ["家族と共有したい", "アプリの共有設定"], core: [["妻のスマホからも操作したいのですが、", "家族みんなで使いたいのですが、", "夫のアプリにも掃除機を出したいのですが、"], ["どうすればいいですか。", "共有の方法がわかりません。", "同じアカウントでログインしないといけませんか。"]], answer: "持ち主のアプリで機器の画面 →「共有」→「メンバーを招待」から家族のメールアドレスに招待を送り、家族のアプリで承認してください。5 人まで共有できます（KB-047）。" },
  h_app_login: { cat: "使い方", products: ["P07"], subj: ["ログインできない", "パスワードを忘れました"], core: [["機種変更をしたらアプリにログインできなくなりました。", "パスワードを忘れてしまいました。", "ログインしようとするとエラーになります。"], ["", "登録したメールアドレスもうろ覚えです。", "再設定のメールが届きません。"]], answer: "ログイン画面の「パスワードを忘れた方」から再設定してください。届いたメールのリンクの有効期限は 30 分です。メールが届かない場合は迷惑メールのフォルダもご確認ください（KB-049）。" },

  f_dock: { cat: "不具合・故障", products: ["P01", "P02"], subj: ["充電台に戻らない", "充電されない", "途中で止まってしまう"], core: [["掃除が終わっても充電台に戻らず、", "最近、充電台の手前でうろうろして", "朝見たら部屋の真ん中で止まっていて、"], ["バッテリーが切れてしまいます。", "そのまま止まっています。", "毎回手で戻しています。"]], answer: "充電台の左右 50cm・前方 1.5m に物を置かないようにし、本体と充電台の端子を乾いた布で拭いてください。それでも戻らない場合は、アプリの「本体情報」のエラー番号をお知らせください（KB-002）。" },
  f_e12: { cat: "不具合・故障", products: ["P01", "P02"], subj: ["E-12 が出る", "エラー E-12", "ブラシが回らない"], core: [["E-12 というエラーが出て止まります。", "ブラシのところでエラーが出て動かなくなりました。", "E-12 が何回も表示されます。"], ["髪の毛は取ったつもりです。", "", "掃除しても直りません。"]], answer: "E-12 はメインブラシの絡まりです。ブラシカバーを外し、ブラシと両端の軸受けの毛を取り除いてください。それでも消えない場合はモーターの点検が必要です（KB-003、KB-060）。" },
  f_battery: { cat: "不具合・故障", products: ["P01"], subj: ["バッテリーの持ちが悪い", "すぐに電池が切れる"], core: [["買ったころは家じゅう掃除できたのに、", "最近、30分くらいで"], ["途中でバッテリーが切れます。", "充電台に戻ってしまいます。"], ["交換が必要でしょうか。", "保証で直りますか。", ""]], answer: "アプリの「本体情報」でバッテリーの状態をご確認ください。「交換推奨」の場合は交換用バッテリーをご検討ください。保証期間内に 30 分以下しか動かない場合は点検いたします（KB-006）。" },
  f_suction: { cat: "不具合・故障", products: ["P01", "P02"], subj: ["吸引力が弱い", "ゴミが残る"], core: [["前よりゴミが残るようになりました。", "吸い込みが弱くなった気がします。", "髪の毛が取り切れていません。"], ["フィルターは掃除しています。", "", "まだ買って半年です。"]], answer: "ダストボックスとフィルターの目詰まり、ブラシの絡まりをご確認ください。フィルターは月 1 回の水洗い（24 時間乾燥）と、6 か月での交換をおすすめします（KB-007）。" },
  f_ap_noise: { cat: "不具合・故障", products: ["P03"], subj: ["異音がする", "運転音が大きい"], core: [["夜になるとブーンという音が気になります。", "カラカラと音がするようになりました。", "急に音が大きくなりました。"], ["寝室で使っているので困っています。", "", "故障でしょうか。"]], answer: "自動運転では汚れを感知すると風量が上がります。本体の傾き、背面と壁の距離（10cm 以上）、吸い込み口の異物、フィルターの取り付けをご確認ください（KB-019）。" },
  f_ap_smell: { cat: "不具合・故障", products: ["P03"], subj: ["においが取れない", "本体からにおいがする"], core: [["空気清浄機をつけても部屋のにおいが取れません。", "本体から生乾きのようなにおいがします。", "加湿をつけると変なにおいがします。"], ["フィルターは1年くらい替えていません。", "", "加湿トレーは時々洗っています。"]], answer: "脱臭フィルターの交換時期（1 年）と、加湿トレー・加湿フィルターのお手入れをご確認ください。焦げたようなにおいの場合はすぐに使用をやめてください（KB-018、KB-020）。" },
  f_cd_dry: { cat: "不具合・故障", products: ["P05"], subj: ["乾かない", "生乾きになる", "乾燥時間が長い"], core: [["3時間かけても生乾きのままです。", "前より乾くのに時間がかかります。", "タオルが湿ったまま終わってしまいます。"], ["フィルターは毎回掃除しています。", "量は多くないと思います。", ""]], answer: "糸くずフィルターの目詰まり、衣類の量（ドラムの 7 割まで）、排気口の周りをご確認ください。温風が出ない場合はヒーターの点検が必要です（KB-035）。" },
  f_kt_noswitch: { cat: "不具合・故障", products: ["P06"], subj: ["電源が切れない", "沸騰しても止まらない"], core: [["沸騰してもなかなかスイッチが切れません。", "お湯が沸いてもしばらくグツグツしています。"], ["ふたは閉めています。", "", "水垢がたまっているかもしれません。"]], answer: "ふたがしっかり閉まっているか、「保温」が選ばれていないか、底に水垢がないかをご確認ください。水垢はクエン酸で落とせます（KB-042、KB-043）。" },
  f_app_notify: { cat: "不具合・故障", products: ["P07"], subj: ["通知が来ない", "掃除終了の通知が届かない"], core: [["掃除が終わった通知が来なくなりました。", "エラーの通知が届きません。"], ["スマホの通知はオンにしています。", "", "機種変更してからです。"]], answer: "スマートフォンの通知の許可、アプリの「設定」→「通知」、省電力モードの設定をご確認ください。機器が「オフライン」の場合は Wi-Fi の接続をご確認ください（KB-048）。" },
  f_wifi_setup: { cat: "不具合・故障", products: ["P01", "P02"], subj: ["Wi-Fi につながらない", "初期設定ができない", "アプリに登録できない"], core: [["初期設定で Wi-Fi に接続できません。", "ルーターを買い替えたらつながらなくなりました。", "何度やっても「接続に失敗しました」と出ます。"], ["5GHz と 2.4GHz の違いがよくわかりません。", "", "パスワードは合っているはずです。"]], answer: "ルーターの 2.4GHz 帯の SSID に接続してください（5GHz 帯は使えません）。本体とルーターを 5m 以内に近づけてやり直してください（KB-001、KB-011）。" },

  r_warranty: { cat: "修理・保証", products: ["P01", "P02", "P03", "P04", "P05", "P06"], subj: ["保証期間について", "保証で直せますか", "レシートをなくしました"], core: [["購入から1年たっていないのですが、", "延長保証に入っていたと思うのですが、", "レシートをなくしてしまったのですが、"], ["保証で修理してもらえますか。", "保証期間を確認したいです。", "保証は受けられますか。"]], answer: "お買い上げから 1 年間（延長保証は 3 年間）は無償で修理します。製品登録がお済みであれば、レシートがなくても保証を受けられます（KB-059、KB-068）。" },
  r_repair: { cat: "修理・保証", products: ["P01", "P02", "P03", "P04", "P05"], subj: ["修理の依頼", "修理に出したい", "修理期間について"], core: [["動かなくなったので修理をお願いしたいです。", "修理に出したいのですが、", "修理の申し込みをしたいです。"], ["どのくらいの期間がかかりますか。", "引き取りに来てもらえますか。", "代わりの機械は借りられますか。"]], answer: "公式サイトの「修理のお申し込み」フォームか、このお問い合わせで承ります。宅配業者が引き取りに伺い、期間の目安は 7〜10 日です（KB-060）。" },
  r_cost: { cat: "修理・保証", products: ["P01", "P02", "P03", "P04", "P05"], subj: ["修理料金について", "保証期間外の修理代"], core: [["保証が切れてしまったのですが、", "2年前に買ったものですが、"], ["修理代はいくらくらいかかりますか。", "買い替えたほうが安いでしょうか。"]], answer: "保証期間外の修理料金の目安は KB-061 のとおりです（例：ロボット掃除機のバッテリー交換 9,900 円）。点検のみの場合は 3,300 円がかかります。" },
  d_delay: { cat: "配送・返品", products: ["P01", "P02", "P03", "P04", "P05", "P06"], subj: ["商品が届かない", "配送の状況を知りたい", "発送はいつですか"], core: [["注文してから1週間たちますが、まだ届きません。", "発送のメールが来ていません。", "到着予定日を過ぎています。"], ["プレゼント用なので急いでいます。", "", "追跡番号を見ても動いていません。"]], answer: "ご注文は 1〜3 日で発送し、発送のメールで追跡番号をお知らせしています。5 日以上メールが届かない場合は、注文番号をお知らせください。こちらで状況を確認します（KB-065）。" },
  d_damage: { cat: "配送・返品", products: ["P01", "P02", "P03", "P04", "P05", "P06"], subj: ["箱が破損していた", "付属品が足りない", "傷がありました"], core: [["届いた箱がつぶれていて、", "開けてみたら", "設置しようとしたら"], ["本体に傷がありました。", "付属のブラシが入っていませんでした。", "部品が一つ足りません。"]], answer: "お届けから 14 日以内であれば、交換品や不足の部品をお送りします。箱と製品の写真を添えてお知らせください（KB-066）。" },
  d_return: { cat: "配送・返品", products: ["P01", "P02", "P03", "P04", "P05", "P06"], subj: ["返品したい", "交換してほしい", "初期不良かもしれません"], core: [["届いたばかりですが、", "使い始めてすぐに"], ["思っていたより大きかったので返品できますか。", "動かなくなりました。交換をお願いできますか。", "電源が入りません。初期不良ではないでしょうか。"]], answer: "お届けから 14 日以内の初期不良は新しい製品と交換します。お客様のご都合による返品は、公式ストアでのお買い上げ・8 日以内・未開封に限り承ります（KB-063、KB-064）。" },

  s_cycle: { cat: "定期便・契約", products: ["P08"], subj: ["お届け周期の変更", "次回をスキップしたい"], core: [["フィルターがまだ余っているので、", "しばらく家を空けるので、"], ["次回のお届けを飛ばしたいです。", "周期を6か月に変えたいです。"]], answer: "マイページの「定期便の管理」から、「周期を変更」または「次回をスキップ」を選んでください。次回のお届け予定日の 7 日前まで受け付けます（KB-054）。" },
  s_payment: { cat: "定期便・契約", products: ["P08"], subj: ["支払い方法の変更", "カードを変えたい"], core: [["クレジットカードを新しくしたので、", "カードの有効期限が切れたので、"], ["支払い方法を変えたいです。", "登録をし直したいです。"]], answer: "マイページの「登録情報」→「お支払い方法」で変更できます。次回のお届け予定日の 7 日前までに変更してください（KB-055）。" },
  s_cancel: { cat: "定期便・契約", products: ["P08"], subj: ["定期便の解約方法", "解約できない", "解約の場所がわからない"], core: [["定期便を解約したいのですが、", "フィルターの定期便をやめたいのですが、", "空気清浄機を手放したので定期便を止めたいのですが、"], ["マイページに「契約内容」というメニューが見当たりません。", "ホームページが新しくなってから、解約の場所がわかりません。", "ヘルプの記事どおりに探しても、解約のボタンがありません。", "「定期便の管理」を開いても解約が出てきません。"]], answer: "現在の公式サイトでは、マイページの「定期便の管理」で契約を選び、画面下の「その他の手続き」→「解約する」から手続きできます。次回のお届けの 7 日前までの手続きで、次回から止まります。" },
  s_wrong: { cat: "定期便・契約", products: ["P08"], subj: ["届いたフィルターが合わない", "型番が違うフィルターが届いた"], core: [["定期便で届いたフィルターが", "今回のお届け分が"], ["うちの空気清浄機に合いません。", "サイズが違うようです。"]], answer: "未開封のまま 14 日以内にご連絡いただければ、正しいフィルターと無償で交換します。マイページの「定期便の管理」で登録の型番もご確認ください（KB-058）。" },

  v_request: { cat: "ご意見・ご要望", products: ["P01", "P02", "P03", "P04", "P06", "P07"], subj: ["ご要望", "機能の要望", "改善のお願い"], core: [["使っていて思ったのですが、", "とても便利に使っていますが、", "一つ要望があります。"], ["アプリにダークモードがあるとうれしいです。", "夜間はもっと静かに動くモードがほしいです。", "レシピをもっと増やしてほしいです。", "交換部品をアプリから注文できるようにしてほしいです。", "清掃の履歴を月ごとに見られるとうれしいです。"]], answer: "貴重なご意見をありがとうございます。担当の部署に伝え、今後の改善の参考にいたします。" },
  t_thanks: { cat: "お礼", products: ["P01", "P02", "P03", "P04", "P05", "P06"], subj: ["お礼", "ありがとうございました", "解決しました"], core: [["先日は丁寧に教えていただきありがとうございました。", "修理から戻ってきて、元どおり動いています。", "教えてもらった方法で直りました。", "交換品が届きました。対応が早くて助かりました。"], ["これからも使い続けます。", "", "家族も喜んでいます。"]], answer: "ご丁寧にありがとうございます。また何かございましたら、お気軽にお問い合わせください。" },

  // Story topics (injected, not in the base mix)
  x_fw32: { cat: "不具合・故障", products: ["P01"], subj: ["Wi-Fi が切れる", "アプリでオフラインになる", "アップデート後に接続が切れる", "アプリに表示されない", "スケジュール清掃が動かない"], core: [["11月の終わりごろから、", "ファームウェアが 3.2 になってから、", "夜中に自動でアップデートされたようで、その翌日から", "数日前から", "アップデートのお知らせが来たあとから"], ["アプリで掃除機が「オフライン」になります。", "Wi-Fi が数時間で切れてしまいます。", "アプリに掃除機が表示されなくなりました。", "スケジュール清掃が動かなくなりました。", "外出先から操作できなくなりました。"], ["ルーターを再起動すると一時的につながりますが、また切れます。", "初期設定からやり直しても同じです。", "ヘルプの Wi-Fi の記事は試しましたが、初期設定の内容でした。", "同じルーターにつないでいる空気清浄機は問題ありません。", "", ""]], answer: "ご不便をおかけしております。ファームウェア 3.2 の適用後に Wi-Fi の接続が切れるというお問い合わせを、ほかのお客様からもいただいており、製品担当で確認しています。原因がわかりしだいお知らせします。" },
  x_safety_pc: { cat: "安全", products: ["P04"], subj: ["【安全】ふたから蒸気が漏れる", "蒸気が漏れて怖い", "パッキンが焦げたにおい", "圧力鍋から蒸気が噴き出した"], core: [["調理中に、ふたのすき間から蒸気がシューっと漏れてきました。", "加圧中にふたのふちから蒸気が横に噴き出して、びっくりしました。", "最近、パッキンのあたりから焦げたようなにおいがします。", "ふたのすき間から蒸気が漏れて、手に少しかかってしまいました。"], ["パッキンは付け直してみました。", "小さな子どもがいるので心配です。", "怖くて今は使っていません。", "やけどはしていませんが、ヒヤッとしました。"]], answer: "ご連絡ありがとうございます。安全のため、すぐに使用をやめて電源プラグを抜いてください。製品担当が点検の手配をいたします。製品は捨てずに保管してください（KB-027、KB-070）。" },
  x_safety_cd: { cat: "安全", products: ["P05"], subj: ["コンセントが熱い", "【安全】プラグが熱くなる"], core: [["乾燥機を使っていると、電源プラグが触れないくらい熱くなります。", "コンセントのところが少し変色していて、焦げたにおいもします。"], ["延長コードは使っていません。", "火事にならないか心配です。"]], answer: "ご連絡ありがとうございます。安全のため、すぐに使用をやめて電源プラグを抜いてください。点検と交換の手配をいたします（KB-038、KB-070）。" },
  x_billing: { cat: "定期便・契約", products: ["P08"], subj: ["解約したのに請求が来た", "二重に請求されています", "請求を取り消してください"], core: [["先月定期便を解約したはずなのに、今月も請求が来ています。", "解約の手続きをしたのに、またフィルターが届いて請求されました。", "前回問い合わせた件、まだ請求が取り消されていません。"], ["確認のメールは届いていません。", "どうなっているのか説明してください。", "返金してください。"]], answer: "ご迷惑をおかけして申し訳ございません。解約の手続きの記録と請求の状況を確認し、返金の手続きについてご案内します。" },
};

// Base mix (weights per day), subscription cancel handled separately (grows after the October renewal)
const BASE_MIX = [
  ["h_schedule", 5], ["h_map", 3], ["h_cl_mop", 2], ["h_filter_reset", 4], ["h_pc_basic", 4], ["h_pc_recipe", 2], ["h_cd_course", 2], ["h_kt_temp", 2], ["h_app_share", 3], ["h_app_login", 4],
  ["f_dock", 6], ["f_e12", 5], ["f_battery", 3], ["f_suction", 4], ["f_ap_noise", 3], ["f_ap_smell", 3], ["f_cd_dry", 3], ["f_kt_noswitch", 2], ["f_app_notify", 3], ["f_wifi_setup", 4],
  ["r_warranty", 4], ["r_repair", 4], ["r_cost", 2],
  ["d_delay", 5], ["d_damage", 3], ["d_return", 3],
  ["s_cycle", 3], ["s_payment", 2], ["s_wrong", 1],
  ["v_request", 3], ["t_thanks", 4],
];

function customerFor(product) {
  const pool = OWNERS[product];
  return pool.length ? pick(pool) : pick(customers);
}

function buildBody(topic, product, tone, channel, cust) {
  const tp = TOPICS[topic];
  const parts = [];
  const pn = pick(PNAME_CASUAL[product]);
  if (channel === "チャット") {
    // short, casual, one or two lines
    const lines = tp.core.map((alts) => pick(alts)).filter(Boolean);
    let s = `${pn}について。${lines.join("")}`;
    if (tone === "angry") s = pick(OPEN.angry) + s;
    if (chance(0.5)) s += pick(CLOSE[tone === "angry" ? "angry" : "casual"]);
    return typo(s);
  }
  const open = pick(OPEN[tone]);
  if (open) parts.push(open);
  if (chance(0.45)) parts.push(`${cust.name.split(" ")[0]}と申します。`);
  if (!["P07", "P08"].includes(product) && chance(0.6)) parts.push(`${pn}を使っています。${pick(OWN_CONTEXT)}`);
  else if (product === "P08") parts.push(pick(["交換フィルターの定期便を利用しています。", "空気清浄機のフィルターの定期便を契約しています。", ""]));
  else parts.push(pick(["そらまどアプリについての質問です。", "アプリのことで教えてください。", ""]));
  for (const alts of tp.core) parts.push(pick(alts));
  if (tone === "angry") parts.push(pick(["先週も問い合わせましたが、返事がありませんでした。", "毎日使うものなので困ります。", "高いお金を払って買ったのにがっかりです。", "このままでは使えません。"]));
  if (chance(0.15)) parts.push(`返信は ${cust.email} にお願いします。`);
  if (chance(0.1)) parts.push(`注文番号は ${pick(orders.filter((o) => o.customer === cust.id).map((o) => o.id).concat(["わかりません"]))} です。`);
  parts.push(pick(CLOSE[tone]));
  if (chance(0.35)) parts.push(cust.name);
  let text = parts.filter(Boolean).join(chance(0.5) ? "\n" : "");
  return typo(text);
}

function agentReply(topic, agentName, tone) {
  const tp = TOPICS[topic];
  const sur = agentName.split(" ")[0];
  const greet = pick(["お問い合わせいただき、ありがとうございます。", "ご連絡ありがとうございます。", "いつもそらまど家電の製品をご利用いただき、ありがとうございます。"]);
  const apology = tone === "angry" ? pick(["ご不便とご心配をおかけし、申し訳ございません。", "ご迷惑をおかけしており、申し訳ございません。"]) : "";
  const close = pick(["お試しいただいても改善しない場合は、このメールにご返信ください。", "ほかにもご不明な点があれば、お気軽にお知らせください。", "お手数ですが、結果をお知らせいただけますと幸いです。"]);
  return [greet, apology, tp.answer, close, `そらまど家電 お客様相談室 ${sur}`].filter(Boolean).join("\n");
}
const FOLLOW_OK = ["教えていただいた方法で直りました。ありがとうございました。", "解決しました。助かりました。", "試してみたら大丈夫でした。ありがとうございます。"];
const FOLLOW_NG = ["試してみましたが、まだ直りません。", "言われたとおりにしましたが、同じ状態です。", "一度は直ったのですが、また同じことが起きました。", "記事も読みましたが、解決しませんでした。"];
const AGENT_NEXT = ["ご確認いただき、ありがとうございます。点検のため、製品をお預かりしたく存じます。引き取りの日程をご案内します。", "ご不便をおかけしております。製品担当に確認し、あらためてご連絡いたします。", "承知いたしました。交換の手配をいたします。発送しましたら、あらためてご連絡します。"];

// ---------------------------------------------------------------- ticket generation
const tickets = [];
const messages = [];
const CH_W = [["メール", 45], ["Webフォーム", 30], ["チャット", 25]];

function addTicket({ topic, product, at, cust, tone, channel, forceOpen, story, status: forcedStatus }) {
  tickets.push({ topic, product, at, cust, tone, channel, forceOpen, story, forcedStatus });
}

// base days
for (let d = START; d < AS_OF; d += DAY) {
  const wd = dow(d);
  const lam = wd === 0 || wd === 6 ? 9 : 12;
  const n = poisson(lam);
  for (let i = 0; i < n; i++) {
    const hourW = [[8, 3], [9, 8], [10, 10], [11, 9], [12, 6], [13, 8], [14, 8], [15, 8], [16, 7], [17, 6], [18, 5], [19, 5], [20, 5], [21, 4], [22, 3], [23, 2], [0, 1], [6, 1], [7, 2]];
    const at = d + weighted(hourW) * HOUR + randint(0, 59) * 60_000 + randint(0, 59) * 1000;
    if (at >= AS_OF) continue;
    const topic = weighted(BASE_MIX);
    const product = pick(TOPICS[topic].products);
    const tone = weighted([["polite", 62], ["casual", 26], ["angry", 12]]);
    addTicket({ topic, product, at, cust: customerFor(product), tone, channel: weighted(CH_W) });
  }
  // subscription cancellation: ~1.5/week before the website renewal (2026-10-01), ~10/week after
  const rate = d < T("2026-10-01T00:00:00") ? 1.5 / 7 : (d < T("2026-10-15T00:00:00") ? 6 / 7 : 10 / 7);
  for (let i = 0, n = poisson(rate); i < n; i++) {
    const at = d + randint(8, 22) * HOUR + randint(0, 3599) * 1000;
    if (at >= AS_OF) continue;
    addTicket({ topic: "s_cancel", product: "P08", at, cust: customerFor("P08"), tone: weighted([["polite", 50], ["casual", 25], ["angry", 25]]), channel: weighted(CH_W), story: "subscription" });
  }
  // firmware 3.2 (released 2026-11-25): Wi-Fi drop inquiries on SRMD-CL7, ~40/week
  if (d >= T("2026-11-25T00:00:00")) {
    const days = (d - T("2026-11-25T00:00:00")) / DAY;
    const lamW = days < 2 ? 3.5 : 5.8;
    for (let i = 0, n = poisson(lamW); i < n; i++) {
      const at = d + randint(7, 23) * HOUR + randint(0, 3599) * 1000;
      if (at >= AS_OF) continue;
      addTicket({ topic: "x_fw32", product: "P01", at, cust: customerFor("P01"), tone: weighted([["polite", 45], ["casual", 25], ["angry", 30]]), channel: weighted(CH_W), story: "fw32" });
    }
  }
}

// Safety: pressure cooker (7) and dryer plug (2)
const SAFETY_PC = ["2026-11-20T19:12:00", "2026-11-27T18:40:00", "2026-12-02T12:05:00", "2026-12-05T20:31:00", "2026-12-08T19:48:00", "2026-12-09T21:16:00", "2026-12-10T07:32:00"];
SAFETY_PC.forEach((s, i) => addTicket({ topic: "x_safety_pc", product: "P04", at: T(s), cust: customerFor("P04"), tone: i % 3 === 2 ? "angry" : "polite", channel: i % 2 ? "Webフォーム" : "メール", story: "safety", forceOpen: T(s) > T("2026-12-04T00:00:00") }));
[["2026-10-14T21:03:00", false], ["2026-12-09T22:40:00", true]].forEach(([s, open]) => addTicket({ topic: "x_safety_cd", product: "P05", at: T(s), cust: customerFor("P05"), tone: "polite", channel: "メール", story: "safety", forceOpen: open }));

// Repeat contacts with negative tone (クレームの芽): 7 customers, 3-4 tickets within 7 days
const REPEATS = [
  { topic: "x_billing", product: "P08", start: "2026-12-03T10:20:00", gaps: [0, 1.9, 4.1], ch: ["メール", "Webフォーム", "チャット"] },
  { topic: "x_fw32", product: "P01", start: "2026-12-03T08:10:00", gaps: [0, 1.2, 3.5, 5.9], ch: ["チャット", "メール", "チャット", "メール"] },
  { topic: "d_delay", product: "P03", start: "2026-11-28T09:00:00", gaps: [0, 2.0, 4.6], ch: ["Webフォーム", "メール", "メール"] },
  { topic: "f_e12", product: "P01", start: "2026-11-30T20:15:00", gaps: [0, 2.8, 6.1], ch: ["メール", "メール", "Webフォーム"] },
  { topic: "f_cd_dry", product: "P05", start: "2026-11-18T19:30:00", gaps: [0, 3.1, 5.5], ch: ["Webフォーム", "メール", "メール"] },
  { topic: "h_app_login", product: "P07", start: "2026-12-06T21:05:00", gaps: [0, 0.4, 1.6], ch: ["チャット", "チャット", "チャット"] },
  { topic: "f_ap_noise", product: "P03", start: "2026-11-12T22:00:00", gaps: [0, 2.3, 4.9], ch: ["メール", "メール", "Webフォーム"] },
];
const repeatCustomers = [];
REPEATS.forEach((r, i) => {
  const cust = customerFor(r.product);
  repeatCustomers.push(cust.id);
  r.gaps.forEach((g, k) => {
    const at = T(r.start) + g * DAY;
    if (at >= AS_OF) return;
    addTicket({ topic: r.topic, product: r.product, at, cust, tone: k === 0 ? "polite" : "angry", channel: r.ch[k], story: `repeat-${i + 1}`, forceOpen: k === r.gaps.length - 1 && at > AS_OF - 8 * DAY });
  });
});

tickets.sort((a, b) => a.at - b.at);

// ---------------------------------------------------------------- statuses, responses, messages
const TICKET_ROWS = [];
let msgSeq = 1;
const agentFor = () => weighted([["A01", 14], ["A02", 14], ["A03", 14], ["A04", 13], ["A05", 13], ["A06", 13], ["A07", 6], ["A08", 3]]);
const CSAT_MEAN = { 使い方: 4.4, "不具合・故障": 3.6, "修理・保証": 3.8, "配送・返品": 3.4, "定期便・契約": 3.2, "ご意見・ご要望": 4.0, お礼: 4.8, 安全: 3.3 };

tickets.forEach((t, idx) => {
  const id = `SD-${10001 + idx}`;
  const tp = TOPICS[t.topic];
  const ageD = (AS_OF - t.at) / DAY;
  let status;
  if (t.forceOpen) status = ageD < 0.6 ? "新規" : "対応中";
  else if (ageD < 1) status = weighted([["新規", 50], ["対応中", 22], ["解決", 28]]);
  else if (ageD < 3) status = weighted([["新規", 4], ["対応中", 16], ["保留", 4], ["解決", 76]]);
  else if (ageD < 7) status = weighted([["対応中", 5], ["保留", 3], ["解決", 92]]);
  else if (ageD < 14) status = weighted([["対応中", 1], ["保留", 1.5], ["解決", 97.5]]);
  else status = weighted([["対応中", 0.05], ["保留", 0.25], ["解決", 99.7]]);
  // the firmware story is still being investigated: keep more of the recent ones open
  if (t.story === "fw32" && status === "解決" && ageD < 6 && chance(0.15)) status = ageD < 1 ? "新規" : "対応中";
  if (t.story === "fw32" && status === "解決" && ageD < 12 && chance(0.2)) status = "保留";
  if (t.topic === "t_thanks" || t.topic === "v_request") status = ageD < 1 ? weighted([["新規", 50], ["解決", 50]]) : "解決";

  const safety = tp.cat === "安全";
  let assignee = status === "新規" ? null : agentFor();
  if (safety && status !== "新規") assignee = "A07";
  const chat = t.channel === "チャット";
  let firstResp = null;
  if (status !== "新規") {
    let h = chat ? lognormal(0.25, 0.8) : lognormal(safety ? 1.2 : 4.5, 0.9);
    // the December spike stretched first-response times
    if (t.at > T("2026-11-26T00:00:00") && !chat) h *= 1.9;
    if (!chat && chance(0.05)) h = 24 + rnd() * 30;
    firstResp = Math.min(t.at + h * HOUR, AS_OF - 5 * 60_000);
    if (firstResp < t.at) firstResp = t.at + 10 * 60_000;
  }
  let resolved = null;
  if (status === "解決") {
    resolved = Math.min(firstResp + lognormal(1.3, 0.8) * DAY, AS_OF - 30 * 60_000);
    if (resolved <= firstResp) resolved = firstResp + HOUR;
  }
  let csat = null;
  if (status === "解決" && chance(0.62)) {
    let m = CSAT_MEAN[tp.cat] ?? 3.8;
    if (t.story === "fw32") m = 2.4;
    if (t.topic === "s_cancel") m = 2.7;
    if (t.tone === "angry") m -= 0.6;
    csat = Math.max(1, Math.min(5, Math.round(m + (rnd() - 0.5) * 2.2)));
  }
  const subject = pick(tp.subj);
  const body = buildBody(t.topic, t.product, t.tone, t.channel, t.cust);
  const ord = orders.filter((o) => o.customer === t.cust.id && o.product === t.product)[0];
  TICKET_ROWS.push({ id, customer: t.cust.id, product: t.product, channel: t.channel, subject, created: t.at, status, assignee, firstResp, resolved, csat, order: ord ? ord.id : "" });

  // messages
  const agentName = assignee ? AGENTS.find((a) => a[0] === assignee)[1] : null;
  let seq = 0;
  const push = (sender, at, text) => messages.push({ id: `M${String(msgSeq++).padStart(6, "0")}`, ticket: id, seq: ++seq, sender, at, body: text });
  push("customer", t.at, body);
  if (status === "新規") {
    if (t.tone === "angry" && chance(0.3)) push("customer", Math.min(t.at + randint(1, 6) * HOUR, AS_OF - 60_000), pick(["まだですか。早く返事をください。", "追記です。今日も同じ状態でした。"]));
    return;
  }
  push("agent", firstResp, agentReply(t.topic, agentName, t.tone));
  const n = weighted([[2, 35], [3, 30], [4, 22], [5, 8], [6, 5]]);
  let at = firstResp;
  const step = () => (at = Math.min(at + lognormal(8, 0.9) * HOUR, AS_OF - 20 * 60_000));
  if (n >= 3) {
    const ok = status === "解決" && t.story !== "fw32" && chance(0.6);
    push("customer", step(), typo(ok ? pick(FOLLOW_OK) : pick(FOLLOW_NG)));
    if (ok) return;
  }
  if (n >= 4) push("agent", step(), `${pick(AGENT_NEXT)}\nそらまど家電 お客様相談室 ${agentName.split(" ")[0]}`);
  if (n >= 5) push("customer", step(), typo(pick(["わかりました。よろしくお願いします。", "いつごろになりますか。", "早めにお願いします。"])));
  if (n >= 6) push("agent", step(), `承知いたしました。進み具合は、あらためてご連絡いたします。\nそらまど家電 お客様相談室 ${agentName.split(" ")[0]}`);
});

// keep each ticket's timestamps consistent with its messages
const lastMsg = {};
for (const m of messages) lastMsg[m.ticket] = Math.max(lastMsg[m.ticket] ?? 0, m.at);
for (const r of TICKET_ROWS) if (r.resolved && r.resolved < lastMsg[r.id]) r.resolved = Math.min(lastMsg[r.id] + HOUR, AS_OF - 60_000);

// ---------------------------------------------------------------- CSV
const q = (v) => {
  if (v === null || v === undefined || v === "") return "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (file, header, rows) => {
  writeFileSync(join(OUT, file), [header.join(","), ...rows.map((r) => r.map(q).join(","))].join("\n") + "\n");
  return rows.length;
};
const counts = {};
counts.products = csv("products.csv", ["PRODUCT_ID", "CATEGORY", "MODEL", "PRODUCT_NAME", "LAUNCHED_ON"], PRODUCTS);
counts.agents = csv("agents.csv", ["AGENT_ID", "AGENT_NAME", "TEAM"], AGENTS);
counts.customers = csv("customers.csv", ["CUSTOMER_ID", "CUSTOMER_NAME", "EMAIL", "CUSTOMER_SINCE"], customers.map((c) => [c.id, c.name, c.email, dateOnly(c.since)]));
counts.orders = csv("orders.csv", ["ORDER_ID", "CUSTOMER_ID", "PRODUCT_ID", "PURCHASED_AT", "SALES_CHANNEL", "WARRANTY_UNTIL", "EXTENDED_WARRANTY", "SUBSCRIPTION_CYCLE"], orders.map((o) => [o.id, o.customer, o.product, fmt(o.at), o.channel, o.warrantyUntil ? dateOnly(o.warrantyUntil) : "", o.extended ? "TRUE" : "FALSE", o.cycle ?? ""]));
counts.tickets = csv("tickets.csv", ["TICKET_ID", "CUSTOMER_ID", "PRODUCT_ID", "CHANNEL", "SUBJECT", "CREATED_AT", "STATUS", "ASSIGNEE_ID", "FIRST_RESPONSE_AT", "RESOLVED_AT", "CSAT", "ORDER_ID"], TICKET_ROWS.map((r) => [r.id, r.customer, r.product, r.channel, r.subject, fmt(r.created), r.status, r.assignee ?? "", r.firstResp ? fmt(r.firstResp) : "", r.resolved ? fmt(r.resolved) : "", r.csat ?? "", r.order]));
counts.messages = csv("messages.csv", ["MESSAGE_ID", "TICKET_ID", "SEQ", "SENDER", "SENT_AT", "BODY"], messages.map((m) => [m.id, m.ticket, m.seq, m.sender, fmt(m.at), m.body]));
counts.articles = csv("articles.csv", ["ARTICLE_ID", "PRODUCT_ID", "ARTICLE_TYPE", "TITLE", "BODY", "UPDATED_ON"], ARTICLES.map((a) => [a.id, a.product, a.category, a.title, a.body, a.updated]));

// summary for data/README.md
const byStatus = {};
for (const r of TICKET_ROWS) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
const story = {};
tickets.forEach((t) => { if (t.story) story[t.story.replace(/-\d+$/, "")] = (story[t.story.replace(/-\d+$/, "")] ?? 0) + 1; });
const lens = ARTICLES.map((a) => a.body.length);
console.log(JSON.stringify({ seed: SEED, asOf: fmt(AS_OF), counts, byStatus, story, repeatCustomers, articleChars: [Math.min(...lens), Math.max(...lens)] }, null, 2));
