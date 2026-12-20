export const messages = {
  setup:
    "Sign-in isn’t configured yet. Check the server settings in the setup guide.",
  invalid: "Check your email and password, then try again.",
  email: "Enter a valid email address.",
  password: "Use at least 10 characters for your password.",
  weak: "Choose a stronger password with a mix of letters, numbers and symbols.",
  reused: "Choose a password you haven’t used before.",
  mismatch: "The passwords don’t match. Enter them again.",
  link: "We couldn’t open this link. If you confirmed your email, try signing in. For a password reset, request a fresh link and open it in the same browser.",
  expired: "Request a new reset link and open it in this browser.",
  wait: "Too many attempts. Wait a few minutes before trying again.",
  unavailable:
    "We couldn’t complete that request. Check your connection and try again.",
  name: "Enter a name between 1 and 60 characters.",
  saved: "Profile saved.",
  changed: "Password updated. Sign in with your new password.",
  unconfirmed: "Confirm your email before signing in.",
  signedout: "You’ve signed out.",
};

export function authIssue(error: { code?: string; status?: number }) {
  if (error.status === 429) return "wait";
  switch (error.code) {
    case "invalid_credentials":
      return "invalid";
    case "email_not_confirmed":
      return "unconfirmed";
    case "weak_password":
      return "weak";
    case "otp_expired":
      return "link";
    case "same_password":
      return "reused";
    case "email_address_invalid":
      return "email";
    default:
      return "unavailable";
  }
}
