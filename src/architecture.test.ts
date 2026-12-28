import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MAX_CATEGORY_NAME_LENGTH,
  MAX_CODEINE_PLAN_NOTE_LENGTH,
  MAX_FREQUENCY_LENGTH,
  MAX_HABIT_NAME_LENGTH,
  MAX_HABIT_NOTE_LENGTH,
  MAX_INTAKE_NOTE_LENGTH,
  MAX_JOURNAL_HTML_LENGTH,
  MAX_JOURNAL_PLAIN_TEXT_LENGTH,
  MAX_JOURNAL_TEMPLATE_ID_LENGTH,
  MAX_MEDICATION_NAME_LENGTH,
  MAX_MIGRAINE_NOTE_LENGTH,
  MAX_MOOD_NOTE_LENGTH,
  MAX_SHIELDS,
  MAX_STRENGTH_LABEL_LENGTH,
  MAX_STRESS_NOTE_LENGTH,
  MAX_TABLETS_PER_INTAKE,
} from './domain/habits';
import { REALTIME_TABLES } from './storage/cloudRepository';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname.replace(/^\/@fs/, ''));

function walk(dir: string, exts: readonly string[]): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full, exts));
    } else if (exts.some((ext) => full.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('repository architectural invariants', () => {
  it('does not add public/_redirects (conflicts with Cloudflare Workers Static Assets SPA routing)', () => {
    expect(fs.existsSync(path.join(ROOT, 'public/_redirects'))).toBe(false);
  });

  it('keeps required HTTP security headers in public/_headers', () => {
    const headers = readRepoFile('public/_headers');
    for (const required of [
      'Content-Security-Policy:',
      'Strict-Transport-Security:',
      'X-Content-Type-Options: nosniff',
      'X-Frame-Options: DENY',
      'Referrer-Policy:',
      'Permissions-Policy:',
    ]) {
      expect(headers, `Missing ${required} in public/_headers`).toContain(required);
    }
  });

  it('keeps PKCE OAuth flow enabled in supabaseClient.ts', () => {
    const client = readRepoFile('src/storage/supabaseClient.ts');
    expect(client).toContain("flowType: 'pkce'");
  });

  it('keeps Supabase Auth single-user (signups and email provider disabled)', () => {
    const config = readRepoFile('supabase/config.jsonc');
    expect(config).toMatch(/"enable_signup"\s*:\s*false/);
    expect(config).toMatch(/"email"\s*:\s*\{[\s\S]*?"enabled"\s*:\s*false/);
  });

  it('exposes only approved client environment variables via import.meta.env', () => {
    const allowed = new Set(['MODE', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']);
    const files = walk(path.join(ROOT, 'src'), ['.ts', '.tsx']);
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const match of content.matchAll(/import\.meta\.env\.([A-Z0-9_]+)/g)) {
        if (!allowed.has(match[1])) {
          violations.push(`${path.relative(ROOT, file)}: import.meta.env.${match[1]}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('keeps CSS custom properties defined in tokens.css with no hard-coded hex colors or ad-hoc font sizes', () => {
    const tokens = readRepoFile('src/styles/tokens.css');
    const definedVars = new Set(Array.from(tokens.matchAll(/(--[a-z0-9-]+)\s*:/gi), (m) => m[1]));
    const cssFiles = walk(path.join(ROOT, 'src'), ['.css']).filter(
      (f) => path.relative(ROOT, f) !== 'src/styles/tokens.css'
    );

    const undefinedVars: string[] = [];
    const hexColors: string[] = [];
    const fontSizes: string[] = [];

    for (const file of cssFiles) {
      const rel = path.relative(ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      for (const match of content.matchAll(/var\((--[a-z0-9-]+)/gi)) {
        if (!definedVars.has(match[1])) {
          undefinedVars.push(`${rel}: ${match[1]}`);
        }
      }
      for (const match of content.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
        hexColors.push(`${rel}: ${match[0]}`);
      }
      // Allow mobile 1rem input zoom-prevention rule in global.css
      if (rel !== 'src/styles/global.css') {
        for (const match of content.matchAll(/font-size:\s*[0-9.]+(?:px|rem|em)/gi)) {
          fontSizes.push(`${rel}: ${match[0]}`);
        }
      }
    }

    expect(undefinedVars).toEqual([]);
    expect(hexColors).toEqual([]);
    expect(fontSizes).toEqual([]);
  });

  it('keeps canonical domain helpers deduplicated and all domain modules re-exported via habits.ts', () => {
    const files = walk(path.join(ROOT, 'src'), ['.ts', '.tsx']);
    const canonical: Record<string, string> = {
      isRecord: 'src/domain/guards.ts',
      isValidIsoTimestamp: 'src/domain/guards.ts',
      extractDateFromKey: 'src/domain/dates.ts',
    };

    const duplicates: string[] = [];
    for (const file of files) {
      const rel = path.relative(ROOT, file);
      const content = fs.readFileSync(file, 'utf8');
      for (const [fnName, owner] of Object.entries(canonical)) {
        if (rel === owner) continue;
        if (new RegExp(`\\bfunction\\s+${fnName}\\b`).test(content)) {
          duplicates.push(`${rel}: function ${fnName}`);
        }
      }
    }
    expect(duplicates).toEqual([]);

    const barrel = readRepoFile('src/domain/habits.ts');
    const domainModules = fs
      .readdirSync(path.join(ROOT, 'src/domain'))
      .filter(
        (name: string) => name.endsWith('.ts') && !name.endsWith('.test.ts') && name !== 'habits.ts'
      )
      .map((name: string) => name.replace(/\.ts$/, ''));

    const missingExports = domainModules.filter(
      (mod: string) => !barrel.includes(`export * from './${mod}'`)
    );
    expect(missingExports).toEqual([]);
  });

  it('validates openspec/config.yaml structure and prevents unquoted colon mapping bugs', () => {
    const content = readRepoFile('openspec/config.yaml');
    expect(content).toMatch(/^schema:\s*spec-driven\s*$/m);

    const allowedTopKeys = new Set([
      'schema',
      'context',
      'operations',
      'rules',
      'lifecycle',
      'references',
      'store',
      'githubCopilot',
      'skillsScope',
    ]);
    const allowedOperations = new Set(['apply', 'archive']);
    const allowedRules = new Set(['proposal', 'specs', 'design', 'tasks']);

    const lines = content.split('\n');
    const errors: string[] = [];
    let currentTopKey: string | null = null;
    let inBlockScalar = false;
    let blockIndent = 0;
    let inListScalar = false;
    let listItemIndent = 0;
    let listItemQuoted = false;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const indent = line.match(/^ */)?.[0].length ?? 0;

      if (inBlockScalar) {
        if (indent > blockIndent) continue;
        inBlockScalar = false;
      }

      if (indent === 0) {
        inListScalar = false;
        const topMatch = trimmed.match(/^([a-zA-Z0-9_-]+):/);
        if (!topMatch) {
          errors.push(`line ${i + 1}: unexpected top-level line: ${trimmed}`);
          continue;
        }
        currentTopKey = topMatch[1];
        if (!allowedTopKeys.has(currentTopKey)) {
          errors.push(`line ${i + 1}: unsupported top-level key "${currentTopKey}"`);
        }
        if (/^[a-zA-Z0-9_-]+:\s*[|>][-+]?\s*$/.test(trimmed)) {
          inBlockScalar = true;
          blockIndent = 0;
        }
        continue;
      }

      if (indent === 2 && (currentTopKey === 'operations' || currentTopKey === 'rules')) {
        inListScalar = false;
        const subMatch = trimmed.match(/^([a-zA-Z0-9_-]+):/);
        if (subMatch) {
          const subKey = subMatch[1];
          if (currentTopKey === 'operations' && !allowedOperations.has(subKey)) {
            errors.push(`line ${i + 1}: unsupported operations key "${subKey}"`);
          }
          if (currentTopKey === 'rules' && !allowedRules.has(subKey)) {
            errors.push(`line ${i + 1}: unsupported rules key "${subKey}"`);
          }
        }
        continue;
      }

      const listMatch = line.match(/^( *)-\s+(.*)$/);
      if (listMatch) {
        listItemIndent = listMatch[1].length;
        const rawRest = line.slice(listMatch[1].length + 2);
        const rest = rawRest.trim();
        if (/^[|>][-+]?$/.test(rest)) {
          inBlockScalar = true;
          blockIndent = listItemIndent;
          inListScalar = false;
          continue;
        }
        inListScalar = true;
        listItemQuoted =
          (rest.startsWith('"') && rest.endsWith('"')) ||
          (rest.startsWith("'") && rest.endsWith("'"));
        if (!listItemQuoted && /:(?:\s|$)/.test(rawRest)) {
          errors.push(
            `line ${i + 1}: unquoted YAML list item contains ": " or trailing ":" (parsed as mapping): ${trimmed}`
          );
        }
        continue;
      }

      if (inListScalar && indent > listItemIndent) {
        if (!listItemQuoted && /:(?:\s|$)/.test(trimmed)) {
          errors.push(
            `line ${i + 1}: unquoted YAML list continuation contains ": " or trailing ":" (parsed as mapping): ${trimmed}`
          );
        }
        continue;
      }
      inListScalar = false;
    }

    expect(errors).toEqual([]);
  });

  it('enforces strict OpenSpec spec format across openspec/specs/ and active openspec/changes/', () => {
    const problems: string[] = [];

    const checkRequirements = (
      relFile: string,
      sectionText: string,
      enforceDescriptionLength: boolean
    ) => {
      if (/\n### Scenario:/m.test(sectionText)) {
        problems.push(`${relFile}: uses ### Scenario: instead of #### Scenario:`);
      }
      const reqBlocks = sectionText.split(/\n### Requirement:\s*/).slice(1);
      for (const block of reqBlocks) {
        const lines = block.split('\n');
        const reqName = lines[0].trim();
        const rest = lines.slice(1).join('\n').split(/\n## /)[0];
        const parts = rest.split(/\n#### Scenario:\s*/);
        const desc = parts[0].trim();
        if (enforceDescriptionLength && desc.length > 500) {
          problems.push(`${relFile} [${reqName}]: description ${desc.length} chars > 500`);
        }
        if (parts.length < 2) {
          problems.push(`${relFile} [${reqName}]: zero #### Scenario blocks`);
        }
        for (const sc of parts.slice(1)) {
          const scLines = sc.split('\n');
          const scName = scLines[0].trim();
          const scBody = scLines.slice(1).join('\n');
          if (!/\*\*(WHEN|GIVEN)\*\*/.test(scBody) || !/\*\*THEN\*\*/.test(scBody)) {
            problems.push(`${relFile} [${reqName} > ${scName}]: missing WHEN/GIVEN or THEN`);
          }
        }
      }
    };

    const specsRoot = path.join(ROOT, 'openspec/specs');
    for (const dir of fs.readdirSync(specsRoot, { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      const file = path.join(specsRoot, dir.name, 'spec.md');
      if (!fs.existsSync(file)) continue;
      const rel = path.relative(ROOT, file);
      const text = fs.readFileSync(file, 'utf8');
      const purposeMatch = text.match(/## Purpose\s+([\s\S]*?)(?=\n## )/);
      if (!purposeMatch || purposeMatch[1].trim().length < 50) {
        problems.push(`${rel}: missing or <50 char ## Purpose`);
      }
      if (!/\n### Requirement:\s*/.test(text)) {
        problems.push(`${rel}: zero ### Requirement blocks`);
      }
      checkRequirements(rel, text, true);
    }

    const changesRoot = path.join(ROOT, 'openspec/changes');
    if (fs.existsSync(changesRoot)) {
      for (const dir of fs.readdirSync(changesRoot, { withFileTypes: true })) {
        if (!dir.isDirectory() || dir.name === 'archive') continue;
        const changeDir = path.join(changesRoot, dir.name);
        const metaPath = path.join(changeDir, '.openspec.yaml');
        const skipSpecs =
          fs.existsSync(metaPath) &&
          /\bskip_specs:\s*true\b/.test(fs.readFileSync(metaPath, 'utf8'));
        if (skipSpecs) continue;

        const proposalPath = path.join(changeDir, 'proposal.md');
        if (fs.existsSync(proposalPath)) {
          const proposal = fs.readFileSync(proposalPath, 'utf8');
          const relProposal = path.relative(ROOT, proposalPath);
          if (!proposal.includes('## Spec Conflicts & Superseded Behavior')) {
            problems.push(`${relProposal}: missing ## Spec Conflicts & Superseded Behavior`);
          }
          if (!proposal.includes('## Data Compatibility & Migration Impact')) {
            problems.push(`${relProposal}: missing ## Data Compatibility & Migration Impact`);
          }
        }

        const deltaSpecsRoot = path.join(changeDir, 'specs');
        if (fs.existsSync(deltaSpecsRoot)) {
          for (const specFile of walk(deltaSpecsRoot, ['.md'])) {
            const relSpec = path.relative(ROOT, specFile);
            const text = fs.readFileSync(specFile, 'utf8');
            const addedMatch = text.match(
              /## ADDED Requirements\b([\s\S]*?)(?=\n## (?:MODIFIED|REMOVED|RENAMED) Requirements\b|$)/
            );
            if (addedMatch) {
              checkRequirements(relSpec, addedMatch[1], true);
            }
            const modifiedMatch = text.match(
              /## MODIFIED Requirements\b([\s\S]*?)(?=\n## (?:ADDED|REMOVED|RENAMED) Requirements\b|$)/
            );
            if (modifiedMatch) {
              checkRequirements(relSpec, modifiedMatch[1], false);
            }
          }
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it('enforces SQL migration replay idempotency and database invariant ownership parity', () => {
    const migDir = path.join(ROOT, 'supabase/migrations');
    const sqlFiles = fs
      .readdirSync(migDir)
      .filter((name: string) => name.endsWith('.sql'))
      .sort();
    expect(sqlFiles.length).toBeGreaterThan(0);

    const sqlByFile = sqlFiles.map((name: string) => ({
      name,
      content: fs.readFileSync(path.join(migDir, name), 'utf8'),
    }));
    const allSql = sqlByFile.map((f) => f.content).join('\n');

    const ddlViolations: string[] = [];
    for (const file of sqlByFile) {
      if (/\bcreate\s+table\s+(?!if\s+not\s+exists\b)public\./i.test(file.content)) {
        ddlViolations.push(`${file.name}: create table without IF NOT EXISTS`);
      }
      if (/\bcreate\s+(?:unique\s+)?index\s+(?!if\s+not\s+exists\b)/i.test(file.content)) {
        ddlViolations.push(`${file.name}: create index without IF NOT EXISTS`);
      }
      if (/\badd\s+column\s+(?!if\s+not\s+exists\b)/i.test(file.content)) {
        ddlViolations.push(`${file.name}: add column without IF NOT EXISTS`);
      }
      if (/\bcreate\s+function\b/i.test(file.content)) {
        ddlViolations.push(`${file.name}: create function without OR REPLACE`);
      }
      // Strip $$ ... $$ PL/pgSQL blocks and single-quoted literals so only top-level backfill/seed
      // statements are checked (preventing semicolons inside string values from truncating matches).
      const topLevelSql = file.content
        .replace(/\$\$[\s\S]*?\$\$/g, '')
        .replace(/'(?:''|[^'])*'/g, "''");
      for (const match of topLevelSql.matchAll(/insert\s+into\s+public\.([a-z0-9_]+)[\s\S]*?;/gi)) {
        if (!/on\s+conflict[\s\S]*?do\s+nothing/i.test(match[0])) {
          ddlViolations.push(
            `${file.name}: top-level insert into public.${match[1]} lacks ON CONFLICT DO NOTHING`
          );
        }
      }
    }
    expect(ddlViolations).toEqual([]);

    const deprecatedTables = new Set(['sumatriptan_entries']);
    const createdTables = Array.from(
      new Set(
        Array.from(
          allSql.matchAll(/create\s+table\s+if\s+not\s+exists\s+public\.([a-z0-9_]+)/gi),
          (m) => m[1]
        )
      )
    );
    const activeTables = createdTables.filter((t) => !deprecatedTables.has(t)).sort();
    expect(activeTables).toEqual([...REALTIME_TABLES].sort());

    const latestRpcSql = sqlByFile[sqlByFile.length - 1].content;
    const rpcMatch = latestRpcSql.match(
      /create\s+or\s+replace\s+function\s+public\.replace_user_data[\s\S]*?\$\$;/i
    );
    expect(rpcMatch, 'Latest migration must define public.replace_user_data').not.toBeNull();
    const rpcBody = rpcMatch?.[0] ?? '';

    const ownershipViolations: string[] = [];
    for (const tbl of activeTables) {
      const tableRef = new RegExp(`'${tbl}'|public\\.${tbl}\\b`, 'i');
      if (!tableRef.test(allSql)) {
        ownershipViolations.push(`${tbl}: not referenced in migrations`);
      }
      const hasDirectRls = new RegExp(
        `alter\\s+table\\s+public\\.${tbl}\\s+enable\\s+row\\s+level\\s+security`,
        'i'
      ).test(allSql);
      const hasLoopRls =
        allSql.includes(`'${tbl}'`) && /enable\s+row\s+level\s+security/i.test(allSql);
      if (!hasDirectRls && !hasLoopRls) {
        ownershipViolations.push(`${tbl}: missing RLS enablement`);
      }
      const hasPolicy =
        new RegExp(`create\\s+policy\\s+${tbl}_owner_all\\b`, 'i').test(allSql) ||
        (allSql.includes(`'${tbl}'`) &&
          /policy_name\s*:=\s*tbl\s*\|\|\s*'_owner_all'/i.test(allSql));
      if (!hasPolicy) {
        ownershipViolations.push(`${tbl}: missing ${tbl}_owner_all policy`);
      }
      const hasAnonRevoke =
        new RegExp(`revoke\\s+all\\s+on\\s+table\\s+public\\.${tbl}\\s+from\\s+anon`, 'i').test(
          allSql
        ) ||
        (allSql.includes(`'${tbl}'`) &&
          /revoke\s+all\s+on\s+table\s+public\.%I\s+from\s+anon/i.test(allSql));
      if (!hasAnonRevoke) {
        ownershipViolations.push(`${tbl}: missing REVOKE ALL FROM anon`);
      }
      const hasRealtime =
        new RegExp(
          `alter\\s+publication\\s+supabase_realtime\\s+add\\s+table\\s+public\\.${tbl}\\b`,
          'i'
        ).test(allSql) ||
        (allSql.includes(`'${tbl}'`) &&
          /alter\s+publication\s+supabase_realtime\s+add\s+table\s+public\.%I/i.test(allSql));
      if (!hasRealtime) {
        ownershipViolations.push(`${tbl}: missing supabase_realtime publication`);
      }
      if (tbl !== 'habit_categories') {
        const hasUpdatedAtTrigger =
          allSql.includes(`'${tbl}'`) &&
          /execute\s+function\s+public\.set_updated_at\(\)/i.test(allSql);
        if (!hasUpdatedAtTrigger) {
          ownershipViolations.push(`${tbl}: missing set_updated_at trigger`);
        }
      }
      if (!new RegExp(`delete\\s+from\\s+public\\.${tbl}\\b`, 'i').test(rpcBody)) {
        ownershipViolations.push(`${tbl}: missing DELETE in replace_user_data`);
      }
      if (!new RegExp(`insert\\s+into\\s+public\\.${tbl}\\b`, 'i').test(rpcBody)) {
        ownershipViolations.push(`${tbl}: missing INSERT in replace_user_data`);
      }
    }
    expect(allSql).toContain('(select auth.uid()) = user_id');
    expect(ownershipViolations).toEqual([]);
  });

  it('keeps domain validation constants aligned with Postgres CHECK bounds', () => {
    const migDir = path.join(ROOT, 'supabase/migrations');
    const allSql = fs
      .readdirSync(migDir)
      .filter((name: string) => name.endsWith('.sql'))
      .sort()
      .map((name: string) => fs.readFileSync(path.join(migDir, name), 'utf8'))
      .join('\n');

    const checks: Array<[string, RegExp]> = [
      [
        'habit_categories.name',
        new RegExp(
          `habit_categories_name_len_chk[\\s\\S]*?length\\(name\\)\\s*<=\\s*${MAX_CATEGORY_NAME_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'habits.name',
        new RegExp(
          `habits_name_len_chk[\\s\\S]*?length\\(name\\)\\s*<=\\s*${MAX_HABIT_NAME_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'habits.note',
        new RegExp(
          `habits_note_len_chk[\\s\\S]*?length\\(note\\)\\s*<=\\s*${MAX_HABIT_NOTE_LENGTH}\\b`,
          'i'
        ),
      ],
      ['habit_shields.count', new RegExp(`count\\s+between\\s+0\\s+and\\s+${MAX_SHIELDS}\\b`, 'i')],
      [
        'mood_entries.note_text',
        new RegExp(
          `mood_entries_note_len_chk[\\s\\S]*?length\\(note_text\\)\\s*<=\\s*${MAX_MOOD_NOTE_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'stress_entries.note_text',
        new RegExp(
          `stress_entries_note_len_chk[\\s\\S]*?length\\(note_text\\)\\s*<=\\s*${MAX_STRESS_NOTE_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'migraine_entries.note',
        new RegExp(
          `migraine_entries_consistency_chk[\\s\\S]*?length\\(note\\)\\s*<=\\s*${MAX_MIGRAINE_NOTE_LENGTH}\\b[\\s\\S]*?length\\(end_note\\)\\s*<=\\s*${MAX_MIGRAINE_NOTE_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'pain_medications.name',
        new RegExp(
          `create\\s+table\\s+if\\s+not\\s+exists\\s+public\\.pain_medications[\\s\\S]*?name\\s+text[\\s\\S]*?length\\(name\\)\\s*<=\\s*${MAX_MEDICATION_NAME_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'pain_medications.strength_label',
        new RegExp(
          `strength_label\\s+text[\\s\\S]*?length\\(strength_label\\)\\s*<=\\s*${MAX_STRENGTH_LABEL_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'pain_medications.default_frequency',
        new RegExp(
          `default_frequency\\s+text[\\s\\S]*?length\\(default_frequency\\)\\s*<=\\s*${MAX_FREQUENCY_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'medication_intakes.tablets_taken',
        new RegExp(
          `tablets_taken\\s+smallint[\\s\\S]*?tablets_taken\\s*>=\\s*1\\s+and\\s+tablets_taken\\s*<=\\s*${MAX_TABLETS_PER_INTAKE}\\b`,
          'i'
        ),
      ],
      [
        'medication_intakes.note',
        new RegExp(
          `create\\s+table\\s+if\\s+not\\s+exists\\s+public\\.medication_intakes[\\s\\S]*?length\\(note\\)\\s*<=\\s*${MAX_INTAKE_NOTE_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'user_preferences.codeine_prescriber_plan_note',
        new RegExp(
          `length\\(codeine_prescriber_plan_note\\)\\s*<=\\s*${MAX_CODEINE_PLAN_NOTE_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'journal_entries.content_html',
        new RegExp(
          `journal_entries_len_chk[\\s\\S]*?length\\(content_html\\)\\s*<=\\s*${MAX_JOURNAL_HTML_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'journal_entries.plain_text',
        new RegExp(
          `journal_entries_len_chk[\\s\\S]*?length\\(plain_text\\)\\s*<=\\s*${MAX_JOURNAL_PLAIN_TEXT_LENGTH}\\b`,
          'i'
        ),
      ],
      [
        'journal_entries.template_id',
        new RegExp(
          `journal_entries_len_chk[\\s\\S]*?length\\(template_id\\)\\s*<=\\s*${MAX_JOURNAL_TEMPLATE_ID_LENGTH}\\b`,
          'i'
        ),
      ],
    ];

    for (const [label, pattern] of checks) {
      expect(allSql, `SQL CHECK bound mismatch for ${label}`).toMatch(pattern);
    }
  });
});
