import { generateSecret, generateURI, verifySync } from 'otplib';
import QRCode from 'qrcode';

export const newSecret = () => generateSecret();
// otplib throws on tokens that aren't 6 digits; a bad code must be a plain "invalid", not a 500.
export const checkCode = (secret: string, token: string) => {
  const t = token.replace(/\s/g, '');
  return /^\d{6}$/.test(t) && verifySync({ secret, token: t }).valid;
};
export async function qrFor(email: string, secret: string) {
  return QRCode.toDataURL(generateURI({ issuer: 'Constellation', label: email, secret }));
}
