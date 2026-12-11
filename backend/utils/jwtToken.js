// Cookie attributes for the session. Kept in one place so setting and clearing
// the cookie always agree — a browser will not clear a cookie whose attributes
// do not match the ones it was stored with.
//
// COOKIE_CROSS_SITE=true -> SameSite=None; Secure, for a frontend and API on
// different sites. Browsers that block third-party cookies drop that cookie,
// which is why the recommended deployment routes /api through the frontend
// origin (see frontend/vercel.json) and leaves this false: the cookie is then
// first-party and SameSite=Lax works everywhere.
const cookieAttributes = () => {
  const isProduction = process.env.NODE_ENV === "production";
  const crossSite =
    process.env.COOKIE_CROSS_SITE !== undefined
      ? process.env.COOKIE_CROSS_SITE === "true"
      : isProduction;
  return {
    httpOnly: true, // never readable from JS — the token travels ONLY in the cookie
    path: "/",
    ...(crossSite ? { secure: true, sameSite: "none" } : { sameSite: "lax" }),
  };
};

export const clearTokenCookie = (res) => res.clearCookie("token", cookieAttributes());

export const sendToken = (user, statusCode, res, message) => {
  const token = user.getJWTToken();
  const options = {
    expires: new Date(
      Date.now() + process.env.COOKIE_EXPIRE * 24 * 60 * 60 * 1000
    ),
    ...cookieAttributes(),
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
