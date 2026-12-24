const ActivityLog = require('../models/ActivityLog');

async function logActivity({ userId, profileId = null, entityType, entityId, action, oldValue = null, newValue = null, source = 'user' }) {
  return ActivityLog.create({ userId, profileId, entityType, entityId, action, oldValue, newValue, source, performedAt: new Date() });
}

module.exports = { logActivity };
