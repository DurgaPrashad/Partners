export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://partners.momar.si").replace(
  /\/+$/,
  "",
);

/** "partners.momar.si" — used in printed text such as the PDF footer. */
export const APP_HOST = APP_URL.replace(/^https?:\/\//, "");

export function verifyUrl(code: string): string {
  return `${APP_URL}/verify/${code}`;
}

export function verifyLabel(code: string): string {
  return `${APP_HOST}/verify/${code}`;
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}
