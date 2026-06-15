const assert = require('node:assert/strict');
const test = require('node:test');

const { MARKER, renderPrComment } = require('../src/pr-comment');

test('renders verdict, reasons, and next action for a HOLD comment', () => {
  const body = renderPrComment({
    verdict: 'hold',
    reason: 'Active PagerDuty incident detected',
    service: 'api-gateway',
    checkedAt: '2026-06-10T12:34:56.000Z',
    depLevel: 'warning',
    depDisplay: '3 changes (1 warning)',
    depReason: 'New dependency introduced',
    depLockfile: 'package-lock.json',
    failOnHold: false,
  });

  assert.match(body, new RegExp(MARKER));
  assert.match(body, /Strake Deploy Gate: HOLD/);
  assert.match(body, /\| Verdict \| .*HOLD.*Review before merge/);
  assert.match(body, /### Reasons\n- Active PagerDuty incident detected\n- New dependency introduced/);
  assert.match(body, /### Next action\nReview the flagged signal in Strake before merging/);
  assert.match(body, /\| Dependency changes \| .*3 changes \(1 warning\).* \| New dependency introduced \|/);
});

test('uses blocking next action when HOLD is configured to fail', () => {
  const body = renderPrComment({
    verdict: 'hold',
    reason: 'Error budget at 3% remaining',
    service: 'api-gateway',
    failOnHold: true,
  });

  assert.match(body, /### Next action\nFix or override the HOLD signal before merging; this job is configured to block\./);
  assert.match(body, /\| Merge enforcement \| Blocking \| `fail-on-hold: true` \|/);
});

test('renders CRITICAL with a clear stop action', () => {
  const body = renderPrComment({
    verdict: 'critical',
    reason: 'System health degraded — do not deploy into degraded system',
    service: 'billing|api',
  });

  assert.match(body, /Strake Deploy Gate: CRITICAL/);
  assert.match(body, /### Next action\nDo not merge or deploy until the critical signal is resolved/);
  assert.match(body, /\| Service \| `billing\\\|api` \|/);
});

test('renders NOT EVALUATED as passing but explicitly asks for signal setup', () => {
  const body = renderPrComment({
    verdict: 'not_evaluated',
    reason: 'No integrations connected',
    service: 'api-gateway',
    depLevel: 'unknown',
  });

  assert.match(body, /Strake Deploy Gate: NOT EVALUATED/);
  assert.match(body, /\| Enforcement \| Passing \|/);
  assert.match(body, /### Next action\nConnect PagerDuty, Datadog or health data, or GitHub dependency data/);
});
