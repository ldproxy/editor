type Handler = (...args: any[]) => any;

const mockState = {
  workspaceFolders: undefined as any,
  commands: {} as Record<string, Handler>,
  panels: [] as any[],
  watchers: [] as any[],
  xtracfg: {
    send: jest.fn(),
    listen: jest.fn(),
    disconnect: jest.fn(),
  },
};

const subscription = () => ({ dispose: jest.fn() });

const createMockPanel = () => {
  const panel: any = {
    onDispose: undefined as Handler | undefined,
    onMessage: undefined as Handler | undefined,
    disposed: false,
    webview: {
      html: "",
      cspSource: "csp",
      asWebviewUri: (uri: any) => uri,
      postMessage: jest.fn(async () => true),
      onDidReceiveMessage: (handler: Handler) => {
        panel.onMessage = handler;
        return subscription();
      },
    },
    onDidDispose: (handler: Handler) => {
      panel.onDispose = handler;
      return subscription();
    },
    reveal: jest.fn(),
    dispose: () => {
      if (!panel.disposed) {
        panel.disposed = true;
        panel.onDispose?.();
      }
    },
  };
  mockState.panels.push(panel);
  return panel;
};

const createMockWatcher = () => {
  const watcher: any = {
    disposed: false,
    createHandlers: [] as Handler[],
    deleteHandlers: [] as Handler[],
    onDidCreate: (handler: Handler) => {
      watcher.createHandlers.push(handler);
      return subscription();
    },
    onDidDelete: (handler: Handler) => {
      watcher.deleteHandlers.push(handler);
      return subscription();
    },
    dispose: () => {
      watcher.disposed = true;
    },
  };
  mockState.watchers.push(watcher);
  return watcher;
};

jest.mock(
  "vscode",
  () => ({
    workspace: {
      get workspaceFolders() {
        return mockState.workspaceFolders;
      },
      createFileSystemWatcher: () => createMockWatcher(),
      fs: { readDirectory: async () => [] },
    },
    window: {
      createWebviewPanel: () => createMockPanel(),
      showInformationMessage: jest.fn(),
      showErrorMessage: jest.fn(),
    },
    commands: {
      registerCommand: (id: string, handler: Handler) => {
        mockState.commands[id] = handler;
        return subscription();
      },
      executeCommand: jest.fn(),
    },
    RelativePattern: class {
      constructor(public base: any, public pattern: string) {}
    },
    Uri: { joinPath: (...parts: any[]) => parts.join("/") },
    ViewColumn: { One: 1 },
  }),
  { virtual: true }
);

jest.mock("@xtracfg/core", () => ({ connect: () => mockState.xtracfg }));

const context: any = { extensionUri: "ext", subscriptions: [] };
const transport: any = { transport: jest.fn(), additionalTransportOptions: {} };

beforeEach(() => {
  jest.resetModules();
  mockState.workspaceFolders = [{ uri: { fsPath: "/ws", path: "/ws" } }];
  mockState.commands = {};
  mockState.panels = [];
  mockState.watchers = [];
  Object.values(mockState.xtracfg).forEach((fn) => fn.mockReset());
});

const xtracfgSuccessHandlers = (): Handler[] =>
  mockState.xtracfg.listen.mock.calls.map((call: any[]) => call[0]);

describe.each([
  ["AutoCreatePanel", "registerShowAutoCreate", "ldproxy-editor.showAutoCreate"],
  ["AutoCreateValuesPanel", "registerShowAutoCreateValues", "ldproxy-editor.showAutoCreateValues"],
])("%s", (moduleName, registerName, commandId) => {
  const load = () => require(`../extension/panels/${moduleName}`);

  const openPanel = () => {
    mockState.commands[commandId]();
    return mockState.panels[mockState.panels.length - 1];
  };

  test("can be imported without a workspace folder", () => {
    mockState.workspaceFolders = undefined;
    expect(load).not.toThrow();
  });

  test("keeps the xtracfg connection open after the panel is closed", () => {
    load()[registerName](context, transport);

    openPanel().dispose();

    expect(mockState.xtracfg.disconnect).not.toHaveBeenCalled();
  });

  test("sends requests from a reopened panel", async () => {
    load()[registerName](context, transport);

    openPanel().dispose();
    const reopened = openPanel();
    await reopened.onMessage({ command: "xtracfg", request: '{"command":"auto"}' });

    expect(mockState.xtracfg.send).toHaveBeenCalledWith({ command: "auto" });
  });

  test("routes xtracfg responses only to the open panel", async () => {
    load()[registerName](context, transport);

    const first = openPanel();
    first.dispose();
    const reopened = openPanel();
    first.webview.postMessage.mockClear();

    await Promise.all(xtracfgSuccessHandlers().map((handler) => handler({ results: [] })));

    expect(first.webview.postMessage).not.toHaveBeenCalled();
    expect(reopened.webview.postMessage).toHaveBeenCalledTimes(1);
    expect(reopened.webview.postMessage).toHaveBeenCalledWith({
      command: "xtracfg",
      response: { results: [] },
    });
  });
});

describe("AutoCreatePanel GeoPackage watchers", () => {
  test("a reopened panel still gets GeoPackage updates", async () => {
    require("../extension/panels/AutoCreatePanel").registerShowAutoCreate(context, transport);
    const open = () => {
      mockState.commands["ldproxy-editor.showAutoCreate"]();
      return mockState.panels[mockState.panels.length - 1];
    };

    open().dispose();
    const reopened = open();

    const liveWatchers = mockState.watchers.filter((watcher) => !watcher.disposed);
    const createHandlers = liveWatchers.flatMap((watcher) => watcher.createHandlers);
    expect(createHandlers.length).toBeGreaterThan(0);

    await Promise.all(createHandlers.map((handler) => handler({ fsPath: "/ws/x.gpkg" })));
    expect(reopened.webview.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ command: "setGeopackages" })
    );
  });
});
