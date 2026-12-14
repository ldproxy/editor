import * as vscode from "vscode";
import { connect, TransportCreator, Xtracfg } from "@xtracfg/core";
import { getRelativeFilePath, getWorkspacePath } from "../utilities/paths";
import { DEV } from "../utilities/constants";
import { DocEvent, DocUpdate, Registration } from "../utilities/registration";
import { type Transport } from "..";
import { findLineOfYamlPath } from "../utilities/yaml";

let xtracfg: Xtracfg;

const diagnosticsResults: {
  [key: string]: {
    result: Promise<string[]>;
    resolve: (result: string[]) => void;
    reject: (reason: string) => void;
  };
} = {};

const collection = vscode.languages.createDiagnosticCollection("ldproxy-editor");

export const registerDiagnostics: Registration = (
  context,
  { transport, additionalTransportOptions }: Transport
) => {
  xtracfg = connect(transport, { specific: additionalTransportOptions, debug: DEV });

  xtracfg.listen(
    (response) => {
      if (DEV) {
        console.log("RESP", response);
      }
      if (response.results && response.details && response.details.path) {
        if (Object.hasOwn(diagnosticsResults, response.details.path)) {
          const results = response.results
            .filter((result) => result.status === "INFO")
            .map((result) => {
              const match = result.message;

              return match ? match : "";
            });
          if (DEV) {
            console.log("DIAGNOSTICS", results);
          }
          diagnosticsResults[response.details.path].resolve(results);
          delete diagnosticsResults[response.details.path];
        }
      }
    },
    (error) => {
      console.error("ERR", error);
    }
  );

  return [];
};

const requestDiagnostics = async (path: string): Promise<string[]> => {
  if (!path) {
    return Promise.resolve([]);
  }

  const previous = diagnosticsResults[path];
  const results: any = {};
  results.result = new Promise((resolve, reject) => {
    results.resolve = resolve;
    results.reject = reject;
  });
  // Responses are matched by path only, so an outstanding request gets the newer answer.
  if (previous) {
    results.result.then(previous.resolve, previous.reject);
  }

  diagnosticsResults[path] = results;

  xtracfg.send({
    command: "check",
    subcommand: "entities",
    source: getWorkspacePath(),
    path: path,
    verbose: true,
    debug: true,
  });

  return diagnosticsResults[path].result;
};

export const updateDiagnostics: DocUpdate = async function (
  event,
  document,
  docUri,
  docHash,
  newAllYamlKeys
) {
  if (event !== DocEvent.OPEN && event !== DocEvent.SAVE) {
    return;
  }

  if (DEV) {
    console.log("yamlKeysDiagnosticUpdateDiagnostics", newAllYamlKeys);
  }

  const diagnostics: vscode.Diagnostic[] = [];
  const path = getRelativeFilePath(document.uri);

  if (!path) {
    return;
  }

  const results = await requestDiagnostics(path);

  results.forEach((info) => {
    const infoText = info.match(/\$.\S*/);
    if (DEV) {
      console.log("infoText", info, infoText);
    }
    let infoWord = infoText ? infoText[0].trim() : "";

    if (infoWord.startsWith("$.")) {
      infoWord = infoWord.substring(2);
    }
    if (infoWord.endsWith(":")) {
      infoWord = infoWord.slice(0, -1);
    }

    try {
      const keys = infoWord.split(".");
      const lastKey: string = keys[keys.length - 1];
      let lastKeyIndex: number | undefined;

      const lineOfPath = findLineOfYamlPath(newAllYamlKeys, infoWord);
      if (DEV) {
        console.log("lineOfPath", infoWord, lineOfPath);
      }
      if (lineOfPath !== null) {
        const lineText = document.lineAt(lineOfPath).text;
        if (DEV) {
          console.log("lineText", lineText);
        }
        if (lineText.includes(lastKey)) {
          const keyIndex = lineText.indexOf(lastKey);
          const lineTextIndex = document.offsetAt(new vscode.Position(lineOfPath, 0));

          lastKeyIndex = lineTextIndex + keyIndex;
        }

        const startPosition = document.positionAt(lastKeyIndex ? lastKeyIndex : 0);
        const endPosition = document.positionAt(lastKeyIndex ? lastKeyIndex + lastKey.length : 0);

        if (lastKeyIndex !== -1) {
          const diagnostic = new vscode.Diagnostic(
            new vscode.Range(startPosition, endPosition),
            `${info}`,
            vscode.DiagnosticSeverity.Warning
          );

          diagnostics.push(diagnostic);
        }
      } else {
        console.error(`Key "${lastKey}" not found in path "${infoWord}"`);
      }
    } catch (e) {
      console.error("Error parsing YAML:", e);
    }
  });

  collection.set(document.uri, diagnostics);
};
