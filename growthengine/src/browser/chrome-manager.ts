import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { existsSync, mkdirSync } from "fs";
import { join } from "path";
import { homedir } from "os";

export interface ChromeManagerConfig {
  /** Path to Chrome profile to clone cookies from (first time only) */
  sourceProfilePath?: string;
  executablePath?: string;
  headless?: boolean;
}

// Dedicated data dir for GrowthEngine — persists between runs
const GE_DATA_DIR = join(homedir(), ".growthengine", "chrome-data");

export class ChromeManager {
  private browser: Browser | null = null;

  constructor(private config: ChromeManagerConfig) {}

  async launch(): Promise<Browser> {
    // Create dedicated GrowthEngine Chrome data dir
    mkdirSync(GE_DATA_DIR, { recursive: true });

    const execPath =
      this.config.executablePath ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

    this.browser = await puppeteer.launch({
      executablePath: execPath,
      headless: this.config.headless ?? false,
      userDataDir: GE_DATA_DIR,
      args: [
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-blink-features=AutomationControlled",
      ],
    });

    return this.browser;
  }

  async getPage(): Promise<Page> {
    if (!this.browser) await this.launch();
    const pages = await this.browser!.pages();
    if (pages.length > 0) return pages[0];
    return await this.browser!.newPage();
  }

  async newPage(): Promise<Page> {
    if (!this.browser) await this.launch();
    return await this.browser!.newPage();
  }

  async close() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
