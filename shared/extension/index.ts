import { ExtensionContext, TextDocument, window, workspace } from "vscode";

import { registerShowAutoCreate } from "./panels/AutoCreatePanel";
import { registerShowAutoCreateValues } from "./panels/AutoCreateValuesPanel";

import { registerDiagnostics, updateDiagnostics } from "./language/Diagnostics";
import { registerCompletions, updateCompletions } from "./language/Completions";
import { registerValueCompletions, updateValueCompletions } from "./language/ValueCompletions";
import { registerHover, updateHover } from "./language/Hovering";
import { registerCodeActions } from "./language/CodeActions";
import { DEV } from "./utilities/constants";
import { initSchemas } from "./utilities/schemas";
import { parseYaml, hashText } from "./utilities/yaml";
import { Registration, register, DocEvent } from "./utilities/registration";
import { registeTreeViews } from "./trees";
import { TransportCreator } from "@xtracfg/core";

export type Transport = {
  transport: TransportCreator;
  additionalTransportOptions: Record<string, any>;
};

let initialized = false;

export function activate(
  context: ExtensionContext,
  transportCreator: TransportCreator,
  additionalTransportOptions: Record<string, any> = {}
) {
  if (initialized) {
    return;
  }

  if (DEV) {
    console.log(
      "ACTIVATE",
      context.extension.id,
      context.extension.isActive,
      context.extensionMode
    );
  }

  const transport: Transport = { transport: transportCreator, additionalTransportOptions };

  initialized = true;

  initSchemas(transport);

  register(
    context,
    transport,
    registeTreeViews,
    registerShowAutoCreate,
    registerShowAutoCreateValues,
    registerHover,
    registerCompletions,
    registerValueCompletions,
    registerDiagnostics,
    registerDocHandlers,
    registerCodeActions
  );

  onDocUpdate(DocEvent.OPEN, window.activeTextEditor?.document);
}

export function deactivate() {}

const registerDocHandlers: Registration = () => {
  return [
    window.onDidChangeActiveTextEditor((editor) => {
      const document = window.activeTextEditor?.document;
      if (document && editor) {
        onDocUpdate(DocEvent.OPEN, document);
      }
    }),
    workspace.onDidChangeTextDocument((event) => {
      const document = window.activeTextEditor?.document;
      if (document) {
        const activeEditor = window.activeTextEditor;
        if (activeEditor && event.document === activeEditor.document) {
          onDocUpdate(DocEvent.CHANGE, document);
        }
      }
    }),
    workspace.onDidSaveTextDocument((document) => {
      if (document) {
        onDocUpdate(DocEvent.SAVE, document);
      }
    }),
  ];
};

export const onDocUpdate = function (event: DocEvent, document?: TextDocument) {
  if (!document || document.languageId !== "yaml") {
    return;
  }

  const text = document.getText();
  const uri = document.uri.toString();
  const hash = hashText(text);

  if (!hash) {
    return;
  }

  const allYamlKeys = parseYaml(text);
  const logFailure = (error: unknown) => console.error("Document update failed", uri, error);

  // Hover and completions keep state for the active editor only, so a background save must not replace it.
  if (document === window.activeTextEditor?.document) {
    updateHover(event, document, uri, hash, allYamlKeys).catch(logFailure);
    updateCompletions(event, document, uri, hash, allYamlKeys).catch(logFailure);
    updateValueCompletions(event, document, uri, hash, allYamlKeys).catch(logFailure);
  }
  updateDiagnostics(event, document, uri, hash, allYamlKeys).catch(logFailure);
};
