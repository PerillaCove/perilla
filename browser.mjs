import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
import { chromium } from "playwright";
import { unzipSync } from "fflate";
import { preview } from "vite";

const browser = await chromium.launch();
const app = await preview({
  preview: { host: "127.0.0.1", port: 0, open: false },
});
const origin = app.resolvedUrls.local[0];
let site;
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 810 },
  });
  const failures = [];
  const allowed = new Set([new URL(origin).origin]);
  async function protect(page) {
    page.setDefaultTimeout(6500);
    page.on("pageerror", (err) => {
      failures.push(err.message);
      console.error(err);
    });
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (allowed.has(url.origin) && !url.pathname.startsWith("/api/"))
        return route.continue();
      failures.push(url.href);
      return route.abort();
    });
  }
  await protect(page);
  async function addCover(color) {
    const data = await page.evaluate((color) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 4;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 4, 4);
      return canvas.toDataURL().split(",")[1];
    }, color);
    const buffer = Buffer.from(data, "base64");
    await page.getByRole("button", { name: "Add media", exact: true }).click();
    await page
      .getByRole("button", { name: /Picture Images and videos/ })
      .click();
    const picker = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: /Cover A lead image/ }).click();
    await (
      await picker
    ).setFiles({ name: "test.png", mimeType: "image/png", buffer });
    await page.locator('img[src^="blob:"]').first().waitFor();
    return buffer;
  }
  await page.goto(origin);
  const title = page.getByLabel("Title", { exact: true });
  await title.waitFor();
  if (process.env.CAPTURE) await page.waitForTimeout(550);
  if (process.env.CAPTURE)
    await page.screenshot({ path: process.env.CAPTURE + "-editor.png" });
  const search = page.getByRole("textbox", { name: "Search", exact: true });
  await search.fill("opposite bank");
  await page.locator("[data-writing-row] mark").first().waitFor();
  await search.press("Enter");
  await page.waitForFunction(
    () =>
      document.querySelector("[data-writing-title]")?.value === "The blue hour",
  );
  await search.press("Escape");
  await page.getByRole("button", { name: /New island/ }).click();
  await page.waitForFunction(
    () => document.querySelector("[data-writing-title]")?.value === "",
  );
  await title.fill("Unpublished text");
  await page.locator("[data-slate-editor]").click();
  await page.keyboard.type("A string that must stay private.");
  await addCover("red");
  async function select(title) {
    await page.locator("[data-writing-row]").filter({ hasText: title }).click();
    await page.waitForFunction(
      (title) =>
        document.querySelector("[data-writing-title]")?.value === title,
      title,
    );
  }
  await select("Notes from the ferry");
  await page.reload();
  await title.waitFor();
  await select("Unpublished text");
  await page
    .locator("[data-slate-editor]")
    .getByText("A string that must stay private.", { exact: true })
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open what's in this world" }).click();
  await page
    .locator("[data-writing-row]:visible")
    .filter({ hasText: "The blue hour" })
    .click();
  await page.waitForFunction(
    () =>
      document.querySelector("[data-writing-title]")?.value === "The blue hour",
  );
  await page.setViewportSize({ width: 1280, height: 810 });
  async function publish() {
    await page.getByRole("button", { name: "Publish island" }).click();
    await page
      .getByLabel("Description", { exact: true })
      .fill("A public description.");
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    const result = unzipSync(await readFile(await (await downloading).path()));
    await page.keyboard.press("Escape");
    return result;
  }
  const first = await publish();
  assert(!first["writing/notes-from-the-ferry/index.html"]);
  await page.reload();
  await title.waitFor();
  await select("The blue hour");
  await title.fill("Unpublished revision");
  await select("Notes from the ferry");
  const cover = await addCover("blue");
  const zip = await publish();
  assert(zip["writing/the-blue-hour/index.html"]);
  assert.match(
    Buffer.from(zip["writing/notes-from-the-ferry/index.html"]).toString(),
    /A public description/,
  );
  const media = Object.keys(zip).filter((name) => name.startsWith("media/"));
  assert.equal(media.length, 1);
  assert.deepEqual(Buffer.from(zip[media[0]]), cover);
  for (const [name, bytes] of Object.entries(zip)) {
    if (/\.(html|css|js)$/.test(name))
      assert.equal(
        /Unpublished revision|Unpublished text|A string that must stay private\./.test(
          Buffer.from(bytes).toString(),
        ),
        false,
        name,
      );
  }
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".woff2": "font/woff2",
    ".png": "image/png",
  };
  site = createServer((req, res) => {
    const path = new URL(req.url, "http://localhost").pathname
      .slice(1)
      .replace(/(\/|^)$/, "$1index.html");
    res.writeHead(zip[path] ? 200 : 404, {
      "Content-Type": types[extname(path)] || "application/octet-stream",
    });
    res.end(zip[path]);
  });
  await new Promise((resolve) => site.listen(0, "127.0.0.1", resolve));
  const host = "http://127.0.0.1:" + site.address().port;
  allowed.clear();
  allowed.add(host);
  const reader = await browser.newPage({
    viewport: { width: 1280, height: 810 },
  });
  await protect(reader);
  await reader.goto(host);
  await reader.getByRole("searchbox").fill("September");
  await reader.getByRole("link", { name: /Notes from the ferry/ }).click();
  await reader.locator("#interactive article").waitFor();
  await reader
    .locator("aside")
    .getByText("An evening crossing", { exact: true })
    .first()
    .waitFor();
  await reader.keyboard.press("Control+f");
  await reader.getByLabel("Find in this island").fill("dock");
  await reader.keyboard.press("Escape");
  if (process.env.CAPTURE) {
    await reader.waitForTimeout(600);
    await reader.screenshot({ path: process.env.CAPTURE + "-reader.png" });
  }
  await reader
    .locator("#interactive article img")
    .first()
    .evaluate((img) => img.decode());
  await reader.locator("#interactive article a[data-cross-reference]").click();
  await reader
    .locator("#interactive h2")
    .filter({ hasText: "On the shore" })
    .waitFor();
  assert.equal(new URL(reader.url()).hash, "#on-the-shore");
  await reader.setViewportSize({ width: 390, height: 844 });
  if (process.env.CAPTURE)
    await reader.screenshot({ path: process.env.CAPTURE + "-small.png" });
  assert(
    await reader.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const staticPage = await browser.newPage({ javaScriptEnabled: false });
  await protect(staticPage);
  await staticPage.goto(host + "/writing/notes-from-the-ferry/");
  await staticPage.locator("#static article a[data-cross-reference]").click();
  await staticPage.getByText("On the shore", { exact: true }).waitFor();
  await reader.goto(host + "/writing/notes-from-the-ferry/#bad%");
  await reader.locator("#interactive article").waitFor();
  assert.deepEqual(failures, []);
  console.log(
    "Autosave, selective media export, static and interactive heading navigation, mobile width and request isolation passed.",
  );
} finally {
  site?.close();
  await browser.close();
  await app.close();
}
