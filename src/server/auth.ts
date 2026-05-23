import bcrypt from 'bcrypt';

export interface AllowedUser {
  displayName: string;
  studyCodeHash: string;
}

const allowedUsers = parseAllowedUsers(process.env.SOCIAL_WORK_USERS_JSON);

export function getAllowedUsers(): Map<string, AllowedUser> {
  return allowedUsers;
}

export function isAllowedDisplayName(displayName: string): boolean {
  return allowedUsers.has(normalizeName(displayName));
}

export function verifyAllowedUser(displayName: string, studyCode: string): AllowedUser | null {
  const allowedUser = allowedUsers.get(normalizeName(displayName));
  if (!allowedUser) return null;
  return bcrypt.compareSync(studyCode, allowedUser.studyCodeHash) ? allowedUser : null;
}

function parseAllowedUsers(raw: string | undefined): Map<string, AllowedUser> {
  if (!raw) return new Map();

  const parsed = JSON.parse(raw) as Record<string, string>;
  return new Map(
    Object.entries(parsed).map(([displayName, studyCodeHash]) => [
      normalizeName(displayName),
      { displayName: normalizeName(displayName), studyCodeHash },
    ]),
  );
}

function normalizeName(value: string): string {
  return value.trim();
}
