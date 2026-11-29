const crypto = require("crypto");

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const sign = (value) => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters.");
  }
  return crypto.createHmac("sha256", process.env.JWT_SECRET).update(value).digest("base64url");
};

function createToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({ sub: user.id, name: user.name, email: user.email, iat: now, exp: now + 60 * 60 * 24 * 7 });
  const input = `${header}.${payload}`;
  return `${input}.${sign(input)}`;
}

function readToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const input = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(sign(input));
  const actual = Buffer.from(parts[2]);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return payload.exp > Math.floor(Date.now() / 1000) ? payload : null;
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const token = req.headers.authorization?.startsWith("Bearer ")
    ? req.headers.authorization.slice(7)
    : "";
  const payload = token && readToken(token);
  if (!payload) return res.status(401).json({ message: "Please sign in to continue." });
  req.user = { id: payload.sub, name: payload.name || "", email: payload.email || "" };
  next();
}

module.exports = { createToken, requireAuth };

