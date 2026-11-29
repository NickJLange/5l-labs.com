const { test, expect } = require('@playwright/test');

test('email-only inquiry preserves input and never claims delivery', async ({ page }) => {
    await page.route('https://formspree.io/**', route => route.abort());
    await page.goto('/inquiry');
    await page.getByLabel('Name *', { exact: true }).fill('Preview Tester');
    await page.getByLabel('Email *', { exact: true }).fill('preview@example.test');
    await page.getByLabel('Tell us about your project').fill('Private ML & sensors? 日本');
    await expect(page.getByRole('checkbox')).not.toBeChecked();
    await page.getByRole('button', { name: 'Prepare email draft' }).click();
    await expect(page.getByRole('status')).toContainText('Your inquiry has not been sent.');
    await expect(page.getByLabel('Tell us about your project')).toHaveValue('Private ML & sensors? 日本');
    const draft = new URL(await page.getByRole('link', { name: 'Open email draft' }).getAttribute('href'));
    expect(draft.protocol).toBe('mailto:');
    expect(draft.pathname).toBe('inquiries@5l-labs.com');
    expect(draft.searchParams.get('body')).toBe('Name: Preview Tester\nEmail: preview@example.test\nPhone: N/A\n\nPrivate ML & sensors? 日本\n\nSMS consent: No');
    await expect(page.getByRole('heading', { name: 'Got it.' })).toHaveCount(0);
    // Editing must not leave a stale, sendable draft link behind.
    await page.getByRole('textbox', { name: 'Phone (optional)', exact: true }).fill('+1 555 0100');
    await page.getByRole('checkbox').check();
    await expect(page.getByRole('link', { name: 'Open email draft' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Prepare email draft' }).click();
    const updated = new URL(await page.getByRole('link', { name: 'Open email draft' }).getAttribute('href'));
    expect(updated.searchParams.get('body')).toContain('Phone: +1 555 0100');
    expect(updated.searchParams.get('body')).toContain('SMS consent: Yes');
});

test('OE badge stays below content on narrow screens and floats on desktop', async ({ page }) => {
    await page.goto('/inquiry');
    const badge = page.getByRole('link', { name: 'Open Embeddings (opens in a new tab)', exact: true });
    await expect(badge).toHaveAttribute('href', 'https://www.open-embeddings.org/');
    for (const width of [390, 996]) {
        await page.setViewportSize({ width, height: 900 });
        await badge.scrollIntoViewIfNeeded();
        const footerBox = await page.locator('footer').boundingBox();
        const badgeBox = await badge.boundingBox();
        expect(badgeBox.y).toBeGreaterThanOrEqual(footerBox.y + footerBox.height);
        await expect(badge).toBeInViewport();
        await badge.focus();
        await expect(badge).toBeFocused();
    }
    await page.setViewportSize({ width: 997, height: 900 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(badge).toBeInViewport();
    const beforeScroll = await badge.boundingBox();
    await page.evaluate(() => window.scrollTo(0, 400));
    const afterScroll = await badge.boundingBox();
    expect(afterScroll.y).toBeCloseTo(beforeScroll.y, 0);
});

for (const prefix of ['', '/ja']) {
    test(`homepage and archive work in ${prefix || 'English'}`, async ({ page }) => {
        await page.goto(`${prefix}/`);
        await expect(page.locator('main')).toContainText('INDEX OF /');
        await expect(page.locator('tbody tr')).toHaveCount(7);
        await page.getByRole('button', { name: 'Filter by frontier', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Filter by frontier', exact: true })).toHaveAttribute('aria-pressed', 'true');
        const rows = page.locator('tbody tr');
        await expect(rows.first()).toContainText('frontier');
        await page.goto(`${prefix}/archive`);
        await expect(page.locator('main')).toContainText('INDEX OF /writing');
        const href = await page.locator('tbody a').first().getAttribute('href');
        await page.goto(href);
        await expect(page.locator('article')).toBeVisible();
    });
}
