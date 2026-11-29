const crypto = require("crypto");
const { promisify } = require("util");

const scrypt = promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString("hex")}`;
}

async function verifyPassword(password, savedHash) {
  if (!savedHash) return false;
  const [salt, savedKey] = savedHash.split(":");
  const key = await scrypt(password, salt, 64);
  const expected = Buffer.from(savedKey, "hex");
  return expected.length === key.length && crypto.timingSafeEqual(expected, key);
}

module.exports = { hashPassword, verifyPassword };
