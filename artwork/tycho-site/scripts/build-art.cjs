"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");

async function build() {
  const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
  try {
    const page = await browser.newPage();
    await page.evaluate(() => { window.APOGEE_TERRAIN = []; });
    for (const script of ["config.js", "random.js", "assets/terrain/tycho.js", "scripts/voronoi.js", "scripts/contours.js"]) {
      await page.addScriptTag({ path: path.join(root, script) });
    }
    const { site, terrain, color, pulse } = await page.evaluate(() => {
      const [source] = window.APOGEE_TERRAIN;
      const { levels, ...site } = source;
      return { site, ...window.ApogeeContours.markup(source, window.APOGEE_DESIGN.defaults) };
    });
    const output = path.join(root, "assets", "terrain");
    await fs.writeFile(path.join(output, "tycho-pulse.png"), Buffer.from(pulse.split(",")[1], "base64"));
    await fs.writeFile(path.join(output, "tycho-color.png"), Buffer.from(color.split(",")[1], "base64"));
    await fs.writeFile(path.join(output, "tycho-scene.js"),
      "window.ApogeeTycho = " + JSON.stringify({ site, terrain }) + ";\n");
  } finally {
    await browser.close();
  }
}
build().catch(error => { console.error(error); process.exitCode = 1; });

