import { join } from "node:path";
import react from "@vitejs/plugin-react";
import ts from "typescript";
import { defineConfig, loadEnv } from "vite";
import { generateGameContracts } from "./ignition-contracts.ts";

const gameRoot = import.meta.dirname;

function checkTypes(contracts: string) {
  const diagnostics: ts.Diagnostic[] = [];
  const config = ts.getParsedCommandLineOfConfigFile(
    join(gameRoot, "tsconfig.json"),
    { paths: { "#game-contracts": [contracts] } },
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (diagnostic) => diagnostics.push(diagnostic) },
  );
  if (config) {
    diagnostics.push(...config.errors, ...ts.getPreEmitDiagnostics(ts.createProgram(config.fileNames, config.options)));
  }
  if (diagnostics.length) {
    throw new Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCanonicalFileName: (filename) => filename,
      getCurrentDirectory: () => gameRoot,
      getNewLine: () => ts.sys.newLine,
    }));
  }
}

export default defineConfig(({ mode, isPreview }) => {
  const contracts = isPreview ? undefined : generateGameContracts(gameRoot, loadEnv(mode, gameRoot));
  return {
    root: gameRoot,
    resolve: { alias: contracts ? [{ find: "#game-contracts", replacement: contracts }] : [] },
    plugins: [
      react(),
      contracts ? { name: "check-game-types", apply: "build", buildStart: () => checkTypes(contracts) } : undefined,
    ],
    server: {
      port: Number(process.env.PORT) || 3000,
      strictPort: true,
    },
    build: {
      outDir: "../dist/game",
      emptyOutDir: true,
    },
  };
});
