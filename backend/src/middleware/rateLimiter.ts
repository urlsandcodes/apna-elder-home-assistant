import rateLimit from "express-rate-limit";

export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "Too many requests from this IP. Please try again after 15 minutes.",
    },
  },
});

export const voiceRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "VOICE_RATE_LIMIT_EXCEEDED",
      message: "Aap thoda jaldi-jaldi bol rahe hain. Kripya 1 minute ruk kar dobara bolein.",
      spokenResponse: "Aap thoda jaldi-jaldi bol rahe hain. Kripya thoda ruk kar dobara bolein.",
    },
  },
});
