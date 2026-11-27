import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const catalogUrl = new URL('./acceptance.v1.json', import.meta.url);
export const expectedIds = [
  ...Array.from({ length: 8 }, (_, index) => `ARCH-${String(index + 1).padStart(2, '0')}`),
  ...Array.from({ length: 30 }, (_, index) => `D${String(index + 1).padStart(2, '0')}`)
];
const requiredEvidence = ['tested_revision', 'test_command', 'exit_code', 'runner_and_dependency_versions', 'boundary_manifest', 'assertion_report', 'artifact_hashes', 'independent_verifier'];
const boundaryNames = new Set(['real_theia', 'real_filesystem', 'multi_user_browser', 'real_process', 'real_collaboration', 'real_database', 'real_object_storage', 'fault_injection', 'real_git', 'real_runtime', 'real_provider', 'real_authentication', 'real_gateway', 'resource_measurement', 'integrated_product', 'separate_verifier', 'isolated_candidate_runtime']);
const rootKeys = ['$schema', 'schemaVersion', 'catalogVersion', 'product', 'scope', 'executionStatus', 'productScenariosVerified', 'resultPolicy', 'scenarios'];
const scenarioKeys = ['id', 'title', 'kind', 'gate', 'priority', 'executionStatus', 'automationStatus', 'setup', 'actions', 'assertions', 'requiredBoundaries', 'liveRequirements', 'allowedDoubles', 'negativeControls', 'risks', 'requiredEvidence'];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;

export function validateCatalog(catalog) {
  const errors = [];
  const check = (condition, message) => { if (!condition) errors.push(message); };
  const keys = (value, expected, prefix) => {
    for (const key of expected) check(Object.hasOwn(value, key), `${prefix}: missing ${key}`);
    for (const key of Object.keys(value)) check(expected.includes(key), `${prefix}: unexpected ${key}`);
  };
  const strings = (value, prefix, nonempty = false) => {
    check(Array.isArray(value), `${prefix}: must be an array`);
    if (!Array.isArray(value)) return false;
    check(!nonempty || value.length > 0, `${prefix}: must not be empty`);
    check(value.every(text), `${prefix}: every value must be nonempty text`);
    check(new Set(value).size === value.length, `${prefix}: duplicate value`);
    return true;
  };
  if (!object(catalog)) return ['catalog: must be an object'];
  keys(catalog, rootKeys, 'catalog');
  check(catalog.$schema === './acceptance.schema.json', 'catalog: unexpected schema reference');
  check(catalog.schemaVersion === 1, 'catalog: unsupported schemaVersion');
  check(/^\d+\.\d+\.\d+$/.test(catalog.catalogVersion ?? ''), 'catalog: catalogVersion must be semantic version text');
  check(catalog.product === 'Canvas IDE', 'catalog: unexpected product');
  check(catalog.scope === 'specification_only', 'catalog: definitions must remain specification_only');
  check(catalog.executionStatus === 'not_run', 'catalog: definitions cannot claim execution');
  check(Array.isArray(catalog.productScenariosVerified) && catalog.productScenariosVerified.length === 0, 'catalog: definitions verify no product scenarios');
  check(text(catalog.resultPolicy), 'catalog: missing result policy');
  if (!Array.isArray(catalog.scenarios)) return [...errors, 'catalog: scenarios must be an array'];
  const ids = [];
  for (const [index, scenario] of catalog.scenarios.entries()) {
    const prefix = `scenarios[${index}]`;
    if (!object(scenario)) { errors.push(`${prefix}: must be an object`); continue; }
    keys(scenario, scenarioKeys, prefix);
    ids.push(scenario.id);
    check(expectedIds.includes(scenario.id), `${prefix}: unknown scenario ID`);
    check(text(scenario.title), `${prefix}: missing title`);
    check(scenario.kind === (String(scenario.id).startsWith('ARCH-') ? 'architecture' : 'acceptance'), `${prefix}: kind does not match ID`);
    check(/^G\d$/.test(scenario.gate ?? ''), `${prefix}: invalid gate`);
    check(['P0', 'P1', 'P2'].includes(scenario.priority), `${prefix}: invalid priority`);
    check(scenario.executionStatus === 'not_run', `${prefix}: definitions cannot claim execution`);
    check(scenario.automationStatus === 'not_implemented', `${prefix}: scenario automation is not provided by fixture self-tests`);
    for (const key of ['setup', 'actions', 'assertions', 'negativeControls', 'requiredEvidence', 'requiredBoundaries']) strings(scenario[key], `${prefix}.${key}`, true);
    for (const key of ['risks', 'liveRequirements', 'allowedDoubles']) strings(scenario[key], `${prefix}.${key}`);
    if (Array.isArray(scenario.requiredEvidence)) for (const evidence of requiredEvidence) check(scenario.requiredEvidence.includes(evidence), `${prefix}: missing evidence ${evidence}`);
    if (Array.isArray(scenario.requiredBoundaries)) {
      for (const boundary of scenario.requiredBoundaries) check(boundaryNames.has(boundary), `${prefix}: unknown boundary ${boundary}`);
      if (scenario.requiredBoundaries.includes('real_runtime')) check(Array.isArray(scenario.liveRequirements) && scenario.liveRequirements.includes('e2b'), `${prefix}: real_runtime requires live E2B evidence`);
      if (scenario.requiredBoundaries.includes('real_provider')) check(Array.isArray(scenario.liveRequirements) && scenario.liveRequirements.some(value => ['claude', 'codex'].includes(value)), `${prefix}: real_provider requires a live provider`);
    }
    if (Array.isArray(scenario.liveRequirements)) for (const provider of scenario.liveRequirements) check(['e2b', 'claude', 'codex'].includes(provider), `${prefix}: unknown live requirement ${provider}`);
    if (Array.isArray(scenario.risks)) for (const risk of scenario.risks) check(/^R0[1-8]$/.test(risk), `${prefix}: invalid risk ${risk}`);
  }
  check(new Set(ids).size === ids.length, 'catalog: duplicate scenario IDs');
  for (const id of expectedIds) check(ids.includes(id), `catalog: missing ${id}`);
  check(ids.length === expectedIds.length, `catalog: expected ${expectedIds.length} scenario definitions`);
  return errors;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const catalog = JSON.parse(await readFile(catalogUrl, 'utf8'));
    const errors = validateCatalog(catalog);
    process.stdout.write(JSON.stringify({ valid: errors.length === 0, scope: 'catalog_structure_only', scenarioCount: catalog.scenarios?.length ?? 0, productScenariosVerified: [], errors }, null, 2) + '\n');
    process.exitCode = errors.length ? 1 : 0;
  } catch (error) {
    process.stderr.write(`Catalog validation could not run: ${error.message}\n`);
    process.exitCode = 2;
  }
}
