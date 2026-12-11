#!/usr/bin/env node

/**
 * Schema drift guard for 75-days-v2.
 *
 * `prisma migrate status` only compares applied migrations against migration
 * files on disk; it does NOT compare the live database schema against the
 * Prisma datamodel. That blind spot is how the `User.timezoneOffset` /
 * `User.timezoneUpdatedAt` columns shipped to production without a migration
 * and caused HTTP 500s (see docs/cambios-fix-500-migracion-timezone.md).
 *
 * This script runs `prisma migrate diff` from the live database URL to the
 * Prisma datamodel for both Core and Health. If the database is missing any
 * column/table/index the schema expects (i.e. a migration was never generated
 * or applied), the diff is non-empty and the script exits non-zero so CI fails
 * before the change reaches production.
 *
 * Usage:
 *   node scripts/check-schema-drift.mjs
 *   node scripts/check-schema-drift.mjs --skip-health
 *
 * Env:
 *   DATABASE_URL         Core database URL (required)
 *   HEALTH_DATABASE_URL  Health database URL (required unless --skip-health)
 */

import { spawnSync } from 'node:child_process';

// Resolve the local Prisma CLI so the script works both via `npm run` (which
// puts node_modules/.bin on PATH) and via a bare `node scripts/...` invocation.
const PRISMA = process.platform === 'win32' ? 'prisma.cmd' : 'prisma';
const PRISMA_ARGS_PREFIX = [];

function resolvePrismaInvocation() {
  // Prefer the local binary directly (works even without npm PATH injection).
  const localBin = `node_modules/.bin/${PRISMA}`;
  const probe = spawnSync(localBin, ['--version'], { encoding: 'utf8' });
  if (!probe.error && probe.status === 0) {
    return { cmd: localBin, prefix: [] };
  }
  // Fallback to `npx prisma` (resolves the local install from the package).
  return { cmd: process.platform === 'win32' ? 'npx.cmd' : 'npx', prefix: ['--no-install', 'prisma'] };
}

function parseArgs(argv) {
  const args = { skipHealth: false, skipCore: false, help: false };
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--skip-health') args.skipHealth = true;
    else if (arg === '--skip-core') args.skipCore = true;
  }
  return args;
}

function usage() {
  console.log(
    [
      'Schema drift guard — fails if the live DB diverges from the Prisma schema.',
      '',
      'Usage: node scripts/check-schema-drift.mjs [--skip-core] [--skip-health]',
      '',
      'Required env: DATABASE_URL, HEALTH_DATABASE_URL (unless skipped).',
    ].join('\n')
  );
}

function runDiff(label, fromUrl, schemaPath, prismaInvocation) {
  const result = spawnSync(
    prismaInvocation.cmd,
    [
      ...prismaInvocation.prefix,
      'migrate',
      'diff',
      '--from-url',
      fromUrl,
      '--to-schema-datamodel',
      schemaPath,
      '--exit-code',
    ],
    { encoding: 'utf8' }
  );

  if (result.error) {
    throw new Error(`[${label}] failed to spawn prisma: ${result.error.message}`);
  }

  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();

  // --exit-code: 0 = empty diff (in sync), 2 = non-empty (drift), 1 = error.
  if (result.status === 0) {
    console.log(`✅ [${label}] no schema drift detected.`);
    return true;
  }

  if (result.status === 2) {
    console.error(`❌ [${label}] schema drift detected — the database diverges from ${schemaPath}.`);
    console.error('   A migration is likely missing (never generated or never applied).');
    console.error('   Expected changes to reach the DB:');
    console.error(
      output
        .split('\n')
        .map((line) => `     ${line}`)
        .join('\n')
    );
    return false;
  }

  console.error(`❌ [${label}] prisma migrate diff failed:`);
  console.error(output);
  return false;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    process.exit(0);
  }

  const checks = [];
  const prismaInvocation = resolvePrismaInvocation();

  if (!args.skipCore) {
    const coreUrl = process.env.DATABASE_URL;
    if (!coreUrl) {
      console.error('❌ DATABASE_URL is required for the Core drift check (or pass --skip-core).');
      process.exit(1);
    }
    checks.push(() => runDiff('core', coreUrl, 'prisma/core.schema.prisma', prismaInvocation));
  }

  if (!args.skipHealth) {
    const healthUrl = process.env.HEALTH_DATABASE_URL;
    if (!healthUrl) {
      console.error(
        '❌ HEALTH_DATABASE_URL is required for the Health drift check (or pass --skip-health).'
      );
      process.exit(1);
    }
    checks.push(() => runDiff('health', healthUrl, 'prisma/health.schema.prisma', prismaInvocation));
  }

  if (checks.length === 0) {
    console.error('Nothing to check. Do not pass both --skip-core and --skip-health.');
    process.exit(1);
  }

  const results = checks.map((check) => check());
  const ok = results.every(Boolean);

  if (!ok) {
    console.error('\nSchema drift check FAILED. Generate and apply the missing migration(s).');
    process.exit(1);
  }

  console.log('\nSchema drift check passed.');
}

main();
