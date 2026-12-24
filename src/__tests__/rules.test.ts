import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getRuleExplanation } from "../rules.js";
import { suggestPassingColor, contrastRatio } from "@a11yeco/core";

describe("getRuleExplanation", () => {
  it("returns explanation and WCAG criteria for color-contrast", () => {
    const res = getRuleExplanation("color-contrast");
    assert.ok(res);
    assert.equal(res?.ruleId, "color-contrast");
    assert.equal(res?.docsUrl, "https://a11yeco.com/wcag/color-contrast");
    assert.ok(res?.wcagCriteria.includes("1.4.3"));
    assert.ok(res?.remediationAdvice?.includes("4.5:1"));
  });

  it("returns explanation for image-alt", () => {
    const res = getRuleExplanation("image-alt");
    assert.ok(res);
    assert.equal(res?.ruleId, "image-alt");
    assert.ok(res?.wcagCriteria.includes("1.1.1"));
    assert.ok(res?.remediationAdvice?.includes("alt="));
  });

  it("returns null for non-existent rule", () => {
    const res = getRuleExplanation("non-existent-rule-xyz");
    assert.equal(res, null);
  });
});

describe("contrast remediation in MCP tools", () => {
  it("computes suggested fix for low contrast gray text", () => {
    const suggestion = suggestPassingColor("#888888", "#ffffff", 4.5);
    assert.ok(suggestion);
    assert.equal(suggestion.passes, true);
    assert.ok(suggestion.ratio >= 4.5);
    assert.ok(contrastRatio(suggestion.color, "#ffffff") >= 4.5);
  });
});
