const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');

const authRoutes = require('./authRoutes');
const profileRoutes = require('./profileRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const companyRoutes = require('./companyRoutes');
const jobRoutes = require('./jobRoutes');
const recruiterRoutes = require('./recruiterRoutes');
const applicationRoutes = require('./applicationRoutes');
const emailRoutes = require('./emailRoutes');
const interviewRoutes = require('./interviewRoutes');
const interviewQuestionRoutes = require('./interviewQuestionRoutes');
const reminderRoutes = require('./reminderRoutes');
const resumeRoutes = require('./resumeRoutes');
const integrationRoutes = require('./integrationRoutes');
const discoveryRoutes = require('./discoveryRoutes');
const quickApplyRoutes = require('./quickApplyRoutes');

const router = express.Router();

router.get('/health', (req, res) => res.json({ success: true, data: { status: 'ok', time: new Date().toISOString() } }));

// Auth routes manage their own login/registration access; everything else
// below requires a valid session.
router.use('/auth', authRoutes);

router.use(apiLimiter);
router.use(requireAuth);

router.use('/profile', profileRoutes);
router.use('/settings', profileRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/companies', companyRoutes);
router.use('/jobs', jobRoutes);
router.use('/recruiters', recruiterRoutes);
router.use('/applications', applicationRoutes);
router.use('/emails', emailRoutes);
router.use('/interviews', interviewRoutes);
router.use('/interview-questions', interviewQuestionRoutes);
router.use('/reminders', reminderRoutes);
router.use('/resumes', resumeRoutes);
router.use('/integrations', integrationRoutes);
router.use('/discovery', discoveryRoutes);
router.use('/quick-apply', quickApplyRoutes);

module.exports = router;
