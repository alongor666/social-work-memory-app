import bcrypt from 'bcrypt';

export interface AllowedUser {
  displayName: string;
  studyCodeHash: string;
}

export function getAllowedUsers(): Map<string, AllowedUser> {
  const raw = process.env.SOCIAL_WORK_USERS_JSON;
  if (!raw) return new Map();

  const parsed = JSON.parse(raw) as Record<string, string>;
  return new Map(
    Object.entries(parsed).map(([displayName, studyCodeHash]) => [
      normalizeName(displayName),
      { displayName: normalizeName(displayName), studyCodeHash },
    ]),
  );
}

export function isAllowedDisplayName(displayName: string): boolean {
  return getAllowedUsers().has(normalizeName(displayName));
}

export function verifyAllowedUser(displayName: string, studyCode: string): AllowedUser | null {
  const allowedUser = getAllowedUsers().get(normalizeName(displayName));
  if (!allowedUser) return null;
  return bcrypt.compareSync(studyCode, allowedUser.studyCodeHash) ? allowedUser : null;
}

function normalizeName(value: string): string {
  return value.trim();
}

