/**
 * For a detailed explanation regarding each configuration property, visit:
 * https://jestjs.io/docs/configuration
 */

/** @type {import('jest').Config} */
const config = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/shared/test"],
  transform: {
    "^.+\\.tsx?$": "ts-jest",
    // @xtracfg/core ships as ESM only
    "/node_modules/@xtracfg/core/.+\\.js$": "<rootDir>/jest.esm-to-cjs.cjs",
  },
  testMatch: ["**/?(*.)+(spec|test).[tj]s?(x)"],
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json", "node"],
  transformIgnorePatterns: ["<rootDir>/node_modules/(?!@xtracfg/core/)"],
  coverageProvider: "v8",
  moduleNameMapper: {
    "^vscode$": "<rootDir>/__mocks__/vscode.js",
  },
};

export default config;
