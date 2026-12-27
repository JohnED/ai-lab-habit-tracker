import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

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
      .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts') && name !== 'habits.ts')
      .map((name) => name.replace(/\.ts$/, ''));

    const missingExports = domainModules.filter(
      (mod) => !barrel.includes(`export * from './${mod}'`)
    );
    expect(missingExports).toEqual([]);
  });
});
