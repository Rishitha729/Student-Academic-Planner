const express = require("express");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const { hashPassword, verifyPassword } = require("../services/passwordService");
const { createToken, requireAuth } = require("../middleware/auth");

const router = express.Router();
const googleClient = new OAuth2Client();
const POLICY_VERSION = "2026-11-29";

async function sendResetLink(user, url) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    if (process.env.NODE_ENV === "production") {
      console.error("Password reset email is unavailable because SMTP is not configured.");
      return false;
    }
    console.info(`Password reset link for ${user.email}: ${url}`);
    return true;
  }
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT || 587),
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  await transporter.sendMail({
    from: SMTP_FROM || SMTP_USER,
    to: user.email,
    subject: "Reset your Studyspace password",
    text: `Use this link within one hour to reset your password: ${url}`,
    html: `<p>Use this link within one hour to reset your Studyspace password:</p><p><a href="${url}">Reset password</a></p>`,
  });
  return true;
}

router.post("/register", async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!name || !email || password.length < 8) {
      return res.status(400).json({ message: "Enter your name, a valid email, and a password with at least 8 characters." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Enter a valid email address." });
    }
    if (req.body.policyAccepted !== true) {
      return res.status(400).json({ message: "Accept the User Policy and acknowledge the Privacy Policy to create an account." });
    }
    if (await User.exists({ email })) return res.status(409).json({ message: "An account with this email already exists." });
    const user = await User.create({
      name,
      email,
      passwordHash: await hashPassword(password),
      policyAcceptedAt: new Date(),
      policyVersion: POLICY_VERSION,
    });
    return res.status(201).json({ token: createToken(user), user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }
    return res.json({ token: createToken(user), user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    next(error);
  }
});

router.post("/forgot-password", async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Enter a valid email address." });
    }
    const user = await User.findOne({ email });
    if (user) {
      const token = crypto.randomBytes(32).toString("hex");
      user.passwordResetTokenHash = crypto.createHash("sha256").update(token).digest("hex");
      user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();
      const frontendUrl = (process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:5173").replace(/\/$/, "");
      await sendResetLink(user, `${frontendUrl}/?resetToken=${encodeURIComponent(token)}`);
    }
    return res.json({ message: "If an account exists for that email, password reset instructions have been sent." });
  } catch (error) {
    next(error);
  }
});

router.post("/reset-password", async (req, res, next) => {
  try {
    const token = String(req.body.token || "");
    const password = String(req.body.password || "");
    if (password.length < 8) return res.status(400).json({ message: "Your new password must have at least 8 characters." });
    if (!/^[a-f0-9]{64}$/i.test(token)) return res.status(400).json({ message: "This reset link is invalid or expired. Request a new one." });
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOne({ passwordResetTokenHash: tokenHash, passwordResetExpires: { $gt: new Date() } }).select("+passwordHash +passwordResetTokenHash +passwordResetExpires");
    if (!user) return res.status(400).json({ message: "This reset link is invalid or expired. Request a new one." });
    user.passwordHash = await hashPassword(password);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpires = undefined;
    await user.save();
    return res.json({ message: "Password updated. You can now sign in." });
  } catch (error) {
    next(error);
  }
});

router.post("/google", async (req, res, next) => {
  try {
    if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ message: "Google sign-in is not configured yet." });
    const credential = String(req.body.credential || "");
    if (!credential) return res.status(400).json({ message: "Google sign-in credential is missing." });
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
    const claims = ticket.getPayload();
    if (!claims?.email || !claims.email_verified) return res.status(401).json({ message: "Google did not verify this email address." });
    const email = claims.email.trim().toLowerCase();
    let user = await User.findOne({ email }).select("+passwordHash");
    if (!user) {
      if (req.body.policyAccepted !== true) {
        return res.status(400).json({ message: "Choose Create account and accept the User Policy and Privacy Policy before creating a Google account." });
      }
      try {
        user = await User.create({
          name: claims.name || email.split("@")[0],
          email,
          policyAcceptedAt: new Date(),
          policyVersion: POLICY_VERSION,
        });
      } catch (error) {
        if (error.code !== 11000) throw error;
        user = await User.findOne({ email }).select("+passwordHash");
      }
    }
    return res.json({ token: createToken(user), user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    next(error);
  }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select("name email");
    if (!user) return res.status(401).json({ message: "Your session is no longer valid." });
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    next(error);
  }
});

router.patch("/me", requireAuth, async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: "Enter a name and a valid email address." });
    }
    const user = await User.findById(req.user.id).select("+passwordHash");
    if (req.body.newPassword) {
      if (user.passwordHash && (!req.body.currentPassword || !(await verifyPassword(req.body.currentPassword, user.passwordHash)))) {
        return res.status(400).json({ message: "Your current password is incorrect." });
      }
      if (String(req.body.newPassword).length < 8) {
        return res.status(400).json({ message: "Your new password must have at least 8 characters." });
      }
      user.passwordHash = await hashPassword(String(req.body.newPassword));
    }
    user.name = name;
    user.email = email;
    await user.save();
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    next(error);
  }
});

module.exports = router;



