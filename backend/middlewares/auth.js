import { User } from "../models/userSchema.js";
import { catchAsyncErrors } from "./catchAsyncError.js";
import ErrorHandler from "./error.js";
import jwt from "jsonwebtoken";

// Public pages may still want to know who is asking (for example, to let an
// owner preview a private draft). A missing or bad token is not an error here.
export const optionalAuth = async (req, res, next) => {
  const { token } = req.cookies;
  if (!token) return next();
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);
    req.user = await User.findById(decoded.id);
  } catch {
    req.user = undefined;
  }
  next();
};

export const isAuthenticated = catchAsyncErrors(async (req, res, next) => {
  const { token } = req.cookies;
  if (!token) {
    return next(new ErrorHandler("User Not Authorized", 401));
  }
  const decoded = jwt.verify(token, process.env.JWT_SECRET_KEY);

  req.user = await User.findById(decoded.id);

  // Valid token but the account no longer exists
  if (!req.user) {
    return next(new ErrorHandler("User Not Authorized", 401));
  }

  next();
});
