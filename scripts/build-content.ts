import fs from "fs";
import path from "path";
import YAML from "yaml";
import matter from "gray-matter";
import { type ContentNode, type Citation, type Era, type ZoomLevel } from "../src/lib/types";

const CONTENT_DIR = path.resolve(__dirname, "../content");
const OUTPUT_DIR = path.resolve(__dirname, "../public/data");

type NodeYaml = {
  id: string;
  title: string;
  start: number;
  end: number;
  parent: string | null;
  era: Era;
  citations: Citation[];
};

function readMeta() {
  const metaPath = path.join(CONTENT_DIR, "_meta.yaml");
  const raw = fs.readFileSync(metaPath, "utf-8");
  return YAML.parse(raw);
}

function findNodeDirs(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    const nodeFile = path.join(full, "_node.yaml");
    if (fs.existsSync(nodeFile)) {
      results.push(full);
    }
    results.push(...findNodeDirs(full));
  }
  return results;
}

function parseNode(nodeDir: string): ContentNode {
  const yamlPath = path.join(nodeDir, "_node.yaml");
  const raw = fs.readFileSync(yamlPath, "utf-8");
  const node: NodeYaml = YAML.parse(raw);

  // Validate required fields
  if (!node.id) throw new Error(`Missing id in ${yamlPath}`);
  if (!node.title) throw new Error(`Missing title in ${yamlPath}`);
  if (node.start === undefined) throw new Error(`Missing start in ${yamlPath}`);
  if (node.end === undefined) throw new Error(`Missing end in ${yamlPath}`);
  if (node.start >= node.end) {
    throw new Error(`start must be < end in ${yamlPath}: ${node.start} >= ${node.end}`);
  }

  // Read zoom level markdown files
  const content: Partial<Record<ZoomLevel, string>> = {};
  for (const z of [0, 1, 2, 3, 4] as ZoomLevel[]) {
    const mdPath = path.join(nodeDir, `z${z}.md`);
    if (fs.existsSync(mdPath)) {
      const rawMd = fs.readFileSync(mdPath, "utf-8");
      const { content: mdContent } = matter(rawMd);
      let processed = mdContent.trim();

      // Validate citation references
      const citationRefs = processed.match(/\[\^([^\]]+)\]/g) || [];
      const knownKeys = new Set((node.citations || []).map((c) => c.key));
      for (const ref of citationRefs) {
        const key = ref.slice(2, -1);
        if (!knownKeys.has(key)) {
          throw new Error(
            `Citation [^${key}] in ${mdPath} not found in ${yamlPath} citations`
          );
        }
      }

      // Convert citation syntax to HTML superscripts
      let citIndex = 0;
      const citMap = new Map<string, number>();
      processed = processed.replace(/\[\^([^\]]+)\]/g, (_, key: string) => {
        if (!citMap.has(key)) {
          citMap.set(key, ++citIndex);
        }
        const cit = (node.citations || []).find((c) => c.key === key);
        const url = cit?.url || "#";
        const num = citMap.get(key)!;
        return `<sup><a href="${url}" target="_blank" rel="noopener" data-cite-key="${key}" aria-label="Citation: ${key}">${num}</a></sup>`;
      });

      // Convert [[Wikipedia Title]] or [[Page|Display Text]] to links
      processed = processed.replace(
        /\[\[([^\]]+)\]\]/g,
        (_, inner: string) => {
          const parts = inner.split("|");
          const page = parts[0].trim();
          const display = (parts[1] || parts[0]).trim();
          const slug = page.replace(/ /g, "_");
          return `<a href="https://en.wikipedia.org/wiki/${slug}" target="_blank" rel="noopener">${display}</a>`;
        }
      );

      // Convert markdown headers to HTML
      processed = processed.replace(/^### (.+)$/gm, '<h4 style="font-size:16px;font-weight:600;margin:24px 0 8px;font-family:\'DM Sans\',sans-serif;color:var(--text-secondary)">$1</h4>');
      processed = processed.replace(/^## (.+)$/gm, '<h3 style="font-size:20px;font-weight:600;margin:32px 0 12px">$1</h3>');

      // Convert **bold** to <strong>
      processed = processed.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

      // Convert paragraphs (double newlines)
      processed = processed
        .split(/\n\n+/)
        .map((p) => {
          p = p.trim();
          if (!p) return "";
          // Don't wrap if already an HTML block element
          if (/^<(h[1-6]|div|blockquote|ul|ol|li|p)[\s>]/i.test(p)) return p;
          return `<p style="margin:0 0 16px">${p}</p>`;
        })
        .filter(Boolean)
        .join("\n");

      content[z] = processed;
    }
  }

  return {
    id: node.id,
    title: node.title,
    start: node.start,
    end: node.end,
    parent: node.parent || null,
    era: node.era || "ancient",
    citations: node.citations || [],
    content,
  };
}

function main() {
  const meta = readMeta();
  const nodeDirs = findNodeDirs(CONTENT_DIR);

  console.log(`Found ${nodeDirs.length} content nodes`);

  const nodes: ContentNode[] = [];
  for (const dir of nodeDirs) {
    try {
      nodes.push(parseNode(dir));
    } catch (err) {
      console.error(`ERROR: ${err}`);
      process.exit(1);
    }
  }

  // Sort by start date
  nodes.sort((a, b) => a.start - b.start);

  // Split into eager (Z0-Z1) and lazy (Z2-Z4) payloads
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // Eager payload: all nodes with Z0-Z1 content only
  const eagerNodes = nodes.map((n) => ({
    ...n,
    content: {
      ...(n.content[0] !== undefined ? { 0: n.content[0] } : {}),
      ...(n.content[1] !== undefined ? { 1: n.content[1] } : {}),
    },
  }));

  const eagerPayload = {
    nodes: eagerNodes,
    meta: {
      title: meta.title,
      timeScale: meta.time_scale,
    },
  };

  const eagerJson = JSON.stringify(eagerPayload);
  const eagerSize = Buffer.byteLength(eagerJson, "utf-8");
  console.log(`Eager payload (Z0-Z1): ${(eagerSize / 1024).toFixed(1)} KB`);

  fs.writeFileSync(path.join(OUTPUT_DIR, "z0-z1.json"), eagerJson);

  // Lazy payloads: per-node Z2-Z4 content
  for (const node of nodes) {
    for (const z of [2, 3, 4] as ZoomLevel[]) {
      if (node.content[z]) {
        const lazyDir = path.join(OUTPUT_DIR, node.era);
        fs.mkdirSync(lazyDir, { recursive: true });
        const lazyPayload = {
          nodeId: node.id,
          zoom: z,
          content: node.content[z],
        };
        fs.writeFileSync(
          path.join(lazyDir, `${node.id}-z${z}.json`),
          JSON.stringify(lazyPayload)
        );
      }
    }
  }

  // Size check
  const totalSize = eagerSize;
  if (totalSize > 1024 * 1024) {
    console.error(`FATAL: Eager payload exceeds 1MB (${(totalSize / 1024).toFixed(0)} KB)`);
    process.exit(1);
  }
  if (totalSize > 500 * 1024) {
    console.warn(`WARNING: Eager payload exceeds 500KB (${(totalSize / 1024).toFixed(0)} KB)`);
  }

  console.log(`Build complete: ${nodes.length} nodes, ${eagerSize} bytes eager`);
}

main();
