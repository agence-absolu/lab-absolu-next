import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('projets et accès direct au formulaire', async ({ page }) => {
  const issues: string[] = [];
  page.on('pageerror', error => issues.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('Le web, à taille humaine.');
  await expect(page.locator('.header .contact-button')).toHaveAttribute('href', 'https://agence-absolu.com/nous-contacter');
  await page.getByRole('navigation').getByRole('link', { name: 'Projets' }).click();
  await expect(page).toHaveURL(/#projets$/);
  await expect(page.locator('[data-case]').first()).toHaveAttribute('href', 'https://agence-absolu.com/projets/martinique-tourisme');
  expect(issues).toEqual([]);
});

test('décor chargé et index réactif au pointeur et au focus clavier', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => page.locator('.scene img').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(1000);
  await page.locator('[data-case="2"]').hover();
  await expect(page.locator('[data-preview="2"]')).toHaveClass('visible');
  await expect(page.locator('[data-current]')).toHaveText('03');
  await page.locator('[data-case="3"]').focus();
  await expect(page.locator('[data-preview="3"]')).toHaveClass('visible');
  await expect(page.locator('[data-current]')).toHaveText('04');
});

test('expertises tactiles et schémas synchronisés', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto('/#expertises');
  const content = page.locator('#contenus');
  await content.locator('summary').tap();
  await expect(content).toHaveAttribute('open', '');
  await expect(page.locator('#strategie')).not.toHaveAttribute('open');
  await expect(page.locator('.blueprint')).toHaveAttribute('data-stage', '1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await context.close();
});

test('lecture du showreel au clavier et retour de focus', async ({ page }) => {
  await page.goto('/');
  const trigger = page.locator('.opening [data-reel]');
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Showreel Absolu' });
  await expect(dialog).toBeVisible();
  const playback = page.locator('dialog video');
  await expect.poll(() => playback.evaluate(video => (video as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect.poll(() => playback.evaluate(video => (video as HTMLVideoElement).paused)).toBe(true);
});

test('lettres réactives et raccord vidéo réversible', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const glyph = page.locator('h1 .glyph').first();
  const box = (await glyph.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => glyph.evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m42)).toBeLessThan(-1);
  const panel = page.locator('.agency-film');
  const atStart = (await panel.boundingBox())!.width;
  await page.locator('#agence').evaluate(element => element.scrollIntoView());
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeLessThan(atStart * .8);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(async () => Math.round((await panel.boundingBox())!.width)).toBe(Math.round(atStart));
});

test('mouvement réduit et audit axe', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.glyph')).toHaveCount(0);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(results.violations).toEqual([]);
});

test('navigation et ouverture des expertises sans JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Expertises' }).click();
  await expect(page).toHaveURL(/#expertises$/);
  await page.locator('#innovation summary').click();
  await expect(page.locator('#innovation')).toHaveAttribute('open', '');
  await expect(page.locator('.opening [data-reel]')).toHaveAttribute('href', '/media/showreel.mp4');
  await context.close();
});

