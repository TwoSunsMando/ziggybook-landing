// QUEUE #65: the help pages' header, footer and "Guide not found" page, at
// a phone width and a desktop width.
//
// Local requests only: anything that is not the container under test (the
// Google Fonts stylesheet, for one) is blocked, so the layout is measured
// with the fallback fonts and the run never depends on the network.
const { test, expect } = require("@playwright/test")

const VIEWPORTS = [
  { name: "phone 390x844", width: 390, height: 844 },
  { name: "desktop 1280x800", width: 1280, height: 800 },
]
const HELP_PAGES = [
  { name: "help index", path: "/help/", status: 200 },
  { name: "guide not found", path: "/help/does-not-exist", status: 404 },
]
const APP_URL = "https://app.ziggybook.ai/"
const TEXT_SECONDARY = "rgb(148, 163, 184)" // --text-secondary #94A3B8
const CYAN = "rgb(0, 212, 255)" // --cyan #00D4FF
const MIN_TARGET = 44

test.beforeEach(async ({ page, baseURL }) => {
  const origin = new URL(baseURL).origin
  await page.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    return route.abort()
  })
})

const box = async (locator) => {
  const b = await locator.boundingBox()
  expect(b, "the element is rendered").not.toBeNull()
  return b
}

for (const vp of VIEWPORTS) {
  test.describe(vp.name, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } })

    for (const pg of HELP_PAGES) {
      test(`${pg.name}: one header link, "Open ZiggyBook", on the wordmark row`, async ({ page }) => {
        const res = await page.goto(pg.path)
        expect(res.status()).toBe(pg.status)

        const header = page.locator("header.mast")
        const open = header.getByRole("link", { name: "Open ZiggyBook", exact: true })
        const brand = header.locator("a.brand")
        await expect(open).toHaveCount(1)
        await expect(open).toHaveAttribute("href", APP_URL)
        expect(await open.getAttribute("target"), "same tab").toBeNull()
        await expect(brand).toHaveCount(1)
        await expect(brand).toHaveAttribute("href", "/")
        // The logo and wordmark link home; the ONLY text link is Open ZiggyBook.
        await expect(header.locator("a")).toHaveCount(2)
        await expect(header.locator("a:not(.brand)")).toHaveText(["Open ZiggyBook"])
        await expect(page.getByText(/sign in/i)).toHaveCount(0)
        await expect(page.getByText(/back to ziggybook/i)).toHaveCount(0)

        // 44px targets.
        const openBox = await box(open)
        const brandBox = await box(brand)
        const wordBox = await box(header.locator(".wordmark"))
        expect(openBox.height).toBeGreaterThanOrEqual(MIN_TARGET)
        expect(brandBox.height).toBeGreaterThanOrEqual(MIN_TARGET)

        // Same row as the wordmark: wordmark left, link right, nothing wraps.
        const center = (b) => b.y + b.height / 2
        expect(Math.abs(center(openBox) - center(wordBox))).toBeLessThanOrEqual(4)
        expect(openBox.x).toBeGreaterThanOrEqual(brandBox.x + brandBox.width)
        expect(openBox.height, "the link is one line").toBeLessThan(60)
        expect(wordBox.height, "the wordmark is one line").toBeLessThan(44)
        expect(openBox.x + openBox.width).toBeLessThanOrEqual(vp.width)

        // Nothing scrolls sideways.
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow).toBeLessThanOrEqual(0)
      })

      test(`${pg.name}: the header link shows a focus ring from the keyboard`, async ({ page, browserName }) => {
        await page.goto(pg.path)
        const open = page.locator("header.mast a.open-app")
        const focused = () => open.evaluate((el) => el === document.activeElement)
        for (let i = 0; i < 4 && !(await focused()); i += 1) await page.keyboard.press("Tab")
        if (!(await focused())) {
          // Some WebKit builds do not Tab to links. Chromium covers the ring.
          test.skip(browserName === "webkit", "this WebKit build does not Tab to links")
        }
        expect(await focused()).toBe(true)
        const ring = await open.evaluate((el) => {
          const s = getComputedStyle(el)
          return { visible: el.matches(":focus-visible"), style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor }
        })
        expect(ring).toEqual({ visible: true, style: "solid", width: "3px", color: CYAN })
      })

      test(`${pg.name}: footer links are 44px tall and use --text-secondary`, async ({ page }) => {
        await page.goto(pg.path)
        const links = page.locator("footer.foot a")
        await expect(links).toHaveText(["ZiggyBook", "Privacy", "Terms of Service", "Contact"])
        for (const link of await links.all()) {
          expect((await box(link)).height).toBeGreaterThanOrEqual(MIN_TARGET)
          expect(await link.evaluate((el) => getComputedStyle(el).color)).toBe(TEXT_SECONDARY)
          expect(await link.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe("underline")
        }
        // The copyright line was the text on --text-muted.
        const copyright = page.locator("footer.foot span")
        expect(await copyright.evaluate((el) => getComputedStyle(el).color)).toBe(TEXT_SECONDARY)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow).toBeLessThanOrEqual(0)
      })
    }

    test("help index: the empty-index line and Contact us", async ({ page }) => {
      await page.goto("/help/")
      await expect(page.locator("h1")).toHaveText("ZiggyBook Help")
      await expect(page.getByText("Guides are on the way. Need a hand now? We answer by email.", { exact: true })).toHaveCount(1)
      const contact = page.getByRole("link", { name: "Contact us", exact: true })
      await expect(contact).toHaveAttribute("href", "/contact")
      expect((await box(contact)).height).toBeGreaterThanOrEqual(MIN_TARGET)
      // The index stays indexable.
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
      await contact.click()
      await expect(page).toHaveURL(/\/contact$/)
      await expect(page.locator("h1")).toHaveText("Get in touch")
    })

    test("guide not found: a 404 page with one line, See all help, that goes to the index", async ({ page }) => {
      const res = await page.goto("/help/does-not-exist")
      expect(res.status()).toBe(404)
      await expect(page.locator("h1")).toHaveText("Guide not found")
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex")
      const all = page.getByRole("link", { name: "See all help", exact: true })
      await expect(all).toHaveAttribute("href", "/help")
      expect((await box(all)).height).toBeGreaterThanOrEqual(MIN_TARGET)
      // The whole line is the link: its paragraph holds nothing else.
      await expect(page.locator("p.help-line")).toHaveText("See all help")
      await all.click()
      await expect(page).toHaveURL(/\/help\/$/)
      await expect(page.locator("h1")).toHaveText("ZiggyBook Help")
    })

    test("the policy pages keep their header and footer (the change is scoped to help)", async ({ page }) => {
      for (const path of ["/privacy", "/terms", "/contact", "/sms-consent", "/sms-signup"]) {
        const res = await page.goto(path)
        expect(res.status(), path).toBe(200)
        expect(await page.locator("body").getAttribute("class"), path).toBeNull()
        await expect(page.locator("header.mast a"), path).toHaveCount(0)
        await expect(page.getByText("Open ZiggyBook"), path).toHaveCount(0)
        const first = page.locator("footer.foot a").first()
        expect(await first.evaluate((el) => getComputedStyle(el).color), path).toBe(CYAN)
        expect(await first.evaluate((el) => getComputedStyle(el).textDecorationLine), path).toBe("none")
      }
    })
  })
}
