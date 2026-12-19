# @a11yeco/mcp

[![npm version](https://img.shields.io/npm/v/@a11yeco/mcp.svg)](https://www.npmjs.com/package/@a11yeco/mcp)
[![license](https://img.shields.io/npm/l/@a11yeco/mcp.svg)](https://github.com/amber1rn14is015/a11yeco-mcp/blob/main/LICENSE)
[![Glama MCP Server](https://glama.ai/mcp/servers/amber1rn14is015/a11yeco-mcp/badges/score.svg)](https://glama.ai/mcp/servers/amber1rn14is015/a11yeco-mcp)

**Official Model Context Protocol (MCP) server for accessibility.** Connect AI coding agents (Antigravity, Cursor, Claude Code, Copilot, Claude Desktop) to autonomous WCAG 2.2 accessibility auditing tools.

Also listed on [Glama](https://glama.ai/mcp/servers/amber1rn14is015/a11yeco-mcp) and the [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.amber1rn14is015/a11yeco-mcp).

```bash
npx @a11yeco/mcp
```

Powered by [Playwright](https://playwright.dev) and [axe-core](https://github.com/dequelabs/axe-core). Bundled 100% offline with zero telemetry or remote CDN dependencies.

📖 **Full documentation & setup guides:** [a11yeco.com/products/mcp](https://a11yeco.com/products/mcp) · 🌐 **Free online scanner:** [a11yeco.com/scan](https://a11yeco.com/scan)

---

## Why an MCP Server for Accessibility?

AI coding assistants write thousands of lines of frontend markup every day. Without an immediate feedback loop, AI agents frequently generate markup with missing button names, inaccessible form controls, missing alt text, and low-contrast color tokens.

`@a11yeco/mcp` provides AI coding agents with native tools to:
- **Audit live localhost dev servers** (`scan_url`).
- **Evaluate generated HTML/JSX in memory** before writing to disk (`scan_html`).
- **Read exact failure summaries and remediation guidance** (`explain_rule`).
- **Prevent regressions against accepted baselines** (`diff_baseline`).

---

## Quick Setup

### 1. Cursor & Antigravity

Add `@a11yeco/mcp` to your project's `.cursor/mcp.json` or user MCP settings:

```json
{
  "mcpServers": {
    "a11yeco": {
      "command": "npx",
      "args": ["-y", "@a11yeco/mcp"]
    }
  }
}
```

### 2. Claude Desktop

Add to your `claude_desktop_config.json`:

* **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
* **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "a11yeco": {
      "command": "npx",
      "args": ["-y", "@a11yeco/mcp"]
    }
  }
}
```

### 3. Claude Code CLI

Run this single command from your project root:

```bash
claude mcp add a11yeco -- npx -y @a11yeco/mcp
```

---

## Available MCP Tools

### `scan_url`
Scan any web URL or local dev server (e.g. `http://localhost:3000`) for WCAG 2.2 accessibility violations.

**Parameters:**
* `url` *(string, required)*: Target URL to scan.
* `wcagLevel` *(string, optional)*: Conformance level (`"A"`, `"AA"`, `"AAA"`, default: `"AA"`).
* `selector` *(string, optional)*: Scopes the scan to a specific CSS selector (e.g. `header`, `#checkout-form`).

**Returns:**
Composite health score (0-100), total violation count, and categorized issues with target CSS selectors, HTML snippets, and actionable `failureSummary` remediation steps.

---

### `scan_html`
Evaluate raw HTML markup or component templates in memory without writing to disk.

**Parameters:**
* `html` *(string, required)*: Raw HTML string or rendered component markup.
* `wcagLevel` *(string, optional)*: `"A"`, `"AA"`, `"AAA"` (default: `"AA"`).
* `selector` *(string, optional)*: Optional CSS selector to scope within the HTML.

**Returns:**
Accessibility score and structured violations with machine-readable fix advice.

---

### `explain_rule`
Get full WCAG success criteria mappings, description, and recommended code fix patterns for any rule.

**Parameters:**
* `ruleId` *(string, required)*: axe-core rule identifier (e.g. `"color-contrast"`, `"image-alt"`, `"button-name"`, `"label"`).

---

### `diff_baseline`
Scan a URL and compare against an A11yEco baseline file (`.a11yeco/baseline.json`) to detect regressions.

**Parameters:**
* `url` *(string, required)*: The URL to scan.
* `baselinePath` *(string, required)*: Path to the `.a11yeco/baseline.json` file.

**Returns:**
Boolean `hasRegressions`, list of `newViolations`, list of `resolvedViolations`, and `severityRegressions`.

---

### `suggest_contrast_fix`
Calculate the closest passing color for a foreground and background combination to satisfy WCAG AA (4.5:1 / 3:1) or AAA (7:1 / 4.5:1), preserving original hue and saturation.

**Parameters:**
* `foreground` *(string, required)*: Current foreground text color (hex `#666`, rgb, or hsl).
* `background` *(string, required)*: Background color (hex `#fff`, rgb, or hsl).
* `targetRatio` *(number, optional)*: `4.5` (default, AA normal), `3.0` (AA large text / UI), or `7.0` (AAA).

**Returns:**
Current contrast ratio, passing status, closest passing foreground hex color, new contrast ratio, and ready-to-use CSS fix snippet.

---

## Privacy by Design

* **Zero telemetry**: No data leaves your machine.
* **100% offline**: `axe-core` is bundled locally inside the package; no scripts are downloaded from CDNs at runtime.
* **Local browser execution**: All evaluations occur in a local headless Chromium process.

---

## License

MIT © A11yEco. Powered by axe-core (MPL-2.0).
