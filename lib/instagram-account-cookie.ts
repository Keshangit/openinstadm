/**
 * Selected Instagram account for the current browser session.
 *
 * The top-bar switcher writes this cookie. Dashboard pages and account APIs
 * read it so every screen stays on the same account until the user switches
 * again. No maxAge: the cookie lasts for the browser session.
 */
export const INSTAGRAM_ACCOUNT_COOKIE = "instagram_account_id";

export function instagramAccountCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}
