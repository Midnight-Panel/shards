import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const SYSTEM_VARIABLES = new Set(['SERVER_MEMORY', 'SERVER_PORT', 'SERVER_IP', 'STARTUP']);
const VALID_PARSERS = new Set(['properties', 'yaml', 'json', 'ini', 'xml', 'toml']);

function getJsonFiles(dir) {
  let results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['.git', 'node_modules', 'tools'].includes(entry.name)) continue;
      results = results.concat(getJsonFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      if (['index.json', 'package.json', 'package-lock.json'].includes(entry.name)) continue;
      results.push(fullPath);
    }
  }

  return results;
}

function validateShard(filePath) {
  const relPath = path.relative(rootDir, filePath).replace(/\\/g, '/');

  let content;
  try {
    content = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    return { relPath, errors: [`Failed to read file: ${err.message}`], warnings: [] };
  }

  let pkg;
  try {
    pkg = JSON.parse(content);
  } catch (err) {
    return { relPath, errors: [`Invalid JSON: ${err.message}`], warnings: [] };
  }

  return validateShardData(pkg, relPath);
}

export function validateShardData(pkg, relPath = 'fixture.json') {
  const errors = [];
  const warnings = [];

  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
    return { relPath, errors: [`Shard file must contain a JSON object`], warnings };
  }

  if (pkg.formatVersion !== 'midnight_shard_v1') {
    errors.push(`Missing or invalid formatVersion. Expected 'midnight_shard_v1', got '${pkg.formatVersion}'`);
  }

  if (!pkg.collection || typeof pkg.collection !== 'object') {
    errors.push(`Missing 'collection' section`);
  } else {
    if (!pkg.collection.name || typeof pkg.collection.name !== 'string') {
      errors.push(`Missing collection.name`);
    } else if (pkg.collection.name.length > 64) {
      errors.push(`collection.name exceeds 64 characters`);
    }
    if (!pkg.collection.author || typeof pkg.collection.author !== 'string') {
      errors.push(`Missing collection.author`);
    }
  }

  if (!pkg.shard || typeof pkg.shard !== 'object') {
    errors.push(`Missing 'shard' section`);
    return { relPath, errors, warnings };
  }

  const shard = pkg.shard;

  if (!shard.name || typeof shard.name !== 'string') {
    errors.push(`Missing shard.name`);
  } else if (shard.name.length > 64) {
    errors.push(`shard.name exceeds 64 characters`);
  }

  if (!shard.author) errors.push(`Missing shard.author`);
  if (!shard.version) errors.push(`Missing shard.version`);

  if (!shard.defaultDockerImage) {
    errors.push(`Missing shard.defaultDockerImage`);
  } else if (
    shard.dockerImages &&
    typeof shard.dockerImages === 'object' &&
    !Object.values(shard.dockerImages).includes(shard.defaultDockerImage)
  ) {
    errors.push(`shard.defaultDockerImage is not present in shard.dockerImages`);
  }

  if (
    !shard.dockerImages ||
    typeof shard.dockerImages !== 'object' ||
    Array.isArray(shard.dockerImages) ||
    Object.keys(shard.dockerImages).length === 0
  ) {
    errors.push(`shard.dockerImages must be an object with at least one image mapping`);
  } else {
    for (const [label, image] of Object.entries(shard.dockerImages)) {
      if (!label || typeof image !== 'string' || !image.trim()) {
        errors.push(`Invalid Docker image mapping '${label}'`);
      }
    }
  }

  if (!shard.installImage || typeof shard.installImage !== 'string' || !shard.installImage.trim()) {
    errors.push(`Missing shard.installImage`);
  }

  if (!shard.installInterpreter || typeof shard.installInterpreter !== 'string' || !shard.installInterpreter.trim()) {
    errors.push(`Missing shard.installInterpreter`);
  }

  if (!shard.installScript || typeof shard.installScript !== 'string' || !shard.installScript.trim()) {
    errors.push(`Missing shard.installScript`);
  }

  if (!shard.startupCommand || typeof shard.startupCommand !== 'string' || !shard.startupCommand.trim()) {
    errors.push(`Missing shard.startupCommand`);
  }

  // Validate placeholders in every shard command and mapped config value.
  const definedVars = new Set();
  if (Array.isArray(shard.variables)) {
    for (const v of shard.variables) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) {
        errors.push(`A variable entry must be an object`);
        continue;
      }
      if (!v.name || typeof v.name !== 'string') errors.push(`A variable is missing 'name'`);
      if (!v.envVariable || typeof v.envVariable !== 'string') {
        errors.push(`A variable is missing 'envVariable'`);
      } else {
        const envVariable = v.envVariable.toUpperCase();
        if (definedVars.has(envVariable)) {
          errors.push(`Duplicate variable envVariable '${v.envVariable}'`);
        }
        definedVars.add(envVariable);
      }
    }
  } else {
    errors.push(`shard.variables must be an array`);
  }

  const placeholderSources = [
    shard.startupCommand,
    shard.installScript,
    ...(Array.isArray(shard.configFiles)
      ? shard.configFiles.flatMap((configFile) => Object.values(configFile.mappings || {}))
      : [])
  ];

  for (const source of placeholderSources) {
    if (typeof source !== 'string') continue;
    const placeholderRegex = /\{\{([a-zA-Z0-9_-]+)\}\}/g;
    let match;
    while ((match = placeholderRegex.exec(source)) !== null) {
      const varName = match[1].toUpperCase();
      if (!SYSTEM_VARIABLES.has(varName) && !definedVars.has(varName)) {
        errors.push(`Undefined placeholder '{{${match[1]}}}'. Must be in variables or system variables`);
      }
    }
  }

  if (!Array.isArray(shard.configFiles)) {
    errors.push(`shard.configFiles must be an array`);
  } else {
    for (const cf of shard.configFiles) {
      if (!cf || typeof cf !== 'object' || Array.isArray(cf)) {
        errors.push(`Config file entry must be an object`);
        continue;
      }
      if (!cf.path || typeof cf.path !== 'string') errors.push(`Config file entry missing 'path'`);
      if (!cf.parser || typeof cf.parser !== 'string' || !VALID_PARSERS.has(cf.parser.toLowerCase())) {
        errors.push(`Config file '${cf.path}' has unsupported parser '${cf.parser}'`);
      }
      if (!cf.mappings || typeof cf.mappings !== 'object' || Array.isArray(cf.mappings)) {
        errors.push(`Config file '${cf.path}' mappings must be an object`);
      }
    }
  }

  return { relPath, pkg, errors, warnings };
}

function run() {
  console.log('🔍 Scanning for Midnight Shards in repository...');
  const files = getJsonFiles(rootDir);
  console.log(`Found ${files.length} shard files.`);

  let totalErrors = 0;
  let totalWarnings = 0;
  const manifest = [];

  for (const file of files) {
    const res = validateShard(file);
    if (res.errors.length > 0) {
      console.error(`\n❌ [FAIL] ${res.relPath}:`);
      for (const err of res.errors) console.error(`   - ${err}`);
      totalErrors += res.errors.length;
    } else {
      console.log(`✅ [PASS] ${res.relPath} (${res.pkg.collection.name} / ${res.pkg.shard.name})`);
      manifest.push({
        id: path.basename(file, '.json'),
        collection: res.pkg.collection.name,
        name: res.pkg.shard.name,
        description: res.pkg.shard.description || '',
        author: res.pkg.shard.author,
        version: res.pkg.shard.version,
        defaultImage: res.pkg.shard.defaultDockerImage,
        file: res.relPath,
        rawUrl: `https://raw.githubusercontent.com/Midnight-Panel/shards/main/${res.relPath}`
      });
    }

    if (res.warnings.length > 0) {
      for (const warn of res.warnings) console.warn(`   ⚠️  ${warn}`);
      totalWarnings += res.warnings.length;
    }
  }

  if (totalErrors > 0) {
    console.error(`\n💥 Validation completed with ${totalErrors} error(s) and ${totalWarnings} warning(s). Catalog index was not changed.`);
    process.exit(1);
  }

  const indexPath = path.join(rootDir, 'index.json');
  manifest.sort((a, b) => a.collection.localeCompare(b.collection) || a.name.localeCompare(b.name));
  const catalog = {
    schemaVersion: 'midnight_shard_catalog_v1',
    totalShards: manifest.length,
    shards: manifest
  };
  let existingIndex;
  try {
    existingIndex = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  } catch {
    existingIndex = null;
  }

  const existingCatalog = existingIndex && {
    schemaVersion: existingIndex.schemaVersion,
    totalShards: existingIndex.totalShards,
    shards: existingIndex.shards
  };
  if (JSON.stringify(existingCatalog) !== JSON.stringify(catalog)) {
    const indexData = { ...catalog, generatedAt: new Date().toISOString() };
    fs.writeFileSync(indexPath, JSON.stringify(indexData, null, 2) + '\n', 'utf8');
    console.log(`\n📦 Updated catalog index: ${path.relative(rootDir, indexPath)} (${manifest.length} shards)`);
  } else {
    console.log(`\n📦 Catalog index is up to date (${manifest.length} shards).`);
  }

  console.log(`\n🎉 All ${files.length} shard(s) validated successfully!`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  run();
}
