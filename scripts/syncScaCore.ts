/**
 * Copy SCA core into the edge function bundle and add Deno import suffixes.
 * Reads lib/sca. Writes supabase/functions/_shared/sca. Do not edit the output by hand.
 * Tests stay out. Local modules the core imports (fieldInput, suggestions, i18n, vendor) are copied too,
 * because Deno cannot load core without them.
 */
type Fs = {
  rmSync: (path: string, opts: { recursive: boolean; force: boolean }) => void;
  readdirSync: (path: string, opts: { withFileTypes: true }) => Array<{ name: string; isDirectory: () => boolean }>;
  readFileSync: (path: string, enc: "utf8") => string;
  writeFileSync: (path: string, data: string) => void;
  mkdirSync: (path: string, opts: { recursive: boolean }) => void;
  existsSync: (path: string) => boolean;
  statSync: (path: string) => { isFile: () => boolean };
};

type PathMod = {
  join: (...parts: string[]) => string;
  resolve: (...parts: string[]) => string;
  dirname: (file: string) => string;
  relative: (from: string, to: string) => string;
  sep: string;
};

function builtin<T>(id: string): T {
  const nodeProcess = process as typeof process & { getBuiltinModule?: (name: string) => T };
  const mod = nodeProcess.getBuiltinModule?.(id);
  if (!mod) throw new Error(`${id} is not available`);
  return mod;
}

const fs = builtin<Fs>("node:fs");
const path = builtin<PathMod>("node:path");

const root = process.cwd();
const sourceRoot = path.join(root, "lib", "sca");
const destRoot = path.join(root, "supabase", "functions", "_shared", "sca");
const ZOD = "npm:zod@4.4.3";

function isTest(file: string): boolean {
  return file.endsWith(".test.ts");
}

function rewrite(code: string): string {
  const withZod = code.replaceAll('from "zod"', `from "${ZOD}"`).replaceAll("from 'zod'", `from '${ZOD}'`);
  return withZod.replace(
    /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(["'])(\.[^"']+)(["'])/g,
    (full, lead: string, open: string, spec: string, close: string) => {
      if (/\.(?:tsx?|jsx?|json|mjs|cjs)$/.test(spec)) return full;
      return `${lead}${open}${spec}.ts${close}`;
    },
  );
}

function relativeImports(code: string): string[] {
  const specs: string[] = [];
  const re = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)["'](\.[^"']+)["']/g;
  for (const match of code.matchAll(re)) {
    const spec = match[1];
    if (spec) specs.push(spec.replace(/\.tsx?$/, ""));
  }
  return specs;
}

function resolveImport(fromFile: string, spec: string): string {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [base + ".ts", path.join(base, "index.ts")];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`sync:core không thấy import ${spec} từ ${path.relative(root, fromFile)}`);
}

function collect(): string[] {
  const seeds: string[] = [];
  const coreDir = path.join(sourceRoot, "core");
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".ts") && !isTest(entry.name)) seeds.push(full);
    }
  };
  walk(coreDir);
  seeds.push(
    path.join(sourceRoot, "types.ts"),
    path.join(sourceRoot, "constants.ts"),
    path.join(sourceRoot, "vendor", "toolCatalog.ts"),
    path.join(sourceRoot, "vendor", "geminiSearch.ts"),
  );

  const seen = new Set<string>();
  const queue = [...seeds];
  while (queue.length > 0) {
    const file = queue.pop();
    if (!file || seen.has(file)) continue;
    if (isTest(file)) throw new Error(`sync:core không chép file test: ${path.relative(root, file)}`);
    if (!file.startsWith(sourceRoot + path.sep) && file !== sourceRoot) {
      throw new Error(`sync:core import nằm ngoài lib/sca: ${file}`);
    }
    seen.add(file);
    const code = fs.readFileSync(file, "utf8");
    for (const spec of relativeImports(code)) {
      queue.push(resolveImport(file, spec));
    }
  }
  return [...seen];
}

function main(): void {
  const files = collect();
  fs.rmSync(destRoot, { recursive: true, force: true });
  for (const file of files) {
    const rel = path.relative(sourceRoot, file);
    const dest = path.join(destRoot, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const code = rewrite(fs.readFileSync(file, "utf8"));
    if (/\bfrom\s+["']zod["']/.test(code)) {
      throw new Error(`sync:core còn import zod trần trong ${rel}`);
    }
    fs.writeFileSync(dest, code);
  }
  process.stdout.write(`sync:core wrote ${files.length} files to supabase/functions/_shared/sca\n`);
}

main();
