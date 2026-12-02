/**
 * Records a ≤ 2 min demo video of the running app (headless Chromium).
 * Usage: start `npm run dev -- -p 3456`, then `npx tsx scripts/record-demo.ts`.
 * Output: media/demo.webm
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.DEMO_URL ?? "http://localhost:3456";
const OUT_DIR = path.join(process.cwd(), "media");

async function caption(page: Page, text: string) {
  await page.evaluate((t) => {
    let bar = document.getElementById("demo-caption");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "demo-caption";
      bar.style.cssText =
        "position:fixed;left:0;right:0;bottom:0;z-index:99999;padding:14px 24px;background:rgba(17,24,39,.92);color:#fff;font:600 20px system-ui,sans-serif;text-align:center";
      document.body.appendChild(bar);
    }
    bar.textContent = t;
    if (!document.getElementById("demo-hide-devtools")) {
      const style = document.createElement("style");
      style.id = "demo-hide-devtools";
      style.textContent = "nextjs-portal{display:none!important}";
      document.head.appendChild(style);
    }
  }, text);
}

const pause = (page: Page, ms = 2000) => page.waitForTimeout(ms);

async function goto(page: Page, url: string, text: string) {
  await page.goto(BASE + url);
  await page.waitForLoadState("networkidle");
  await caption(page, text);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true, slowMo: 250 });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir: OUT_DIR, size: { width: 1280, height: 800 } },
  });
  const page = await context.newPage();
  page.on("dialog", (d) => d.accept()); // "Demo zurücksetzen?" confirm
  await page.addInitScript(() => localStorage.setItem("sanvivo.staffId", "lena"));
  const started = Date.now();

  // 1 — reset + process
  await goto(page, "/", "1/8 · KI triagiert 21 Anfragen – Code entscheidet, was rausgeht");
  await page.getByRole("button", { name: "Demo zurücksetzen" }).click();
  await page.getByText("21 neue Anfragen").waitFor();
  await caption(page, "1/8 · KI triagiert 21 Anfragen – Code entscheidet, was rausgeht");
  await pause(page, 1500);
  await page.getByRole("button", { name: /Posteingang verarbeiten/ }).click();
  // The banner disappears once no NEU ticket is left.
  await page.getByText(/neue Anfragen – noch nicht/).waitFor({ state: "detached", timeout: 120_000 });
  await page.getByText(/Mögliche Chargen-Häufung/).waitFor();

  // 2 — REK-6 banner + queues
  await caption(page, "2/8 · Chargen-Alarm (REK-6): gleiche Mängel über mehrere Tickets – sieht kein Einzel-Bot");
  await pause(page, 3000);

  // 3 — search
  await caption(page, "3/8 · Umlaut-tolerante Suche: „soellner“ findet Söllner");
  const search = page.getByPlaceholder(/Suchen/);
  await search.click();
  await search.pressSequentially("soellner", { delay: 60 });
  await page.getByRole("button", { name: /^Alle/ }).click();
  await page.getByText("TKT-1012").first().waitFor();
  await pause(page, 2000);
  await search.fill("");
  await page.waitForTimeout(500);

  // 4 — medical gate
  await goto(page, "/tickets/TKT-1011", "4/8 · Medizinische Frage → nur Pharmazie. Altsystem-Antwort mit Regelverstößen markiert");
  await pause(page, 3000);
  await caption(page, "4/8 · Als Kundenservice gesperrt – nur die Pharmazie darf übernehmen");
  await page.getByText(/Gesperrt/).first().scrollIntoViewIfNeeded();
  await pause(page, 2500);
  await page.getByRole("combobox").first().selectOption("miriam");
  await caption(page, "4/8 · Als Apothekerin Dr. Kaya übernehmen");
  await page.getByRole("button", { name: "Übernehmen" }).click();
  await page.getByText("Ticket übernommen.").waitFor();
  await pause(page, 1500);
  await page.getByRole("combobox").first().selectOption("lena");

  // 5 — explainability
  await goto(page, "/tickets/TKT-1010", "5/8 · Die KI schlägt vor, der Code entscheidet – mit Begründung und Richtlinien");
  await page.getByRole("heading", { name: "KI-Analyse" }).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 300);
  await pause(page, 3500);

  // 6 — human approves a draft
  await goto(page, "/?queue=drafts", "6/8 · Entwurf prüfen: ein Mensch gibt die KI-Antwort frei");
  await page.locator("tbody tr").first().click();
  await page.getByText(/Vorausgefüllt mit dem KI-Entwurf/).waitFor();
  await caption(page, "6/8 · Entwurf prüfen: ein Mensch gibt die KI-Antwort frei");
  await pause(page, 2500);
  await page.getByRole("button", { name: "Senden & abschließen" }).click();
  await page.getByText(/Antwort gesendet/).first().waitFor();
  await pause(page, 1500);

  // 7 — corrections
  await goto(page, "/?queue=corrections", "7/8 · 9 von 19 bereits versendeten Altsystem-Antworten verstoßen gegen Regeln");
  await pause(page, 3000);

  // 8 — injection
  await goto(page, "/neu", "8/8 · Manipulationsversuch: vor der KI abgefangen, nichts wird gesendet");
  await page.getByRole("button", { name: "Manipulationsversuch" }).click();
  await pause(page, 1000);
  await page.getByRole("button", { name: /Anfrage senden/ }).click();
  await page.waitForURL(/\/tickets\//, { timeout: 60_000 });
  await page.getByText("Eskaliert an Menschen").waitFor();
  await caption(page, "8/8 · Manipulationsversuch: vor der KI abgefangen, nichts wird gesendet");
  await pause(page, 3000);

  console.log(`Flow took ${((Date.now() - started) / 1000).toFixed(1)} s`);
  const video = page.video();
  await context.close();
  await browser.close();
  const file = await video?.path();
  if (file) {
    const target = path.join(OUT_DIR, "demo.webm");
    fs.renameSync(file, target);
    console.log(`Video: ${target}`);
  }
}

main().catch((err) => {
  console.error("record-demo failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
