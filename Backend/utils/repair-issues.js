function normalizeRepairIssues(issue, issues) {
  const requestedIssues = issues === undefined ? [issue] : issues;
  if (!Array.isArray(requestedIssues) || !requestedIssues.length || requestedIssues.length > 10) {
    return null;
  }

  const normalizedIssues = requestedIssues.map(value =>
    typeof value === 'string' ? value.trim() : ''
  );
  if (normalizedIssues.some(value => !value || value.length > 120)
    || new Set(normalizedIssues).size !== normalizedIssues.length) {
    return null;
  }
  return normalizedIssues;
}

const allowedRepairIssues = new Set([
  'Battery Replacement',
  'Screen Replacement',
  'Back Glass Replacement',
  'Charging Jack',
  'Speaker Repair',
  'Power Button Repair',
  'Tempered Glass Replacement',
  'Other / Not Sure',
  'Temped Glass Replacement',
  'Mic Repair',
  'Software Issue',
  'Other / not sure'
]);

function validRepairIssues(issues) {
  return Array.isArray(issues)
    && issues.length > 0
    && issues.length <= 10
    && issues.every(issue => typeof issue === 'string' && allowedRepairIssues.has(issue));
}

module.exports = { normalizeRepairIssues, validRepairIssues };
