import fs from "fs";
import path from "path";
import YAML from "yaml";
import matter from "gray-matter";
import { type Era, type ZoomLevel } from "../src/lib/types";

const CONTENT_DIR = path.resolve(__dirname, "../content");

const VALID_ERAS: Era[] = ["geological", "ancient", "colonial"];
const VALID_ZOOMS: ZoomLevel[] = [0, 1, 2, 3, 4];

type ValidationError = {
  file: string;
  message: string;
};

const errors: ValidationError[] = [];
const warnings: string[] = [];

function addError(file: string, message: string) {
  errors.push({ file, message });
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

function validateNode(nodeDir: string) {
  const yamlPath = path.join(nodeDir, "_node.yaml");
  const raw = fs.readFileSync(yamlPath, "utf-8");
  let node: Record<string, unknown>;

  try {
    node = YAML.parse(raw);
  } catch (e) {
    addError(yamlPath, `Invalid YAML: ${e}`);
    return;
  }

  // Required fields
  if (!node.id) addError(yamlPath, "Missing required field: id");
  if (!node.title) addError(yamlPath, "Missing required field: title");
  if (node.start === undefined) addError(yamlPath, "Missing required field: start");
  if (node.end === undefined) addError(yamlPath, "Missing required field: end");

  // Type checks
  if (typeof node.start === "number" && typeof node.end === "number") {
    if (node.start >= node.end) {
      addError(yamlPath, `start (${node.start}) must be < end (${node.end})`);
    }
  }

  // Era validation
  if (node.era && !VALID_ERAS.includes(node.era as Era)) {
    addError(yamlPath, `Invalid era "${node.era}". Must be one of: ${VALID_ERAS.join(", ")}`);
  }

  // Citations validation
  const citations = (node.citations || []) as Array<Record<string, string>>;
  const citationKeys = new Set<string>();
  for (const cit of citations) {
    if (!cit.key) addError(yamlPath, "Citation missing key");
    if (!cit.url) addError(yamlPath, `Citation "${cit.key}" missing url`);
    if (!cit.type) addError(yamlPath, `Citation "${cit.key}" missing type`);
    if (cit.key) citationKeys.add(cit.key);
  }

  // Check for duplicate citation keys
  if (citationKeys.size !== citations.length) {
    addError(yamlPath, "Duplicate citation keys found");
  }

  // Validate zoom level files
  let hasContent = false;
  for (const z of VALID_ZOOMS) {
    const mdPath = path.join(nodeDir, `z${z}.md`);
    if (!fs.existsSync(mdPath)) continue;
    hasContent = true;

    const rawMd = fs.readFileSync(mdPath, "utf-8");
    const { content: mdContent } = matter(rawMd);

    // Check citation references
    const citationRefs = mdContent.match(/\[\^([^\]]+)\]/g) || [];
    for (const ref of citationRefs) {
      const key = ref.slice(2, -1);
      if (!citationKeys.has(key)) {
        addError(mdPath, `Citation [^${key}] not found in _node.yaml citations`);
      }
    }

    // Check for empty content
    if (mdContent.trim().length === 0) {
      addError(mdPath, "Empty content file");
    }
  }

  if (!hasContent) {
    warnings.push(`${yamlPath}: No zoom level content files found`);
  }

  // Check that z0 exists if any content exists
  if (hasContent && !fs.existsSync(path.join(nodeDir, "z0.md"))) {
    warnings.push(`${nodeDir}: Has content but missing z0.md (lowest zoom level)`);
  }
}

function validateMeta() {
  const metaPath = path.join(CONTENT_DIR, "_meta.yaml");
  if (!fs.existsSync(metaPath)) {
    addError(metaPath, "Missing _meta.yaml");
    return;
  }

  const raw = fs.readFileSync(metaPath, "utf-8");
  let meta: Record<string, unknown>;
  try {
    meta = YAML.parse(raw);
  } catch (e) {
    addError(metaPath, `Invalid YAML: ${e}`);
    return;
  }

  if (!meta.title) addError(metaPath, "Missing title");
  if (!meta.time_scale) addError(metaPath, "Missing time_scale");

  const timeScale = meta.time_scale as Array<Record<string, unknown>>;
  if (Array.isArray(timeScale)) {
    let totalWeight = 0;
    for (const segment of timeScale) {
      if (!segment.range) addError(metaPath, "time_scale segment missing range");
      if (segment.weight === undefined) addError(metaPath, "time_scale segment missing weight");
      totalWeight += (segment.weight as number) || 0;
    }
    if (Math.abs(totalWeight - 1.0) > 0.001) {
      addError(metaPath, `time_scale weights sum to ${totalWeight}, expected 1.0`);
    }
  }
}

function main() {
  console.log("Validating content...\n");

  validateMeta();

  const nodeDirs = findNodeDirs(CONTENT_DIR);
  console.log(`Found ${nodeDirs.length} content nodes\n`);

  const nodeIds = new Set<string>();
  for (const dir of nodeDirs) {
    validateNode(dir);
    const yamlPath = path.join(dir, "_node.yaml");
    try {
      const node = YAML.parse(fs.readFileSync(yamlPath, "utf-8"));
      if (node.id) {
        if (nodeIds.has(node.id)) {
          addError(yamlPath, `Duplicate node id: ${node.id}`);
        }
        nodeIds.add(node.id);
      }
    } catch {
      // Already reported
    }
  }

  // Report
  if (warnings.length > 0) {
    console.log("WARNINGS:");
    for (const w of warnings) {
      console.log(`  ⚠ ${w}`);
    }
    console.log();
  }

  if (errors.length > 0) {
    console.log("ERRORS:");
    for (const e of errors) {
      console.log(`  ✗ ${e.file}: ${e.message}`);
    }
    console.log(`\n${errors.length} error(s) found.`);
    process.exit(1);
  }

  console.log(`✓ All ${nodeDirs.length} nodes valid. No errors.`);
}

main();
