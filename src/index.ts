#!/usr/bin/env node
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import {
  diffAgainstBaseline,
  normalizeUrl,
  contrastRatio,
  suggestPassingColor,
  type BaselineFile,
} from "@a11yeco/core";
import { scanUrlWithAxe, scanHtmlWithAxe, closeSharedBrowser } from "./scanner.js";
import { getRuleExplanation } from "./rules.js";

const TOOLS: Tool[] = [
  {
    name: "scan_url",
    title: "Scan URL for WCAG 2.2",
    description:
      "Scan a web URL or local dev server (e.g. http://localhost:3000) for WCAG 2.2 accessibility violations. Returns score, impact-ordered violations, failing selectors, snippets, and exact fix instructions.",
    annotations: {
      title: "Scan URL for WCAG 2.2",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "Target URL to scan (e.g. 'http://localhost:3000' or 'https://example.com')",
        },
        wcagLevel: {
          type: "string",
          enum: ["A", "AA", "AAA"],
          default: "AA",
          description: "WCAG conformance level (default: 'AA')",
        },
        selector: {
          type: "string",
          description: "Optional CSS selector to scope the scan to a specific component or subtree",
        },
      },
      required: ["url"],
    },
  },
  {
    name: "scan_html",
    title: "Scan HTML for WCAG 2.2",
    description:
      "Audit raw HTML markup or component templates in memory for WCAG 2.2 accessibility violations. Use this to verify generated JSX/HTML before saving.",
    annotations: {
      title: "Scan HTML for WCAG 2.2",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {
        html: {
          type: "string",
          description: "HTML content or markup snippet to evaluate",
        },
        wcagLevel: {
          type: "string",
          enum: ["A", "AA", "AAA"],
          default: "AA",
          description: "WCAG conformance level (default: 'AA')",
        },
        selector: {
          type: "string",
          description: "Optional CSS selector to evaluate within the provided HTML",
        },
      },
      required: ["html"],
    },
  },
  {
    name: "explain_rule",
    title: "Explain WCAG Rule",
    description:
      "Get detailed WCAG 2.2 rule documentation, WCAG success criteria mappings, and recommended code fix patterns for any accessibility rule.",
    annotations: {
      title: "Explain WCAG Rule",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {
        ruleId: {
          type: "string",
          description: "axe-core rule ID (e.g. 'color-contrast', 'image-alt', 'button-name', 'label')",
        },
      },
      required: ["ruleId"],
    },
  },
  {
    name: "diff_baseline",
    title: "Diff Against Baseline",
    description:
      "Scan a URL and compare against an existing A11yEco baseline file (.a11yeco/baseline.json) to detect new regressions, resolved issues, or severity changes.",
    annotations: {
      title: "Diff Against Baseline",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "Target URL to scan and compare against baseline",
        },
        baselinePath: {
          type: "string",
          description: "Path to the baseline.json file (e.g. '.a11yeco/baseline.json')",
        },
      },
      required: ["url", "baselinePath"],
    },
  },
  {
    name: "suggest_contrast_fix",
    title: "Suggest Contrast Fix",
    description:
      "Calculate the closest passing color for a foreground and background color combination to satisfy WCAG AA (4.5:1 / 3:1) or AAA (7:1 / 4.5:1) requirements, preserving original hue and saturation.",
    annotations: {
      title: "Suggest Contrast Fix",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: "object",
      properties: {
        foreground: {
          type: "string",
          description: "Foreground / text color (hex '#666', rgb 'rgb(100, 100, 100)', or hsl)",
        },
        background: {
          type: "string",
          description: "Background color (hex '#fff', rgb, or hsl)",
        },
        targetRatio: {
          type: "number",
          enum: [3.0, 4.5, 7.0],
          default: 4.5,
          description: "Target contrast ratio: 4.5 for AA normal text, 3.0 for AA large text / UI components, 7.0 for AAA normal text",
        },
      },
      required: ["foreground", "background"],
    },
  },
];

const _require = createRequire(import.meta.url);
const MCP_VERSION: string = (
  JSON.parse(readFileSync(_require.resolve("../package.json"), "utf8")) as { version: string }
).version;

async function main() {
  const server = new Server(
    {
      name: "a11yeco-mcp",
      version: MCP_VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS,
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      if (name === "scan_url") {
        const url = String(args?.url);
        const wcagLevel = (args?.wcagLevel as "A" | "AA" | "AAA") ?? "AA";
        const selector = args?.selector ? String(args.selector) : undefined;

        const report = await scanUrlWithAxe(url, wcagLevel, selector);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(report, null, 2),
            },
          ],
        };
      }

      if (name === "scan_html") {
        const html = String(args?.html);
        const wcagLevel = (args?.wcagLevel as "A" | "AA" | "AAA") ?? "AA";
        const selector = args?.selector ? String(args.selector) : undefined;

        const report = await scanHtmlWithAxe(html, wcagLevel, selector);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(report, null, 2),
            },
          ],
        };
      }

      if (name === "explain_rule") {
        const ruleId = String(args?.ruleId);
        const explanation = getRuleExplanation(ruleId);
        if (!explanation) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: `Rule '${ruleId}' not found. Please verify the rule ID.`,
              },
            ],
          };
        }
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(explanation, null, 2),
            },
          ],
        };
      }

      if (name === "diff_baseline") {
        const url = String(args?.url);
        const baselinePath = String(args?.baselinePath);

        if (!existsSync(baselinePath)) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: `Baseline file not found at: ${baselinePath}`,
              },
            ],
          };
        }

        const rawBaseline = JSON.parse(readFileSync(baselinePath, "utf-8")) as BaselineFile;
        const report = await scanUrlWithAxe(url);

        const currentScanResult: any = {
          url: report.target,
          issues: {
            violations: report.violations.map((v) => ({
              id: v.ruleId,
              group: "violations",
              ruleId: v.ruleId,
              description: v.description,
              help: v.help,
              helpUrl: v.helpUrl,
              impact: v.impact,
              tags: [],
              wcagRefs: v.wcagRefs,
              nodes: v.nodes,
            })),
            incomplete: [],
            passes: [],
            inapplicable: [],
          },
        };

        const normUrl = normalizeUrl(url);
        const entry = rawBaseline.entries.find((e) => e.url === normUrl) ?? null;
        const diff = diffAgainstBaseline(currentScanResult, entry);

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  url,
                  score: report.score,
                  hasRegressions: diff.added.length > 0 || diff.severityIncreased.length > 0,
                  newViolations: diff.added,
                  resolvedViolations: diff.resolved,
                  severityRegressions: diff.severityIncreased,
                },
                null,
                2,
              ),
            },
          ],
        };
      }

      if (name === "suggest_contrast_fix") {
        const fg = String(args?.foreground);
        const bg = String(args?.background);
        const targetRatio = Number(args?.targetRatio ?? 4.5);

        const currentRatio = contrastRatio(fg, bg);
        const suggestion = suggestPassingColor(fg, bg, targetRatio);

        if (!suggestion) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: `Invalid color format: foreground='${fg}', background='${bg}'`,
              },
            ],
          };
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  foreground: fg,
                  background: bg,
                  currentRatio: Number(currentRatio.toFixed(2)),
                  currentPasses: currentRatio >= targetRatio,
                  targetRatio,
                  suggestedForeground: suggestion.color,
                  suggestedRatio: suggestion.ratio,
                  suggestedPasses: suggestion.passes,
                  cssFix: `color: ${suggestion.color}; /* was ${fg}, now ${suggestion.ratio}:1 contrast against ${bg} */`,
                },
                null,
                2,
              ),
            },
          ],
        };
      }

      throw new Error(`Unknown tool: ${name}`);
    } catch (err: any) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: `Error executing ${name}: ${err?.message ?? String(err)}`,
          },
        ],
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);

  process.on("SIGINT", async () => {
    await closeSharedBrowser();
    process.exit(0);
  });
  process.on("SIGTERM", async () => {
    await closeSharedBrowser();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error("A11yEco MCP Server fatal error:", err);
  process.exit(1);
});
