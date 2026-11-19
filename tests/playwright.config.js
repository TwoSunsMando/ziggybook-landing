// QUEUE #65: layout checks for the help pages, run against this repo's own
// Docker image on 127.0.0.1 (tests/with-site.sh sets BASE_URL).
const { defineConfig } = require("@playwright/test")

if (!process.env.BASE_URL) {
  throw new Error("BASE_URL is not set. Run through tests/with-site.sh (npm run test:layout).")
}

module.exports = defineConfig({
  testDir: __dirname,
  testMatch: /.*\.spec\.js$/,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  use: { baseURL: process.env.BASE_URL },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    // Safari's engine: the bug was reported from an iPhone.
    { name: "webkit", use: { browserName: "webkit" } },
  ],
})
