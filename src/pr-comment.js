const MARKER = '<!-- strake-gate-check-comment -->';

const VERDICT_CONFIG = {
  go: {
    icon: '🟢',
    label: 'GO',
    summary: 'Safe to deploy',
    why: 'No blocking deploy-risk signals were found.',
    nextAction: 'Merge or deploy when your normal review checks are green.',
  },
  not_evaluated: {
    icon: '⚪',
    label: 'NOT EVALUATED',
    summary: 'Waiting for live signals',
    why: 'Strake received the check, but this service does not have enough connected signal data yet.',
    nextAction: 'Connect PagerDuty, Datadog or health data, or GitHub dependency data in Strake before relying on this gate.',
  },
  hold: {
    icon: '🟡',
    label: 'HOLD',
    summary: 'Review before merge',
    why: 'One or more deploy-risk signals deserve human review before this ships.',
    nextAction: 'Review the flagged signal in Strake before merging. Set `fail-on-hold: true` when you want HOLD to block merges.',
    blockingNextAction: 'Fix or override the HOLD signal before merging; this job is configured to block.',
  },
  critical: {
    icon: '🔴',
    label: 'CRITICAL',
    summary: 'Do not deploy',
    why: 'A high-risk signal is active.',
    nextAction: 'Do not merge or deploy until the critical signal is resolved or explicitly overridden in Strake.',
  },
};

function clean(value) {
  return String(value || '').replace(/\r?\n/g, ' ').trim();
}

function markdownCell(value) {
  return clean(value).replace(/\|/g, '\\|') || '—';
}

function code(value) {
  const cleaned = clean(value).replace(/`/g, '');
  return cleaned ? `\`${cleaned}\`` : '—';
}

function unique(values) {
  const seen = new Set();
  return values.filter((value) => {
    const cleaned = clean(value);
    if (!cleaned || seen.has(cleaned)) {
      return false;
    }
    seen.add(cleaned);
    return true;
  });
}

function formatCheckedAt(checkedAt) {
  const checkedDate = checkedAt ? new Date(checkedAt) : null;
  if (checkedDate && !Number.isNaN(checkedDate.getTime())) {
    return checkedDate.toISOString();
  }
  return clean(checkedAt);
}

function configFor(verdict) {
  return VERDICT_CONFIG[verdict] || {
    icon: '⚪',
    label: String(verdict || 'UNKNOWN').toUpperCase(),
    summary: 'Unknown verdict',
    why: 'Strake returned a verdict this Action does not recognize.',
    nextAction: 'Open Strake and the Action logs to verify the gate response before merging.',
  };
}

function enforcementFor(verdict, failOnHold) {
  if (verdict === 'critical') {
    return 'Blocking';
  }
  if (verdict === 'hold') {
    return failOnHold ? 'Blocking' : 'Advisory';
  }
  return 'Passing';
}

function dependencyStatus(depLevel, depDisplay) {
  if (!depLevel || depLevel === 'unknown') {
    return 'Not connected';
  }
  return ({
    ok: `✅ ${depDisplay || 'No risky dependency changes'}`,
    warning: `⚠️ ${depDisplay || 'Dependency changes need review'}`,
    critical: `🚨 ${depDisplay || 'Critical dependency change detected'}`,
  }[depLevel] || depDisplay || depLevel);
}

function dependencyDetail(depReason, depLockfile) {
  if (depReason) {
    return depReason;
  }
  if (depLockfile) {
    return `Lockfile: ${depLockfile}`;
  }
  return 'No dependency-change signal reported.';
}

function nextActionFor(config, verdict, failOnHold) {
  if (verdict === 'hold' && failOnHold && config.blockingNextAction) {
    return config.blockingNextAction;
  }
  return config.nextAction;
}

function table(rows) {
  return rows.map((row) => `| ${row.map(markdownCell).join(' | ')} |`).join('\n');
}

function renderPrComment({
  verdict,
  reason,
  service,
  checkedAt,
  depLevel,
  depDisplay,
  depReason,
  depLockfile,
  failOnHold = false,
  appUrl = 'https://strake.dev',
} = {}) {
  const config = configFor(verdict);
  const baseAppUrl = clean(appUrl).replace(/\/$/, '') || 'https://strake.dev';
  const serviceUrl = service
    ? `${baseAppUrl}/app/gate?service=${encodeURIComponent(service)}`
    : `${baseAppUrl}/app/gate`;
  const checked = formatCheckedAt(checkedAt);
  const depStatus = dependencyStatus(depLevel, depDisplay);
  const depDetail = dependencyDetail(depReason, depLockfile);
  const enforcement = enforcementFor(verdict, failOnHold);
  const nextAction = nextActionFor(config, verdict, failOnHold);
  const reasons = unique([
    reason || config.why,
    depLevel && depLevel !== 'unknown' ? depDetail : '',
  ]);

  return [
    MARKER,
    `## ${config.icon} Strake Deploy Gate: ${config.label}`,
    '',
    `**${config.summary}**`,
    '',
    '| Field | Value |',
    '| --- | --- |',
    table([
      ['Verdict', `${config.icon} **${config.label}** — ${config.summary}`],
      ['Service', code(service)],
      ['Checked', code(checked)],
      ['Enforcement', enforcement],
    ]),
    '',
    '### Reasons',
    ...reasons.map((item) => `- ${markdownCell(item)}`),
    '',
    '### Next action',
    nextAction,
    '',
    '| Signal | Status | Detail |',
    '| --- | --- | --- |',
    table([
      ['Deploy gate verdict', `${config.icon} ${config.label}`, reason || config.summary],
      ['Dependency changes', depStatus, depDetail],
      ['Merge enforcement', enforcement, failOnHold ? '`fail-on-hold: true`' : '`fail-on-hold: false`'],
    ]),
    '',
    `> **Why this matters:** ${config.why}`,
    '',
    `<sub>Posted by [strake-dev/gate-check](https://strake.dev/docs) • [view service gate](${serviceUrl})</sub>`,
  ].join('\n');
}

module.exports = {
  MARKER,
  renderPrComment,
};
