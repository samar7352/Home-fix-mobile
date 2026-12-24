const issuesWithoutQualityOptions = new Set([
  'Back Glass Replacement',
  'Charging Jack',
  'Speaker Repair',
  'Power Button Repair',
  'Temped Glass Replacement',
  'Mic Repair',
  'Other / Not Sure',
  'Software Issue'
]);

function qualityOptionsForIssue(issue, qualityOptions) {
  return issuesWithoutQualityOptions.has(issue)
    ? []
    : Array.isArray(qualityOptions) ? qualityOptions : null;
}

module.exports = { issuesWithoutQualityOptions, qualityOptionsForIssue };
