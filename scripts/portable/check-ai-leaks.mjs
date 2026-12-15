import fs from "fs";
import path from "path";

const rootDirs = [
  path.join(process.cwd(), "ENTREGABLE_NODRIA"),
  path.join(process.cwd(), "scripts", "portable"),
  path.join(process.cwd(), "lib", "chatbot"),
  path.join(process.cwd(), "docs"),
  path.join(process.cwd(), "components", "storefront", "portable-role-switcher.tsx"),
  path.join(process.cwd(), "app", "api", "portable")
];

const patterns = [
  { name: "ai-vendors", regex: /\b(openai|gemini|claude|chatgpt|anthropic|deepmind|copilot|subagent|antigravity)\b/i },
  { name: "llm", regex: /\bllms?\b/i },
  { name: "prompt", regex: /\bprompt(s|ing)?\b/i },
  { name: "ia-phrases", regex: /\b(sin\s+ia|0%\s+ia|zero\s+ai|no\s+ia|inteligencia\s+artificial)\b/i },
  { name: "IA-standalone", regex: /\bIA\b/ }
];

const textExts = new Set([".txt", ".md", ".json", ".js", ".mjs", ".ts", ".tsx", ".sql", ".bat", ".cmd", ".css", ".html"]);

let matchesCount = 0;

function scanFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!textExts.has(ext)) return;
  const stats = fs.statSync(filePath);
  if (stats.size > 2000000) return;

  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const pat of patterns) {
      if (pat.regex.test(line)) {
        console.log(`[MATCH (${pat.name})] ${filePath}:${idx + 1} -> ${line.trim()}`);
        matchesCount++;
        break;
      }
    }
  });
}

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  const stat = fs.statSync(dir);
  if (stat.isFile()) {
    scanFile(dir);
    return;
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "bin" || entry.name === "data" || entry.name === ".git") continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else {
      scanFile(fullPath);
    }
  }
}

for (const d of rootDirs) {
  walk(d);
}

console.log(`\nTotal matches found: ${matchesCount}`);
