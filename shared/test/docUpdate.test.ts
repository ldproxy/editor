const mockWindow: { activeTextEditor?: { document: any } } = {};

jest.mock("vscode", () => ({ window: mockWindow, workspace: {} }), { virtual: true });

const resolved = () => jest.fn(() => Promise.resolve());
const mockUpdates = {
  hover: resolved(),
  completions: resolved(),
  valueCompletions: resolved(),
  diagnostics: resolved(),
};

jest.mock("../extension/language/Hovering", () => ({ updateHover: mockUpdates.hover }));
jest.mock("../extension/language/Completions", () => ({
  updateCompletions: mockUpdates.completions,
}));
jest.mock("../extension/language/ValueCompletions", () => ({
  updateValueCompletions: mockUpdates.valueCompletions,
}));
jest.mock("../extension/language/Diagnostics", () => ({
  updateDiagnostics: mockUpdates.diagnostics,
}));
jest.mock("../extension/language/CodeActions", () => ({}));
jest.mock("../extension/panels/AutoCreatePanel", () => ({}));
jest.mock("../extension/panels/AutoCreateValuesPanel", () => ({}));
jest.mock("../extension/trees", () => ({}));
jest.mock("../extension/utilities/schemas", () => ({}));

import { onDocUpdate } from "../extension/index";
import { DocEvent } from "../extension/utilities/registration";

const doc = (languageId: string, text = "id: foo\n") => ({
  languageId,
  uri: { toString: () => `file:///${languageId}-${Math.random()}` },
  getText: () => text,
});

beforeEach(() => {
  Object.values(mockUpdates).forEach((update) => update.mockClear());
  mockWindow.activeTextEditor = undefined;
});

test("ignores documents that are not YAML", () => {
  const typescript = doc("typescript");
  mockWindow.activeTextEditor = { document: typescript };

  onDocUpdate(DocEvent.OPEN, typescript as any);

  Object.values(mockUpdates).forEach((update) => expect(update).not.toHaveBeenCalled());
});

test("updates every provider for the active YAML document", () => {
  const active = doc("yaml");
  mockWindow.activeTextEditor = { document: active };

  onDocUpdate(DocEvent.SAVE, active as any);

  Object.values(mockUpdates).forEach((update) => expect(update).toHaveBeenCalledTimes(1));
});

test("a background save only refreshes diagnostics", () => {
  mockWindow.activeTextEditor = { document: doc("yaml") };

  onDocUpdate(DocEvent.SAVE, doc("yaml") as any);

  expect(mockUpdates.diagnostics).toHaveBeenCalledTimes(1);
  expect(mockUpdates.hover).not.toHaveBeenCalled();
  expect(mockUpdates.completions).not.toHaveBeenCalled();
  expect(mockUpdates.valueCompletions).not.toHaveBeenCalled();
});

test("does not throw for a comment-only YAML document", () => {
  const commentOnly = doc("yaml", "# nothing here yet\n");
  mockWindow.activeTextEditor = { document: commentOnly };

  expect(() => onDocUpdate(DocEvent.OPEN, commentOnly as any)).not.toThrow();
});
