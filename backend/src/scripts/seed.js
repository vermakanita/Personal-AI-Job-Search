/**
 * Optional convenience seed - NOT fake demo data.
 *
 * This fills in the profile fields the PRD (section 2.1-2.3) states as the
 * user's own real job-search profile and preferences, but only for fields
 * that are still blank/default, so it never overwrites anything already
 * edited through the Settings UI. Production is expected to start empty
 * (PRD deliverable #9); this script is opt-in (`npm run seed`) and touches
 * only the profile of the single existing user account.
 */
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Profile = require('../models/Profile');

const PRD_PROFILE_DEFAULTS = {
  currentCompany: 'Indew Technology',
  currentDesignation: 'Team Lead – MERN Full Stack Developer',
  location: 'Indore, Madhya Pradesh, India',
  totalExperience: '2+ years',
  skills: [
    'JavaScript (ES6+)', 'TypeScript', 'React.js', 'Next.js', 'HTML5', 'CSS3',
    'Responsive Web Design', 'Node.js', 'Express.js', 'Fastify', 'MongoDB',
    'MySQL', 'Redis', 'REST APIs', 'Postman', 'JWT Authentication',
    'Cookie-based Authentication', 'Authorization & RBAC', 'Rate Limiting',
    'BullMQ', 'Cron/Queue Scheduling', 'Git', 'GitHub', 'AWS Basics',
    'Docker', 'CI/CD Fundamentals', 'Testing & Debugging', 'Code Reviews',
    'Agile/Scrum',
  ],
  targetRoles: [
    'MERN Stack Developer', 'Full Stack Developer', 'Node.js Developer',
    'Backend Developer', 'React.js Developer', 'Next.js Developer',
    'JavaScript Developer', 'TypeScript Developer', 'Team Lead',
    'Technical Lead', 'Project Coordinator', 'Project Manager',
    'Product Manager',
  ],
  preferredLocations: ['All India'],
  workModes: ['onsite', 'hybrid', 'remote'],
  preferredExperienceRange: { minYears: 0.5, maxYears: 3 },
};

async function run() {
  await connectDB();
  const user = await User.findOne().sort({ createdAt: 1 });
  if (!user) {
    console.log('[seed] No user account exists yet. Register via POST /api/auth/register first, then re-run npm run seed.');
    await disconnectDB();
    return;
  }

  const profile = await Profile.findOne({ userId: user._id });
  if (!profile) {
    console.log('[seed] No profile found for the existing user - this should have been created at registration. Skipping.');
    await disconnectDB();
    return;
  }

  const update = {};
  Object.entries(PRD_PROFILE_DEFAULTS).forEach(([key, value]) => {
    const current = profile[key];
    const isBlank = current === undefined || current === null || current === '' || (Array.isArray(current) && current.length === 0);
    if (isBlank) update[key] = value;
  });

  if (Object.keys(update).length === 0) {
    console.log('[seed] Profile already has these fields populated - nothing to fill in.');
  } else {
    await Profile.updateOne({ _id: profile._id }, { $set: update });
    console.log(`[seed] Filled in blank profile fields: ${Object.keys(update).join(', ')}`);
  }

  await disconnectDB();
}

run().catch((err) => {
  console.error('[seed] failed', err);
  process.exit(1);
});
