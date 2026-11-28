export const isMock = () => process.env.MOCK_BACKEND === "1" && process.env.NODE_ENV !== "production";

export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See docs/SETUP.md.`);
  return v;
}

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/photoslibrary.appendonly",
  "https://www.googleapis.com/auth/photoslibrary.readonly.appcreateddata",
];

export const SESSION_COOKIE = "dd_session";
/** Stay signed in on the phone for a year; Google access is refreshed silently. */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 365;
