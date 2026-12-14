import { parseYaml, findLineOfYamlPath } from "../extension/utilities/yaml";
import { extractDocRefs, matchesCondition, TOP_LEVEL_REF } from "../extension/utilities/refs";

describe("parseYaml", () => {
  test("returns no keys for a comment-only document", () => {
    expect(parseYaml("# only a comment\n")).toEqual([]);
  });

  test("returns no keys for an empty document", () => {
    expect(parseYaml("")).toEqual([]);
  });

  test("finds keys when the document starts with a comment", () => {
    const keys = parseYaml("# header\nid: foo\nenabled: true\n");
    expect(keys.map((key) => key.path)).toEqual(["id", "enabled"]);
  });
});

describe("matchesCondition", () => {
  const condition = { type: { const: "PROVIDER" } };

  test.each([
    ["a number", { type: 1 }],
    ["a boolean", { type: true }],
    ["null", { type: null }],
    ["a mapping", { type: { nested: "PROVIDER" } }],
  ])("does not throw when the matching key holds %s", (_label, config) => {
    expect(() => matchesCondition(config, condition)).not.toThrow();
  });

  test("still matches string values case-insensitively", () => {
    expect(matchesCondition({ type: "provider" }, condition)).toEqual([
      { allConditionsMet: true, finalPath: "type" },
    ]);
  });

  test("finds a matching string below a non-matching mapping", () => {
    expect(matchesCondition({ type: { type: "PROVIDER" } }, condition)).toEqual([
      { allConditionsMet: true, finalPath: "type.type" },
    ]);
  });
});

describe("extractDocRefs", () => {
  const schema = {
    allOf: [{ if: { properties: { type: { const: "A" } } }, then: { $ref: "#/$defs/RefA" } }],
  };

  test("does not throw while the YAML is half-typed", () => {
    expect(() => extractDocRefs("id: [unclosed\n  - x: : :", schema)).not.toThrow();
  });

  test("keeps the last good result for a document that becomes invalid", () => {
    const good = extractDocRefs("type: A\n", schema, "file:///doc.yml", "hash-good");
    const invalid = extractDocRefs("type: [A\n", schema, "file:///doc.yml", "hash-bad");

    expect(good).toContainEqual({ ref: "RefA", finalPath: "type" });
    expect(invalid).toEqual(good);
  });

  test("falls back to the top-level ref when nothing was parsed yet", () => {
    expect(extractDocRefs("type: [A\n", schema, "file:///new.yml", "h")).toEqual([
      { ref: TOP_LEVEL_REF, finalPath: "" },
    ]);
  });
});

describe("findLineOfYamlPath", () => {
  const keys = parseYaml("id: foo\napi:\n  - buildingBlock: COLLECTIONS\n  - buildingBlock: TILES\n");

  test("returns line 0 for a key on the first line", () => {
    expect(findLineOfYamlPath(keys, "id")).toBe(0);
  });

  test("resolves the array index of an indexed path", () => {
    expect(findLineOfYamlPath(keys, "api[0].buildingBlock")).toBe(2);
    expect(findLineOfYamlPath(keys, "api[1].buildingBlock")).toBe(3);
  });

  test("returns null for an unknown path", () => {
    expect(findLineOfYamlPath(keys, "missing")).toBeNull();
  });
});
