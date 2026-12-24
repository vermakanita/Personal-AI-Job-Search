const { paginationSchema } = require('../validators/common');
const ApiError = require('../utils/ApiError');

function parsePagination(req, res, next) {
  const result = paginationSchema.safeParse(req.query);
  if (!result.success) {
    return next(ApiError.badRequest('Invalid pagination parameters'));
  }
  req.pagination = result.data;
  next();
}

module.exports = parsePagination;
