import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';

const USE_COLOR = process.stdout.isTTY && !process.env.NO_COLOR;

const ANSI = {
  reset: USE_COLOR ? '\x1b[0m' : '',
  bold: USE_COLOR ? '\x1b[1m' : '',
  dim: USE_COLOR ? '\x1b[2m' : '',
  green: USE_COLOR ? '\x1b[32m' : '',
  red: USE_COLOR ? '\x1b[31m' : '',
  yellow: USE_COLOR ? '\x1b[33m' : '',
  cyan: USE_COLOR ? '\x1b[36m' : '',
} as const;

const DIVIDER = '─'.repeat(110);

interface FailedEntry {
  project: string;
  label: string;
  location: string;
  reason: string;
  screenshot?: string;
}

const ESC = String.fromCharCode(27);
const ANSI_PATTERN = new RegExp(`${ESC}\\[[0-9;]*m`, 'g');

/** Strips ANSI escape codes and extracts a concise, informative 1-line error summary. */
function cleanErrorLine(raw?: string): string {
  if (!raw) return 'Unknown error';
  const lines = raw
    .replace(ANSI_PATTERN, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => Boolean(line) && !line.startsWith('Call log:'));

  const first = lines[0] ?? 'Unknown error';
  const isGenericHeader = /^Error: expect\(.+\)\.\w+\(.*\) failed$/i.test(first);
  const detail = isGenericHeader
    ? lines.slice(1).find((line) => !line.startsWith('Locator:') && !line.startsWith('Timeout:'))
    : undefined;
  const summary = detail ? `${first} — ${detail}` : first;
  return summary.length > 160 ? `${summary.slice(0, 157)}...` : summary;
}

/** Formats milliseconds into a compact human-readable duration (`54.9s` or `1m 36s`). */
function formatDuration(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

/** Returns the full test title cleanly without trailing inline `@tag` tokens. */
function formatTestLabel(test: TestCase): string {
  return test.title.replace(/\s+@[\w-]+/g, '').trim();
}

/**
 * Custom Playwright console reporter providing clean, untruncated, color-coded output
 * grouped with brand badges, compact durations, inline 1-line failure reasons, and a
 * concise end-of-run summary banner.
 */
class CleanConsoleReporter implements Reporter {
  private totalTests = 0;
  private completed = 0;
  private passed = 0;
  private flaky = 0;
  private failed = 0;
  private skipped = 0;
  private readonly failures: FailedEntry[] = [];

  private isListMode = false;

  printsToStdio(): boolean {
    return true;
  }

  onBegin(config: FullConfig, suite: Suite): void {
    const tests = suite.allTests();
    this.totalTests = tests.length;
    this.isListMode = process.argv.includes('--list');

    if (this.isListMode) {
      console.log(`\nListing ${this.totalTests} tests:\n`);
      for (const test of tests) {
        const project = test.parent.project()?.name ?? 'default';
        const brandBadge = `[${project.padEnd(10, ' ')}]`;
        const tags = test.tags.join(' ');
        console.log(
          `  ${ANSI.cyan}${brandBadge}${ANSI.reset}  ${formatTestLabel(test).padEnd(74, ' ')} ${ANSI.dim}${tags}${ANSI.reset}`,
        );
      }
      console.log(`\nTotal: ${this.totalTests} tests\n`);
      return;
    }

    const environment = process.env.TEST_ENV || 'staging';
    const projects = Array.from(new Set(tests.map((t) => t.parent.project()?.name ?? 'default')));

    console.log(`\n${ANSI.cyan}${ANSI.bold}${DIVIDER}${ANSI.reset}`);
    console.log(`${ANSI.bold}  Cover-More Blue Pet Insurance — E2E Test Run${ANSI.reset}`);
    console.log(
      `${ANSI.dim}  Env: ${environment}  |  Brands: ${projects.join(', ')}  |  Tests: ${this.totalTests}  |  Workers: ${config.workers}${ANSI.reset}`,
    );
    console.log(`${ANSI.cyan}${ANSI.bold}${DIVIDER}${ANSI.reset}\n`);
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const project = test.parent.project()?.name ?? 'default';
    const brandBadge = `[${project.padEnd(10, ' ')}]`;
    const label = formatTestLabel(test).padEnd(74, ' ');
    const duration = formatDuration(result.duration).padStart(7, ' ');

    const willRetry =
      result.status !== 'passed' && result.status !== 'skipped' && result.retry < test.retries;

    if (willRetry) {
      const reason = cleanErrorLine(result.error?.message);
      const attempt = `retry ${result.retry + 1}/${test.retries}`;
      console.log(
        `  ${ANSI.yellow}↻ RETRY${ANSI.reset} ${ANSI.dim}  --  ${ANSI.reset}  ${ANSI.cyan}${brandBadge}${ANSI.reset}  ${label} ${ANSI.dim}${duration} (${attempt})${ANSI.reset}`,
      );
      console.log(`          ${ANSI.yellow}└─ ${reason}${ANSI.reset}`);
      return;
    }

    this.completed += 1;
    const counter = `${String(this.completed).padStart(2, ' ')}/${String(this.totalTests).padEnd(2, ' ')}`;

    if (result.status === 'passed') {
      this.passed += 1;
      const retryNote = result.retry > 0 ? ` (retry ${result.retry})` : '';
      if (result.retry > 0) {
        this.flaky += 1;
      }
      console.log(
        `  ${ANSI.green}✓ PASS${ANSI.reset}  ${ANSI.dim}${counter}${ANSI.reset}  ${ANSI.cyan}${brandBadge}${ANSI.reset}  ${label} ${ANSI.dim}${duration}${retryNote}${ANSI.reset}`,
      );
      return;
    }

    if (result.status === 'skipped') {
      this.skipped += 1;
      console.log(
        `  ${ANSI.yellow}- SKIP${ANSI.reset}  ${ANSI.dim}${counter}${ANSI.reset}  ${ANSI.cyan}${brandBadge}${ANSI.reset}  ${label} ${ANSI.dim}${duration}${ANSI.reset}`,
      );
      return;
    }

    this.failed += 1;
    const reason = cleanErrorLine(result.error?.message);
    const screenshot = result.attachments.find((a) => a.name === 'screenshot')?.path;
    const relLocation = `${test.location.file.split(/[\\/]/).slice(-2).join('/')}:${test.location.line}`;

    this.failures.push({
      project,
      label: formatTestLabel(test),
      location: relLocation,
      reason,
      screenshot,
    });

    console.log(
      `  ${ANSI.red}✗ FAIL${ANSI.reset}  ${ANSI.dim}${counter}${ANSI.reset}  ${ANSI.cyan}${brandBadge}${ANSI.reset}  ${label} ${ANSI.dim}${duration}${ANSI.reset}`,
    );
    console.log(`          ${ANSI.red}└─ ${reason}${ANSI.reset}`);
  }

  onEnd(result: FullResult): void {
    if (this.isListMode) {
      return;
    }
    console.log(`\n${ANSI.dim}${DIVIDER}${ANSI.reset}`);

    if (this.failures.length > 0) {
      console.log(`${ANSI.red}${ANSI.bold}  Failures (${this.failures.length}):${ANSI.reset}`);
      for (const [index, fail] of this.failures.entries()) {
        console.log(
          `  ${ANSI.red}${index + 1}.${ANSI.reset} [${fail.project}] ${fail.label} ${ANSI.dim}(${fail.location})${ANSI.reset}`,
        );
        console.log(`     ${fail.reason}`);
        if (fail.screenshot) {
          console.log(`     ${ANSI.dim}Screenshot: ${fail.screenshot}${ANSI.reset}`);
        }
      }
      console.log(`${ANSI.dim}${DIVIDER}${ANSI.reset}`);
    }

    const totalTime = formatDuration(result.duration);
    const passedSummary =
      this.flaky > 0 ? `${this.passed} passed (${this.flaky} flaky)` : `${this.passed} passed`;
    const summaryParts = [
      `${ANSI.green}${ANSI.bold}${passedSummary}${ANSI.reset}`,
      this.failed > 0 ? `${ANSI.red}${ANSI.bold}${this.failed} failed${ANSI.reset}` : null,
      this.skipped > 0 ? `${ANSI.yellow}${this.skipped} skipped${ANSI.reset}` : null,
      `${ANSI.dim}in ${totalTime}${ANSI.reset}`,
    ].filter(Boolean);

    console.log(`  Result: ${summaryParts.join('  |  ')}`);
    console.log(`${ANSI.dim}${DIVIDER}${ANSI.reset}`);
  }
}

export default CleanConsoleReporter;
