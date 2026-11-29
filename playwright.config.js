const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
    testDir: './tests/browser',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: 0,
    use: {
        baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173',
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
            ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
            : {},
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: process.env.PLAYWRIGHT_BASE_URL ? undefined : {
        // Builds first so a fresh checkout works and a stale build is never tested silently.
        command: 'npm run build && npm run serve -- --host 127.0.0.1 --port 4173 --no-open',
        // The build runs inside the webServer command, which defaults to a 60s timeout.
        timeout: 300_000,
        url: 'http://127.0.0.1:4173',
        reuseExistingServer: false,
    },
});
