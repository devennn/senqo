import { describe, expect, it } from "vitest";
import { formatKnowledgeUpdatedAt, formatKnowledgeUpdatedAtTitle } from "@/lib/knowledge-updated-at";

describe("knowledge-updated-at", () => {
  // Today’s ISO should read as “Updated today” so list rows stay scannable.
  it("formatKnowledgeUpdatedAt → labels today under current day", () => {
    const now = new Date();
    expect(formatKnowledgeUpdatedAt(now.toISOString(), now)).toMatch(/^Updated today/);
  });

  // Title attribute shows absolute time for hover/accessibility.
  it("formatKnowledgeUpdatedAtTitle → absolute date-time string", () => {
    const title = formatKnowledgeUpdatedAtTitle("2026-01-15T10:00:00.000Z");
    expect(title.length).toBeGreaterThan(0);
    expect(title).toMatch(/2026|Jan|15/);
  });
});
