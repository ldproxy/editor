import * as fs from "fs";
import * as path from "path";
import { yamlPathOfCheckMessage } from "../extension/utilities/checkMessages";
import { findLineOfYamlPath, parseYaml } from "../extension/utilities/yaml";

// Runs the installed @xtracfg/native against a fixture store, so an xtracfg upgrade that changes
// the check message format fails here instead of silently dropping editor diagnostics.
const native = require("@xtracfg/native");

const store = path.join(__dirname, "data", "checkStore");
const file = "entities/instances/providers/foo.yml";

type CheckResponse = { results?: Array<{ status: string; message: string }> };

function checkEntity(relativePath: string): CheckResponse {
  native.subscribe(() => {});
  const response = native.execute(
    JSON.stringify({
      command: "check",
      subcommand: "entities",
      source: store,
      path: relativePath,
      verbose: true,
      debug: true,
    })
  );
  return JSON.parse(response);
}

describe("xtracfg check contract", () => {
  let markedLines: Map<string, number | null>;

  beforeAll(() => {
    const document = fs.readFileSync(path.join(store, file), "utf8");
    const yamlKeys = parseYaml(document);
    const infoMessages = (checkEntity(file).results ?? [])
      .filter((result) => result.status === "INFO")
      .map((result) => result.message);

    markedLines = new Map();
    for (const message of infoMessages) {
      const yamlPath = yamlPathOfCheckMessage(message);
      if (yamlPath) {
        markedLines.set(yamlPath, findLineOfYamlPath(yamlKeys, yamlPath));
      }
    }
  }, 60_000);

  // Lines are 0-based, as in vscode.Position.
  test("marks an unknown key", () => {
    expect(markedLines.get("labell")).toBe(2);
  });

  test("marks a deprecated key", () => {
    expect(markedLines.get("connectionInfo.assumeExternalChanges")).toBe(8);
  });
});
