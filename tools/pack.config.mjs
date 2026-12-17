// Settings for the checks and screenshots in this folder (サポートデスク, sfguide-support-desk).
// smoke.mjs, deeplink.mjs and capture-screenshots.mjs only read this file.
export default {
  repo: "sfguide-support-desk",
  port: 4412, // node serve-pages.mjs ../docs sfguide-support-desk 4412

  // Text on screen once the sample has booted (the inbox). No login: the sample opens as the operator.
  ready: "対応待ち（新規・対応中）",

  // Opens a screen the way a person would: by its label in the sidebar. The two detail screens
  // have no sidebar link: they are opened from a list, as a person would.
  async open(page, label) {
    const done = async () => {
      // Wait like a person: until the skeletons and AI "working" notes are gone (Live calls Snowflake).
      await page.waitForTimeout(300);
      await page.waitForFunction(() => !document.querySelector('main [aria-busy="true"]'), null, { timeout: 90000 }).catch(() => {});
      return true;
    };
    const nav = page.locator("aside nav");
    if (label === "問い合わせ") {
      await nav.locator("a", { hasText: "受信箱" }).first().click();
      await done();
      await page.locator('main a[href*="/tickets/"]').first().click();
      await page.getByRole("heading", { name: "やりとり" }).waitFor({ timeout: 60000 });
      return done();
    }
    if (label === "記事") {
      await nav.locator("a", { hasText: "ナレッジ検索" }).first().click();
      await done();
      await page.locator('main a[href*="/knowledge/KB-"]').first().click();
      await page.getByText("最終更新").first().waitFor({ timeout: 60000 });
      return done();
    }
    const link = nav.locator("a", { hasText: label }).first();
    if (!(await link.count())) return false;
    const want = (await link.getAttribute("href")).replace(/\/$/, "");
    await link.click();
    // The dev server may still be compiling the route: wait until the URL is the new screen's.
    await page.waitForURL((u) => u.pathname.replace(/\/$/, "") === want, { timeout: 90000 }).catch(() => {});
    return done();
  },

  // Where a screen's content is: its text is checked for error messages.
  main: "main",
  minChars: 80,
  // 「ログインに失敗しました」 can be what a customer wrote: match the app's own error sentences only.
  errorText: /読み込みに失敗しました|問い合わせに失敗しました|保存に失敗しました|接続できませんでした|権限がありません|サンプル版には、|エラーが発生|Failed to|Internal Server Error|Cannot read|undefined|null|NaN|Invalid Date/,

  // smoke.mjs: every screen (the sample opens without a login, as one operator).
  users: [
    {
      id: "operator",
      screens: ["受信箱", "問い合わせ", "クレームの芽", "ナレッジ検索", "記事", "お客様の声", "ナレッジのすき間", "運用"],
    },
  ],

  // deeplink.mjs: screens opened by URL (relative to try/) and a text each must show.
  deeplinks: [
    ["tickets/SD-12396/", "蒸気が漏れて怖い"],
    ["knowledge/KB-056/", "定期便を解約する"],
    ["voc/", "いま増えている声"],
    ["gaps/", "答えきれない話題"],
    ["watch/", "クレームの芽"],
    ["ops/", "初回応答"],
  ],

  // capture-screenshots.mjs: docs/images/<name>.jpg at 1440x900.
  shots: [
    { name: "inbox" },
    {
      name: "ticket-draft",
      async run(page) {
        await page.goto(new URL("tickets/SD-12396/", page.url()).href);
        await page.getByRole("button", { name: "回答案を作る" }).click();
        await page.getByRole("button", { name: "作り直す" }).waitFor({ timeout: 20000 });
        await page.evaluate(() => window.scrollTo(0, 0));
      },
    },
    {
      name: "knowledge-search",
      open: "ナレッジ検索",
      async run(page) {
        await page.getByRole("button", { name: "定期便を解約したい" }).click();
        await page.getByText("の検索結果").first().waitFor({ timeout: 20000 });
        await page.waitForTimeout(600);
      },
    },
    {
      name: "article",
      async run(page) {
        await page.goto(new URL("knowledge/KB-056/", page.url()).href);
        await page.getByText("最終更新").first().waitFor({ timeout: 20000 });
      },
    },
    { name: "voc", open: "お客様の声" },
    {
      name: "voc-summary",
      open: "お客様の声",
      async run(page) {
        const panel = page.getByRole("region", { name: "製品ごとの声の要約" });
        await panel.getByText("件を要約").waitFor({ timeout: 20000 });
        await panel.scrollIntoViewIfNeeded();
        await page.evaluate(() => window.scrollBy(0, -90));
      },
    },
    {
      name: "gaps-draft",
      open: "ナレッジのすき間",
      async run(page) {
        const card = page.locator("article").first();
        await card.getByRole("button", { name: /FAQ の下書きを作る|改訂案を作る/ }).click();
        await card.getByRole("button", { name: "下書きとして保存" }).waitFor({ timeout: 20000 });
        await page.evaluate(() => window.scrollTo(0, 0));
      },
    },
    { name: "gaps", open: "ナレッジのすき間" },
    { name: "watch", open: "クレームの芽" },
    { name: "ops", open: "運用" },
  ],
};
