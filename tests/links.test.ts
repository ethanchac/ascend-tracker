import { describe, it, expect } from "vitest";
import { vtl, tracker } from "../src/lib/links";

describe("Link builders", () => {
  describe("vtl.lol", () => {
    it("handles spaces correctly", () => {
      expect(vtl("bling bling girl", "racks")).toBe(
        "https://vtl.lol/id/bling+bling+girl_racks"
      );
    });

    it("handles multiple words with spaces", () => {
      expect(vtl("entropy414 on x", "ttv")).toBe(
        "https://vtl.lol/id/entropy414+on+x_ttv"
      );
    });

    it("handles normal names", () => {
      expect(vtl("kazumo", "iLL")).toBe("https://vtl.lol/id/kazumo_iLL");
    });

    it("handles unicode characters", () => {
      const name = "テスト";
      const tag = "test";
      const result = vtl(name, tag);
      expect(result).toContain("vtl.lol/id/");
      expect(result).toContain("_test");
      expect(result).toContain(encodeURIComponent(name).replace(/%20/g, "+"));
    });
  });

  describe("tracker.gg", () => {
    it("encodes spaces with %20", () => {
      expect(tracker("bling bling girl", "racks")).toBe(
        "https://tracker.gg/valorant/profile/riot/bling%20bling%20girl%23racks/overview"
      );
    });

    it("encodes hash correctly", () => {
      expect(tracker("entropy414 on x", "ttv")).toBe(
        "https://tracker.gg/valorant/profile/riot/entropy414%20on%20x%23ttv/overview"
      );
    });

    it("handles normal names", () => {
      expect(tracker("kazumo", "iLL")).toBe(
        "https://tracker.gg/valorant/profile/riot/kazumo%23iLL/overview"
      );
    });

    it("handles unicode characters", () => {
      const name = "テスト";
      const tag = "test";
      const result = tracker(name, tag);
      expect(result).toContain("tracker.gg/valorant/profile/riot/");
      expect(result).toContain("/overview");
      expect(result).toContain(encodeURIComponent(`${name}#${tag}`));
    });
  });
});
