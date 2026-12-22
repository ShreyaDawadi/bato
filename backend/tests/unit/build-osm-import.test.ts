/** The pieces of the OpenStreetMap builder that do not need a download. */
import { describe, expect, it } from "vitest";
import { cleanName, nameKey, orderStops, passes, routeLine } from "../../src/db/buildOsmImport.js";

const at = (x: number, y = 0) => ({ x, y });

describe("cleanName", () => {
  it.each([
    ["Anamnagar Bus Stop", "Anamnagar"],
    ["banepa bus station", "Banepa"],
    ["गौशाला", "Gaushala"],
    ["Gaushala Chok गौशाला चोक ६६७", "Gaushala Chok"],
    ["Ciy Center Stop", "City Center"],
    ["Purano Bus Park", "Purano Bus Park"],
    ["B & B Hospital/KCM Stop", "B & B Hospital/KCM"],
  ])("%s is %s", (name, clean) => expect(cleanName(name)).toBe(clean));

  it("joins spellings of one name", () => {
    expect(nameKey("Naya Baneshwor")).toBe(nameKey("naya baneswor"));
    expect(nameKey("Kalanki")).not.toBe(nameKey("Kalimati"));
  });
});

describe("routeLine", () => {
  const position = (node: number) => at(node * 100);

  it("turns each way to continue the line, whatever way round the map has it", () => {
    expect(routeLine([[2, 1], [2, 3], [5, 4, 3]], position).map(({ x }) => x)).toEqual([100, 200, 300, 400, 500]);
  });

  it("leaves out roundabouts", () => {
    expect(routeLine([[1, 2], [2, 9, 8, 2], [2, 3]], position).map(({ x }) => x)).toEqual([100, 200, 300]);
  });
});

describe("orderStops", () => {
  const road = [at(0), at(1000)];

  it("finds every stretch of road a stop is near", () => {
    const back = [at(0), at(1000), at(1000, 10), at(0, 10)];
    expect(passes(back, at(300, 5), 20).map(({ along }) => Math.round(along))).toEqual([300, 1710]);
  });

  it("orders stops by the road, not by the map's list, and adds stops beside it", () => {
    const stop = (ref: string, x: number, y = 0) => ({ ref, points: [at(x, y)] });
    const { order, offRoad } = orderStops(
      road,
      [stop("end", 950, 100), stop("start", 50), stop("far", 500, 400)],
      [stop("middle", 500, 10), stop("aside", 600, 80), stop("start", 50)],
    );
    expect(order).toEqual(["start", "middle", "end"]);
    expect(offRoad).toEqual(["far"]);
  });
});
