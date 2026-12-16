import { yamlPathOfCheckMessage } from "../extension/utilities/checkMessages";

// Messages as xtracfg check reports them (4.3.7 format), including the "  - " list prefix.
describe("yamlPathOfCheckMessage", () => {
  test.each([
    ["  - $.labell is unknown for type FeatureProviderSqlData", "labell"],
    [
      "  - $.connectionInfo.assumeExternalChanges: is deprecated and should be upgraded",
      "connectionInfo.assumeExternalChanges",
    ],
    [
      "  - $.types.my-type.label: array found, [string, number, boolean, null] expected",
      "types.my-type.label",
    ],
    ["  - $.api[2].enabled: is redundant and can be removed", "api[2].enabled"],
  ])("reads the path of %j", (message, path) => {
    expect(yamlPathOfCheckMessage(message)).toBe(path);
  });

  // Formats xtracfg 4.4.0 produced before the fix in xtraplatform-cli. None of them carry a
  // usable path, so the editor cannot mark them; the contract test catches this upstream.
  test.each([
    ["  - .labell is unknown for type FeatureProviderSqlData"],
    ["  - /connectionInfo/assumeExternalChanges: is deprecated and should be upgraded"],
    ["  - {0}: is deprecated and should be upgraded"],
    ["  - array found, [string, number, boolean, null] expected"],
    ["  - $.: is deprecated"],
  ])("finds no path in %j", (message) => {
    expect(yamlPathOfCheckMessage(message)).toBeNull();
  });
});
