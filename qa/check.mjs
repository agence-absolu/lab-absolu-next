import { chromium } from 'playwright';
const browser = await chromium.launch();
const url = process.env.ABSOLU_QA_URL ?? 'http://127.0.0.1:4322';
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const issues = [];
page.on('pageerror', error => issues.push(error.message));
page.on('response', response => {
  if (response.status() >= 400) issues.push(response.status() + ' ' + new URL(response.url()).pathname);
});
async function ready() {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(img => {
      img.loading = 'eager';
      return img.decode();
    }));
  });
}
await page.goto(url);
await ready();
await page.screenshot({path:'qa/hero-desktop.png'});
await page.locator('#agence').evaluate(element => window.scrollTo(0, element.getBoundingClientRect().top + scrollY - 310));
await page.waitForTimeout(380);
await page.screenshot({path:'qa/transition.png'});
await page.locator('#expertises').evaluate(element => element.scrollIntoView());
await page.waitForTimeout(260);
await page.screenshot({path:'qa/expertises-scroll.png'});
await page.emulateMedia({reducedMotion:'reduce'});
await page.goto(url);
await ready();
await page.screenshot({path:'qa/desktop.png', fullPage:true});
for (const [name, width, height] of [['tablet', 768, 1024], ['mobile', 390, 844], ['small-mobile', 320, 700]]) {
  await page.setViewportSize({width,height});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(url);
  await ready();
  await page.screenshot({path:'qa/'+name+'.png', fullPage:true});
  console.log(name, await page.evaluate(() => ({
    viewport: innerWidth, document: document.documentElement.scrollWidth,
    missing: [...document.images].filter(img => img.complete && !img.naturalWidth).length,
  })));
}
console.log('Browser issues', issues);
await browser.close();
