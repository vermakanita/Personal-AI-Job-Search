const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/ApiResponse');
const dashboardService = require('../services/dashboardService');

const getSummary = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const summary = await dashboardService.getSummary(req.user.id, { from, to });
  sendSuccess(res, 200, summary);
});

const getActivity = asyncHandler(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const activity = await dashboardService.getRecentActivity(req.user.id, limit);
  sendSuccess(res, 200, activity);
});

const getUpcoming = asyncHandler(async (req, res) => {
  const upcoming = await dashboardService.getUpcoming(req.user.id);
  sendSuccess(res, 200, upcoming);
});

module.exports = { getSummary, getActivity, getUpcoming };
