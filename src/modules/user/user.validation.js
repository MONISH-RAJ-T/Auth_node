const { z } = require('zod');
const { ApiError } = require('../../middleware/error.middleware');

const userIdParamSchema = z.object({
  userId: z.string().uuid()
});

function validateParams(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      return next(new ApiError(400, 'Invalid route parameters', result.error.flatten()));
    }

    req.params = result.data;
    return next();
  };
}

module.exports = {
  userIdParamSchema,
  validateParams
};