import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import axe from "axe-core";
import { computeScore, extractWcagRefs } from "@a11yeco/core";
import type { ScanResult, ScanProfile, WcagLevel } from "@a11yeco/core";

const _require = createRequire(import.meta.url);
const AXE_VERSION: string =
  (axe as { version?: string }).version ??
  (JSON.parse(readFileSync(_require.resolve("axe-core/package.json"), "utf8")) as { version: string }).version;

export type McpScanViolation = {
  ruleId: string;
  impact: string | null;
  help: string;
  description: string;
  docsUrl: string;
  helpUrl: string;
  wcagRefs: string[];
  nodes: {
    target: string[];
    html: string;
    failureSummary?: string;
  }[];
};

export type McpScanReport = {
  target: string;
  score: number;
  violationsCount: number;
  passesCount: number;
  violations: McpScanViolation[];
};

let sharedBrowser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!sharedBrowser || !sharedBrowser.isConnected()) {
    sharedBrowser = await chromium.launch({ headless: true });
  }
  return sharedBrowser;
}

export async function closeSharedBrowser(): Promise<void> {
  if (sharedBrowser) {
    await sharedBrowser.close();
    sharedBrowser = null;
  }
}

function buildAxeTags(wcagLevel: WcagLevel = "AA"): string[] {
  const tags = ["wcag2a", "wcag21a", "wcag22a", "best-practice"];
  if (wcagLevel === "AA" || wcagLevel === "AAA") {
    tags.push("wcag2aa", "wcag21aa", "wcag22aa");
  }
  if (wcagLevel === "AAA") {
    tags.push("wcag2aaa", "wcag21aaa", "wcag22aaa");
  }
  return tags;
}

export async function scanUrlWithAxe(
  url: string,
  wcagLevel: WcagLevel = "AA",
  selector?: string,
): Promise<McpScanReport> {
  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 20_000 });
    } catch {
      if (page.url() === "about:blank") {
        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15_000 });
      }
    }

    return await executeAxeOnPage(page, url, wcagLevel, selector);
  } finally {
    await page.close();
  }
}

export async function scanHtmlWithAxe(
  html: string,
  wcagLevel: WcagLevel = "AA",
  selector?: string,
): Promise<McpScanReport> {
  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    return await executeAxeOnPage(page, "inline-html", wcagLevel, selector);
  } finally {
    await page.close();
  }
}

async function executeAxeOnPage(
  page: any,
  targetLabel: string,
  wcagLevel: WcagLevel,
  selector?: string,
): Promise<McpScanReport> {
  const axeSource =
    (axe as { source?: string }).source ??
    (axe as unknown as { default?: { source?: string } }).default?.source;
  if (!axeSource) {
    throw new Error("Local axe-core source bundle could not be found.");
  }

  await page.evaluate(axeSource);

  const tags = buildAxeTags(wcagLevel);

  const rawResult = await page.evaluate(
    ([axeTags, ctxSelector]: [string[], string | null]) => {
      type AxeWindow = typeof globalThis & {
        axe: { run: (ctx: unknown, opts: unknown) => Promise<any> };
      };
      const axeCtx = ctxSelector ? ctxSelector : document;
      return (globalThis as AxeWindow).axe.run(axeCtx, {
        runOnly: { type: "tag", values: axeTags },
      });
    },
    [tags, selector ?? null] as [string[], string | null],
  );

  const profile: ScanProfile = {
    wcagLevels: [wcagLevel],
    bestPractices: true,
    experimental: false,
    scanIframes: false,
    ignoredRules: [],
  };

  const violations: McpScanViolation[] = rawResult.violations.map((v: any) => ({
    ruleId: v.id,
    impact: v.impact ?? "moderate",
    help: v.help,
    description: v.description,
    docsUrl: `https://a11yeco.com/wcag/${encodeURIComponent(v.id)}`,
    helpUrl: v.helpUrl,
    wcagRefs: extractWcagRefs(v.tags ?? []),
    nodes: (v.nodes ?? []).map((n: any) => ({
      target: n.target ?? [],
      html: n.html ?? "",
      failureSummary: n.failureSummary ?? undefined,
    })),
  }));

  const scanResultForScore: ScanResult = {
    url: targetLabel,
    timestamp: Date.now(),
    engineVersion: AXE_VERSION,
    profile,
    issues: {
      violations: rawResult.violations.map((v: any) => ({
        id: v.id,
        group: "violations",
        ruleId: v.id,
        description: v.description,
        help: v.help,
        helpUrl: v.helpUrl,
        impact: v.impact,
        tags: v.tags,
        wcagRefs: extractWcagRefs(v.tags ?? []),
        nodes: v.nodes,
      })),
      incomplete: [],
      passes: rawResult.passes,
      inapplicable: rawResult.inapplicable,
    },
    counts: {
      violations: rawResult.violations.reduce(
        (sum: number, v: any) => sum + (v.nodes?.length ?? 1),
        0,
      ),
      incomplete: rawResult.incomplete.length,
      passes: rawResult.passes.length,
      inapplicable: rawResult.inapplicable.length,
    },
  };

  const score = computeScore(scanResultForScore) ?? 0;

  return {
    target: targetLabel,
    score,
    violationsCount: scanResultForScore.counts.violations,
    passesCount: scanResultForScore.counts.passes,
    violations,
  };
}
