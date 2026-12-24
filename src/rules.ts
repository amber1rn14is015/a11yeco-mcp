import axe from "axe-core";

export type RuleExplanation = {
  ruleId: string;
  help: string;
  description: string;
  docsUrl: string;
  helpUrl: string;
  wcagCriteria: string[];
  remediationAdvice?: string;
};

const COMMON_REMEDIATIONS: Record<string, string> = {
  "color-contrast":
    "Ensure contrast ratio is at least 4.5:1 for normal text and 3:1 for large text (18pt+ or 14pt+ bold). Adjust the text or background color to increase lightness difference.",
  "image-alt":
    "Add a descriptive `alt=\"...\"` attribute to the `<img>` element. If the image is purely decorative, use `alt=\"\"` or `aria-hidden=\"true\"`.",
  "button-name":
    "Add discernible text content inside the `<button>`, or provide an `aria-label=\"...\"` or `aria-labelledby=\"...\"` describing its action.",
  "link-name":
    "Ensure the `<a>` tag contains meaningful text describing the link's destination. Avoid generic text like 'click here'. If the link contains only an icon, add an `aria-label` or hidden screen-reader text.",
  "document-title":
    "Include a `<title>` tag in the `<head>` of the HTML document that uniquely identifies the page topic or purpose.",
  "html-has-lang":
    "Add a valid `lang` attribute to the `<html>` root element (e.g. `<html lang=\"en\">`).",
  "label":
    "Ensure every form control (`<input>`, `<select>`, `<textarea>`) has an associated `<label for=\"...\">`, an `aria-label`, or an `aria-labelledby`.",
  "aria-roles":
    "Ensure the `role` attribute specifies a valid WAI-ARIA role (e.g. `button`, `navigation`, `alert`, `dialog`). Avoid obsolete or misspelled roles.",
  "aria-required-attr":
    "Provide all required ARIA attributes for the specified role. For example, `role=\"checkbox\"` requires `aria-checked`.",
  "heading-order":
    "Do not skip heading levels (e.g., jumping from `<h2>` directly to `<h4>`). Maintain a sequential hierarchical structure (`<h1>` -> `<h2>` -> `<h3>`).",
};

export function getRuleExplanation(ruleId: string): RuleExplanation | null {
  const allRules = axe.getRules();
  const rule = allRules.find((r) => r.ruleId === ruleId);
  if (!rule) return null;

  const wcagCriteria = rule.tags
    .filter((t) => /^wcag[1-4]\d{2,3}$/.test(t))
    .map((t) => {
      const m = /^wcag([1-4])(\d)(\d{1,2})$/.exec(t);
      return m ? `${m[1]}.${m[2]}.${m[3]}` : t;
    });

  const axeMinor = ((axe as { version?: string }).version ?? "4.12").split(".").slice(0, 2).join(".");

  const docsUrl = `https://a11yeco.com/wcag/${encodeURIComponent(rule.ruleId)}`;

  return {
    ruleId: rule.ruleId,
    help: rule.help,
    description: rule.description,
    docsUrl,
    helpUrl: rule.helpUrl || `https://dequeuniversity.com/rules/axe/${axeMinor}/${rule.ruleId}`,
    wcagCriteria,
    remediationAdvice: COMMON_REMEDIATIONS[rule.ruleId] ??
      `See the fix guide and live examples at ${docsUrl} or the axe-core reference URL.`,
  };
}
