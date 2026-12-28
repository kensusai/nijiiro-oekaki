import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { expect, test } from "vitest";

// Enforces the dependency rules in docs/architecture.md.

const SRC = resolve(import.meta.dirname, "../src");

type Layer = "app" | "features" | "engine" | "platform" | "ui" | "core";

const ALLOWED: Record<Layer, readonly Layer[]> = {
  app: ["app", "features", "engine", "platform", "ui", "core"],
  features: ["features", "engine", "platform", "ui", "core"],
  engine: ["engine", "core"],
  platform: ["platform", "core"],
  ui: ["ui"],
  core: ["core"],
};

/** Packages that only one place may import: package prefix -> allowed directory. */
const PACKAGE_HOMES: ReadonlyArray<readonly [string, string]> = [
  ["three", "engine/stage"],
  ["@capacitor/", "platform"],
];

/** Layers that must stay free of React. */
const REACT_FREE: readonly Layer[] = ["core", "engine", "platform"];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function importsOf(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const pattern = /(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g;
  return [...text.matchAll(pattern)].map((match) => match[1] as string);
}

function parts(file: string): string[] {
  return relative(SRC, file).split(sep);
}

export function violationsIn(files: readonly string[]): string[] {
  const violations: string[] = [];
  for (const file of files) {
    const from = parts(file);
    const layer = from[0] as Layer;
    const isTest = /\.test\.tsx?$/.test(file);
    const here = relative(SRC, file);

    for (const spec of importsOf(file)) {
      if (spec.startsWith(".")) {
        const to = parts(resolve(dirname(file), spec));
        const target = to[0] as Layer;
        if (!ALLOWED[layer]?.includes(target)) {
          violations.push(
            `${here}: ${layer} must not import ${target} (${spec})`,
          );
        }
        if (
          layer === "features" &&
          target === "features" &&
          from[1] !== to[1]
        ) {
          violations.push(
            `${here}: feature ${from[1]} must not import feature ${to[1]}`,
          );
        }
        continue;
      }
      for (const [pkg, home] of PACKAGE_HOMES) {
        const matches =
          spec === pkg || spec.startsWith(pkg.endsWith("/") ? pkg : `${pkg}/`);
        if (matches && !here.split(sep).join("/").startsWith(`${home}/`)) {
          violations.push(
            `${here}: ${spec} may only be imported under src/${home}/`,
          );
        }
      }
      const isReact =
        spec === "react" ||
        spec.startsWith("react/") ||
        spec.startsWith("react-dom");
      if (isReact && REACT_FREE.includes(layer)) {
        violations.push(`${here}: ${layer} must not import React`);
      }
      if (layer === "core" && !isTest) {
        violations.push(`${here}: core must not import packages (${spec})`);
      }
    }
  }
  return violations;
}

test("src follows the dependency rules in docs/architecture.md", () => {
  expect(violationsIn(sourceFiles(SRC))).toEqual([]);
});
