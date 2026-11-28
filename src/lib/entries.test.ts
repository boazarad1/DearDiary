import { describe, expect, it } from "vitest";
import { emptyMonth, groupByDay, placeLabel, removeEntry, upsertEntry } from "./entries";
import type { Entry } from "./types";

const e = (id: string, date: string, time: string): Entry => ({
  id, date, time, createdAt: `${date}T${time}:00Z`, updatedAt: `${date}T${time}:00Z`,
  text: id, location: null, media: [], source: "app",
});

describe("month files", () => {
  it("upserts, keeps order and replaces by id", () => {
    let f = emptyMonth("2026-07");
    f = upsertEntry(f, e("b", "2026-07-02", "10:00"));
    f = upsertEntry(f, e("a", "2026-07-01", "09:00"));
    f = upsertEntry(f, { ...e("b", "2026-07-02", "10:00"), text: "edited" });
    expect(f.entries.map((x) => x.id)).toEqual(["a", "b"]);
    expect(f.entries[1].text).toBe("edited");
    expect(removeEntry(f, "a").entries.map((x) => x.id)).toEqual(["b"]);
  });

  it("groups newest day first, entries in time order within the day", () => {
    const days = groupByDay([e("x", "2026-07-01", "18:00"), e("y", "2026-07-03", "08:00"), e("z", "2026-07-01", "07:00")]);
    expect(days.map((d) => d.date)).toEqual(["2026-07-03", "2026-07-01"]);
    expect(days[1].entries.map((x) => x.id)).toEqual(["z", "x"]);
  });
});

describe("placeLabel", () => {
  it("formats US places with the state code", () => {
    expect(placeLabel({ town: "Galena", country_code: "us", "ISO3166-2-lvl4": "US-IL", country: "United States" })).toBe("Galena, IL");
  });
  it("formats other places with the country", () => {
    expect(placeLabel({ city: "Haifa", country_code: "il", country: "Israel" })).toBe("Haifa, Israel");
  });
});
