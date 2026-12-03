import { join } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import ts from "typescript";
import { defineConfig, loadEnv } from "vite";
import { generateGameContracts } from "./game/ignition-contracts.ts";

const gameRoot = join(import.meta.dirname, "game");

function checkTypes(contracts: string) {
  const diagnostics: ts.Diagnostic[] = [];
  const config = ts.getParsedCommandLineOfConfigFile(
    join(gameRoot, "tsconfig.json"),
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (diagnostic) => diagnostics.push(diagnostic) },
  );
  if (config) {
    const options = {
      ...config.options,
      paths: { ...config.options.paths, "#game-contracts": [contracts] },
    };
    diagnostics.push(...config.errors, ...ts.getPreEmitDiagnostics(ts.createProgram(config.fileNames, options)));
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
  const aliases = [{ find: "@", replacement: join(gameRoot, "src") }];
  if (contracts) aliases.push({ find: "#game-contracts", replacement: contracts });
  return {
    root: gameRoot,
    resolve: { alias: aliases },
    plugins: [
      react(),
      tailwindcss(),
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
