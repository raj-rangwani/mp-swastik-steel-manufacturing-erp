/*
 * The people who may sign in and what each may do. Pure rules;
 * `access-provider.ts` stores the result.
 */
import { check } from "@/operations/core";
import { hashPassword } from "./password";
import { AREA_IDS, AREAS, NO_ACCESS } from "./permissions";
import { TEMPLATES } from "./roles";
import type { Access, Actor, UserProfile } from "./types";

export const USERS_KEY = "mpsd.users.v1";
export const SESSION_KEY = "mpsd.session.v1";

export type Directory = {
  version: 1;
  /** Whether the sign-in page offers one-click cards. */
  quickSignIn: boolean;
  users: UserProfile[];
};

const profile = (id: string, displayName: string, jobTitle: string, loginId: string, password: string, access: Access, isOwner = false): UserProfile => ({
  id,
  displayName,
  jobTitle,
  loginId,
  salt: id,
  passwordHash: hashPassword(id, password),
  canLogin: true,
  isOwner,
  access,
  email: "",
  phone: "",
  address: "",
});

const template = (id: string) => TEMPLATES.find((t) => t.id === id)!.access;

/** The starting profiles. Their passwords are meant to be changed. */
export const seedDirectory = (): Directory => ({
  version: 1,
  quickSignIn: true,
  users: [
    profile("usr-owner", "Company Owner", "Owner / Administrator", "owner", "Owner@123", NO_ACCESS, true),
    profile("usr-purchase", "Purchase Manager", "Purchase Manager", "purchase", "Purchase@123", template("purchase")),
    profile("usr-production", "Production Manager", "Production Manager", "production", "Production@123", template("production")),
    profile("usr-sales", "Sales Manager", "Sales Manager", "sales", "Sales@123", template("sales")),
  ],
});

/** Anything that does not look right falls back to the starting profiles. */
export function parseDirectory(raw: string | null): Directory {
  if (raw === null) return seedDirectory();
  try {
    const data = JSON.parse(raw) as Directory;
    const valid =
      data.version === 1 &&
      Array.isArray(data.users) &&
      data.users.every((u) => u.id && u.displayName && u.loginId && u.passwordHash && u.access) &&
      data.users.some((u) => u.isOwner && u.canLogin);
    return valid ? data : seedDirectory();
  } catch {
    return seedDirectory();
  }
}

export const actorOf = (user: UserProfile): Actor => ({ id: user.id, name: user.displayName, roleName: user.jobTitle });

/** The same answer for a wrong ID and a wrong password. */
export function verify(data: Directory, loginId: string, password: string): UserProfile {
  const user = data.users.find((u) => u.loginId.toLowerCase() === loginId.trim().toLowerCase());
  check(user && user.passwordHash === hashPassword(user.salt, password), "Login ID or password is not correct.");
  check(user.canLogin, "This profile is not allowed to sign in. Please ask the owner.");
  return user;
}

export function userById(data: Directory, id: string): UserProfile {
  const user = data.users.find((u) => u.id === id);
  check(user, "This profile no longer exists.");
  return user;
}

const replace = (data: Directory, next: UserProfile): Directory => ({ ...data, users: data.users.map((u) => (u.id === next.id ? next : u)) });

const checkPassword = (password: string) => check(password.length >= 6, "Password needs at least 6 characters.");

function checkIdentity(data: Directory, id: string, displayName: string, loginId: string) {
  check(displayName.trim(), "Enter the name.");
  check(/^[\w.@-]{3,}$/.test(loginId.trim()), "Login ID needs at least 3 letters or numbers, without spaces.");
  check(!data.users.some((u) => u.id !== id && u.loginId.toLowerCase() === loginId.trim().toLowerCase()), "Another profile already uses this Login ID.");
}

/** Only levels the area actually offers are kept. */
const cleanAccess = (access: Access): Access =>
  Object.fromEntries(AREA_IDS.map((area) => [area, AREAS[area].levels.some((l) => l.level === access[area]) ? access[area] : "none"])) as Access;

export type ProfileInput = Pick<UserProfile, "displayName" | "jobTitle" | "loginId" | "canLogin" | "access"> & {
  /** Blank keeps the current password. */
  password: string;
};

export function saveProfile(data: Directory, input: ProfileInput, id: string | null, newId: string): Directory {
  const existing = id ? userById(data, id) : undefined;
  checkIdentity(data, existing?.id ?? "", input.displayName, input.loginId);
  if (!existing || input.password) checkPassword(input.password);
  const key = existing?.id ?? newId;
  const owner = Boolean(existing?.isOwner);
  const next: UserProfile = {
    email: "",
    phone: "",
    address: "",
    ...existing,
    id: key,
    displayName: input.displayName.trim(),
    jobTitle: input.jobTitle.trim() || "Staff",
    loginId: input.loginId.trim(),
    // The owner can never be locked out or limited.
    canLogin: owner || input.canLogin,
    isOwner: owner,
    access: owner ? NO_ACCESS : cleanAccess(input.access),
    salt: existing?.salt ?? key,
    passwordHash: input.password ? hashPassword(existing?.salt ?? key, input.password) : existing!.passwordHash,
  };
  return existing ? replace(data, next) : { ...data, users: [...data.users, next] };
}

export function removeProfile(data: Directory, id: string): Directory {
  check(!userById(data, id).isOwner, "The owner profile cannot be removed.");
  return { ...data, users: data.users.filter((u) => u.id !== id) };
}

export type OwnDetails = Pick<UserProfile, "displayName" | "email" | "phone" | "address">;

export function saveDetails(data: Directory, id: string, input: OwnDetails): Directory {
  check(input.displayName.trim(), "Enter your name.");
  check(!input.email.trim() || /^\S+@\S+\.\S+$/.test(input.email.trim()), "Enter a valid email address.");
  check(!input.phone.trim() || /^[\d\s+()-]{7,}$/.test(input.phone.trim()), "Enter a valid phone number.");
  return replace(data, {
    ...userById(data, id),
    displayName: input.displayName.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
  });
}

export function changePassword(data: Directory, id: string, current: string, next: string): Directory {
  const user = userById(data, id);
  check(user.passwordHash === hashPassword(user.salt, current), "Current password is not correct.");
  checkPassword(next);
  return replace(data, { ...user, passwordHash: hashPassword(user.salt, next) });
}

export const markSignedIn = (data: Directory, id: string, now: string) => replace(data, { ...userById(data, id), lastLoginAt: now });
