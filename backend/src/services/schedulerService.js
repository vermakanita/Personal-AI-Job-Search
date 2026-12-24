const env = require('../config/env');
const IntegrationAccount = require('../models/IntegrationAccount');
const Profile = require('../models/Profile');
const gmailSyncService = require('./gmailSyncService');

let gmailIntervalHandle = null;
let discoveryIntervalHandle = null;

/**
 * Background Gmail sync. Deliberately simple (setInterval, in-process) per
 * PRD Phase 2 §6 - this only runs while the Node process stays alive, which
 * a free-tier host that sleeps/kills idle workers will not guarantee (see
 * README "Hosting limitation"). Each connected account is synced
 * independently so one failing account never blocks another.
 */
function startGmailSyncScheduler() {
  if (gmailIntervalHandle) return;
  const intervalMs = env.GMAIL_SYNC_INTERVAL_MINUTES * 60 * 1000;

  gmailIntervalHandle = setInterval(async () => {
    const accounts = await IntegrationAccount.find({ provider: 'gmail', connectionStatus: 'connected' }).lean();
    for (const account of accounts) {
      try {
        await gmailSyncService.runSyncForUser(account.userId);
      } catch (err) {
        console.error(`[gmail-sync] background sync failed for user ${account.userId}:`, err.message);
      }
    }
  }, intervalMs);

  gmailIntervalHandle.unref?.();
  console.log(`[gmail-sync] background scheduler running every ${env.GMAIL_SYNC_INTERVAL_MINUTES} minute(s)`);
}

/**
 * Background job discovery + auto-apply. Runs for every user who has a
 * profile, regardless of the automation.enabled toggle - discovery/scoring
 * always happens so you have fresh recommendations to look at; the toggle
 * only gates whether auto-apply actually sends anything (enforced inside
 * autoApplyService, not here). A fixed interval approximates the PRD's
 * suggested 4x/day cadence without needing clock-aligned scheduling logic
 * (see README for the exact tradeoff).
 */
function startDiscoveryScheduler() {
  if (discoveryIntervalHandle) return;
  const intervalMs = env.DISCOVERY_INTERVAL_MINUTES * 60 * 1000;

  discoveryIntervalHandle = setInterval(async () => {
    const adzuna = require('./jobProviders/adzuna');
    if (!adzuna.isConfigured()) return; // nothing to do until a provider key is set

    const { runDiscoveryCycle } = require('../controllers/discoveryController');
    const profiles = await Profile.find({}).select('userId').lean();
    for (const profile of profiles) {
      try {
        await runDiscoveryCycle(profile.userId, 'schedule');
      } catch (err) {
        console.error(`[job-discovery] background run failed for user ${profile.userId}:`, err.message);
      }
    }
  }, intervalMs);

  discoveryIntervalHandle.unref?.();
  console.log(`[job-discovery] background scheduler running every ${env.DISCOVERY_INTERVAL_MINUTES} minute(s)`);
}

function stopSchedulers() {
  if (gmailIntervalHandle) clearInterval(gmailIntervalHandle);
  if (discoveryIntervalHandle) clearInterval(discoveryIntervalHandle);
  gmailIntervalHandle = null;
  discoveryIntervalHandle = null;
}

module.exports = { startGmailSyncScheduler, startDiscoveryScheduler, stopSchedulers };
