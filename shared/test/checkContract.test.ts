import * as fs from "fs";
import * as path from "path";
import { connect, Response, TransportCreator } from "@xtracfg/core";
import { yamlPathOfCheckMessage } from "../extension/utilities/checkMessages";
import { findLineOfYamlPath, parseYaml } from "../extension/utilities/yaml";

// Runs the installed @xtracfg/core and @xtracfg/native against a fixture store, so an xtracfg
// upgrade that changes check messages or their routing fails here instead of silently dropping
// editor diagnostics.
const native = require("@xtracfg/native");

const store = path.join(__dirname, "data", "checkStore");

// Same behavior as @xtracfg/transport-native, which is ESM only and cannot be loaded here.
const nativeTransport: TransportCreator = () => {
  const listeners: Array<(response: Response) => void> = [];
  const transport = {
    send: async (request: object) => {
      const response = JSON.parse(native.execute(JSON.stringify(request)));
      listeners.forEach((listener) => listener(response));
    },
    listen: async (listener: (response: Response) => void) => {
      listeners.push(listener);
    },
    stop: async () => {
      listeners.length = 0;
    },
  };
  native.subscribe(() => {});
  return async () => transport;
};

// Mirrors Diagnostics.ts: only responses reaching the success handler produce markers.
function checkEntity(relativePath: string): Promise<string[]> {
  const xtracfg = connect(nativeTransport);

  return new Promise((resolve, reject) => {
    xtracfg
      .listen(
        (response) =>
          resolve(
            (response.results ?? [])
              .filter((result) => result.status === "INFO")
              .map((result) => result.message)
          ),
        (error) => reject(new Error(`check routed to the error handler: ${JSON.stringify(error)}`))
      )
      .then(() =>
        xtracfg.send({
          command: "check",
          subcommand: "entities",
          source: store,
          path: relativePath,
          verbose: true,
          debug: true,
        })
      );
  });
}

async function markedLines(relativePath: string): Promise<Map<string, number | null>> {
  const yamlKeys = parseYaml(fs.readFileSync(path.join(store, relativePath), "utf8"));
  const lines = new Map<string, number | null>();

  for (const message of await checkEntity(relativePath)) {
    const yamlPath = yamlPathOfCheckMessage(message);
    if (yamlPath) {
      lines.set(yamlPath, findLineOfYamlPath(yamlKeys, yamlPath));
    }
  }

  return lines;
}

// Lines are 0-based, as in vscode.Position.
describe("xtracfg check contract", () => {
  test("marks an unknown key", async () => {
    const lines = await markedLines("entities/instances/providers/foo.yml");
    expect(lines.get("labell")).toBe(2);
  }, 60_000);

  test("marks a deprecated key", async () => {
    const lines = await markedLines("entities/instances/providers/foo.yml");
    expect(lines.get("connectionInfo.assumeExternalChanges")).toBe(8);
  }, 60_000);

  test("marks an invalid value in a file with errors", async () => {
    const lines = await markedLines("entities/instances/providers/bar.yml");
    expect(lines.get("types.my-type.label")).toBe(11);
  }, 60_000);
});
