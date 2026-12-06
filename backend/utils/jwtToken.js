export const sendToken = (user, statusCode, res, message) => {
  const token = user.getJWTToken();
  const isProduction = process.env.NODE_ENV === "production";
  // The frontend (Vercel) and the API (Render) are different sites, so the
  // session cookie MUST be SameSite=None; Secure or browsers drop it. Set
  // COOKIE_CROSS_SITE=false to run a production build locally over plain HTTP
  // (Secure cookies are never stored on http:// origins).
  const crossSite =
    process.env.COOKIE_CROSS_SITE !== undefined
      ? process.env.COOKIE_CROSS_SITE === "true"
      : isProduction;
  const options = {
    expires: new Date(
      Date.now() + process.env.COOKIE_EXPIRE * 24 * 60 * 60 * 1000
    ),
    httpOnly: true, // never readable from JS — the token travels ONLY in the cookie
    path: "/",
    ...(crossSite ? { secure: true, sameSite: "none" } : { sameSite: "lax" }),
  };

  res.status(statusCode).cookie("token", token, options).json({
    success: true,
    // Sanitized: identity fields only. The bcrypt hash and the raw JWT must
    // never appear in a response body (the cookie carries the token).
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    },
    message,
  });
};
