import { strict as assert } from "node:assert";
import { chromium } from "playwright";
import { preview } from "vite";

const app = await preview({
  preview: { host: "127.0.0.1", port: 0, open: false },
});
const origin = app.resolvedUrls.local[0];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 810 },
  });
  const failures = [];
  page.setDefaultTimeout(6500);
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("download", (download) =>
    failures.push(download.suggestedFilename()),
  );
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.origin === new URL(origin).origin &&
      !url.pathname.startsWith("/api/") &&
      request.method() === "GET"
    )
      return route.continue();
    failures.push(url.href);
    return route.abort();
  });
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
  const publishing = page.getByRole("button", {
    name: /publish|export site/i,
    includeHidden: true,
  });
  assert.equal(await publishing.count(), 0, "Local drafts cannot be published");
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
  await title.fill("Local draft");
  await page.locator("[data-slate-editor]").click();
  await page.keyboard.type("A string that must stay private.");
  const cover = await addCover("red");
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
  await select("Local draft");
  const editor = page.locator("[data-slate-editor]");
  const prose = editor.getByText("A string that must stay private.", {
    exact: true,
  });
  await prose.waitFor();

  const restored = await page
    .locator('img[src^="blob:"]')
    .first()
    .evaluate(async (image) => {
      await image.decode();
      const response = await fetch(image.src);
      return Array.from(new Uint8Array(await response.arrayBuffer()));
    });
  assert.deepEqual(Buffer.from(restored), cover);

  await prose.click();
  await page.keyboard.type("[[");
  const dialog = page.getByRole("dialog", { name: "Connect", exact: true });
  await dialog.getByRole("button", { name: /^excerpt$/i }).click();
  const island = dialog.getByRole("group", { name: "The blue hour" });
  const heading = island.getByRole("option", { name: /On the shore$/ });
  await heading.waitFor();
  assert.equal(
    await island.getByRole("option", { name: /The blue hour$/ }).count(),
    0,
    "An excerpt must point to a heading",
  );
  await heading.click();
  await editor.getByText(/A thin wavering line/).waitFor();
  await prose.waitFor();

  await page.keyboard.press("Control+f");
  await page.getByLabel("Find in this island").fill("private");
  await page.keyboard.press("Escape");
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

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).waitFor();
  assert.equal(await publishing.count(), 0);
  if (process.env.CAPTURE)
    await page.screenshot({
      path: process.env.CAPTURE + "-small.png",
      animations: "disabled",
    });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );

  // An upgrade must not serve a previous reader build or open a draft at a public URL.
  for (const path of ["reader.zip", "writing/the-blue-hour/"]) {
    const response = await page.request.get(new URL(path, origin).href);
    assert.equal(response.status(), 404, path);
  }
  assert.deepEqual(failures, []);
  console.log(
    "Local editing, search, media restoration, mobile navigation and publication isolation passed.",
  );
} finally {
  await browser.close();
  await app.close();
}
