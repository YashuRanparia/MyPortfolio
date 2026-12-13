// Admin credentials come from deployment env (ADMIN_EMAIL / ADMIN_PASSWORD), not the database.
// A JS loop avoids an early exit, so response time does not depend on which part was wrong.
const safeEqual = (a: string, b: string) => {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
};

export const adminEmail = () => (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
const adminPassword = () => process.env.ADMIN_PASSWORD ?? '';

export const adminConfigured = () => !!adminEmail() && !!adminPassword();

// Used by "disable 2FA", where the email is already known.
export function verifyAdminPassword(password: string) {
  const expected = adminPassword();
  return !!expected && safeEqual(password, expected);
}

export function verifyAdminLogin(email: string, password: string) {
  const configured = adminConfigured();
  const emailOk = safeEqual(email, adminEmail());
  const passOk = safeEqual(password, adminPassword());
  return configured && emailOk && passOk;
}
