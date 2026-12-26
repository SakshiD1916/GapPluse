import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";

describe("GapPulse architecture & requirements guardrails", () => {
  it("contains NO Marketplace item in WorkspaceSidebar navigation", () => {
    const sidebarPath = path.resolve(__dirname, "../components/shared/WorkspaceSidebar.tsx");
    const content = fs.readFileSync(sidebarPath, "utf-8");
    const navMatch = content.match(/const NAV_ITEMS = \[[\s\S]*?\];/);
    expect(navMatch).toBeTruthy();
    expect(navMatch?.[0].toLowerCase()).not.toContain("marketplace");
  });

  it("keeps GapPulse Hub collapsed by default on landing page", () => {
    const landingPath = path.resolve(__dirname, "../app/page.tsx");
    const content = fs.readFileSync(landingPath, "utf-8");
    expect(content).toContain("useState(false)");
    expect(content).toContain("hubExpanded");
  });

  it("does not leak YDC_API_KEY into frontend source files", () => {
    const apiPath = path.resolve(__dirname, "../services/api.ts");
    const content = fs.readFileSync(apiPath, "utf-8");
    expect(content).not.toContain("YDC_API_KEY");
    expect(content).not.toContain("ydc-index.io");
  });
});
