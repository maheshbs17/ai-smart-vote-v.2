import { expect, test } from "@playwright/test";
import path from "node:path";

const SCREENSHOT_DIR =
  "C:/Users/shiva/.gemini/antigravity/brain/b52b25b7-95e2-4021-be5c-4ae7dc1388eb/screenshots";

test.describe("Full-stack live browser audit", () => {
  test("public pages, auth pages, and protected routes load with zero console/5xx errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.locator("h1")).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "01-landing-desktop.png"),
      fullPage: false,
    });

    const publicPaths = [
      "/upcoming-elections",
      "/constituencies",
      "/how-to-vote",
      "/ai-verification",
      "/transparency",
      "/results",
      "/faq",
      "/accessibility",
      "/privacy",
      "/login",
      "/official-login",
      "/register",
    ];

    for (const p of publicPaths) {
      await page.goto(p);
      await expect(page.locator("h1").first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow, `Desktop horizontal overflow on ${p}`).toBe(false);
    }

    await page.goto("/register");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "02-register-desktop.png"),
    });

    await page.goto("/login");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "03-login-desktop.png"),
    });

    // Protected route redirects when unauthenticated
    for (const protectedPath of [
      "/citizen",
      "/authority",
      "/polling-officer",
      "/candidate",
      "/auditor",
      "/security-ops",
      "/research",
    ]) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/login$/);
    }

    expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join("; ")}`).toEqual([]);
    expect(serverErrors, `Server 5xx errors: ${serverErrors.join("; ")}`).toEqual([]);
  });

  test("tablet and mobile responsive layouts have zero horizontal overflow", async ({
    page,
  }) => {
    for (const vp of [
      { name: "tablet", width: 768, height: 1024 },
      { name: "mobile", width: 375, height: 812 },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ["/", "/upcoming-elections", "/login", "/register"]) {
        await page.goto(route);
        await expect(page.locator("h1").first()).toBeVisible();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `${vp.name} overflow on ${route}`).toBe(false);
      }
      await page.goto("/");
      await expect(page.locator("h1").first()).toBeVisible();
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `04-landing-${vp.name}.png`),
      });
    }
  });
});
