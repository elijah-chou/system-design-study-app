import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  RECOGNIZED_PERSISTED_KEYS,
  VALID_DIFFICULTIES,
  VALID_DOMAINS,
  VALID_FC_CATEGORIES,
} from './studyState';
import { PROGRESS_SCHEMA_VERSION } from './progressRepo';

const ROOT = resolve(__dirname, '../..');
const readRepoFile = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

describe('firestore.rules, firebase.json, and firebase-blueprint.json contract parity', () => {
  const rules = readRepoFile('firestore.rules');
  // Strip single/double-quoted strings first, then strip line comments, so
  // '//' or delimiters inside string literals never skew structural checks.
  const strippedStrings = rules.replace(/'[^']*'/g, "''").replace(/"[^"]*"/g, '""');
  const rulesStructure = strippedStrings
    .split('\n')
    .map((line) => line.replace(/\/\/.*$/, ''))
    .join('\n');
  const rulesNoComments = rules
    .split('\n')
    .map((line) => line.replace(/\/\/.*$/, ''))
    .join('\n');

  it('declares rules_version = 2 once at line 1 with balanced delimiters and no ternary operators', () => {
    const lines = rules.split('\n');
    expect(lines[0].trim()).toBe("rules_version = '2';");
    expect(rules.match(/rules_version\s*=/g)).toHaveLength(1);

    let braces = 0;
    let parens = 0;
    let brackets = 0;
    for (const ch of rulesStructure) {
      if (ch === '{') braces++;
      else if (ch === '}') braces--;
      else if (ch === '(') parens++;
      else if (ch === ')') parens--;
      else if (ch === '[') brackets++;
      else if (ch === ']') brackets--;
      expect(braces).toBeGreaterThanOrEqual(0);
      expect(parens).toBeGreaterThanOrEqual(0);
      expect(brackets).toBeGreaterThanOrEqual(0);
    }
    expect(braces).toBe(0);
    expect(parens).toBe(0);
    expect(brackets).toBe(0);
    expect(rulesStructure).not.toContain('?');
  });

  it('enforces owner-only least-privilege access and default deny with zero allow-all rules', () => {
    expect(rulesNoComments).not.toMatch(/allow\s+[^:]+:\s*if\s+true\b/);
    expect(rulesNoComments).not.toMatch(/request\.auth\s*==\s*null/);
    expect(rulesNoComments).toContain('match /users/{uid}/state/progress');
    expect(rulesNoComments).toContain('allow get: if isOwner(uid);');
    expect(rulesNoComments).toContain('allow list: if false;');
    expect(rulesNoComments).toContain(
      'allow create: if isOwner(uid) && isValidProgressDoc(request.resource.data);'
    );
    expect(rulesNoComments).toContain(
      'allow update: if isOwner(uid) && isValidProgressDoc(request.resource.data);'
    );
    expect(rulesNoComments).toContain('allow delete: if false;');
    expect(rulesNoComments).toMatch(/match\s+\/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  });

  it('stays in sync with RECOGNIZED_PERSISTED_KEYS, PROGRESS_SCHEMA_VERSION, and domain enums', () => {
    for (const key of RECOGNIZED_PERSISTED_KEYS) {
      expect(rulesNoComments).toContain(`'${key}'`);
    }
    for (const domain of VALID_DOMAINS) {
      expect(rulesNoComments).toContain(`'${domain}'`);
    }
    for (const diff of VALID_DIFFICULTIES) {
      expect(rulesNoComments).toContain(`'${diff}'`);
    }
    for (const cat of VALID_FC_CATEGORIES) {
      expect(rulesNoComments).toContain(`'${cat}'`);
    }
    expect(rulesNoComments).toContain(`data.schemaVersion == ${PROGRESS_SCHEMA_VERSION}`);
    expect(rulesNoComments).toContain('data.updatedAt == request.time');
  });

  it('aligns firebase.json, firebase-blueprint.json, and .env.example without committed secrets', () => {
    const firebaseJson = JSON.parse(readRepoFile('firebase.json')) as {
      firestore?: { rules?: string };
    };
    expect(firebaseJson.firestore?.rules).toBe('firestore.rules');

    const blueprint = JSON.parse(readRepoFile('firebase-blueprint.json')) as {
      entities?: Record<string, unknown>;
      firestore?: Record<string, { schema?: string }>;
    };
    expect(blueprint.firestore?.['/users/{uid}/state/progress']?.schema).toBe('ProgressDocument');
    expect(blueprint.entities?.ProgressDocument).toBeDefined();

    const envExample = readRepoFile('.env.example');
    expect(envExample).not.toContain('AIza');
    for (const envKey of [
      'VITE_FIREBASE_API_KEY=',
      'VITE_FIREBASE_AUTH_DOMAIN=',
      'VITE_FIREBASE_PROJECT_ID=',
      'VITE_FIREBASE_STORAGE_BUCKET=',
      'VITE_FIREBASE_MESSAGING_SENDER_ID=',
      'VITE_FIREBASE_APP_ID=',
      'VITE_FIREBASE_FIRESTORE_DATABASE_ID=',
    ]) {
      expect(envExample).toContain(envKey);
    }
  });
});
