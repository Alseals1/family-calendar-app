import type { MemberColorId } from "@/lib/colors/palette";

export const APP_NAME = "Family Calendar";
export const APP_DESCRIPTION = "A private calendar for your family.";

export const AUTH_COPY = {
  registerTitle: "Create your account",
  loginTitle: "Log in",
  fullNameLabel: "Full name",
  emailLabel: "Email",
  passwordLabel: "Password",
  registerSubmit: "Create account",
  registerPending: "Creating account…",
  loginSubmit: "Log in",
  loginPending: "Logging in…",
  nameRequired: "Enter your name.",
  nameTooLong: "Use 100 characters or fewer.",
  emailInvalid: "Enter a valid email address.",
  emailTooLong: "Use 254 characters or fewer.",
  passwordTooShort: "Use at least 8 characters.",
  passwordTooLong: "Use 72 characters or fewer.",
  passwordRequired: "Enter your password.",
  registerFailed: "We could not create the account. Try again.",
  checkEmailTitle: "Check your email",
  checkEmailBody: "If this address can be registered, we sent a confirmation link to",
  invalidCredentials: "Email or password is incorrect.",
  emailNotConfirmed: "Confirm your email first.",
  loginFailed: "We could not log you in. Try again.",
  confirmInvalid: "That confirmation link is invalid or expired.",
  forgotPasswordLink: "Forgot your password?",
  forgotPasswordTitle: "Reset your password",
  forgotPasswordIntro: "Enter your email and we will send you a link to choose a new password.",
  forgotPasswordSubmit: "Send reset link",
  forgotPasswordPending: "Sending…",
  resetEmailSentBody: "If an account exists for this address, we sent a reset link to",
  resetRequestFailed: "We could not send the email. Try again.",
  resetLinkInvalid: "That reset link is invalid or expired. Request a new one.",
  backToLogin: "Back to log in",
  resetPasswordTitle: "Choose a new password",
  newPasswordLabel: "New password",
  resetPasswordSubmit: "Save new password",
  resetPasswordPending: "Saving…",
  samePassword: "Use a different password from your current one.",
  resetFailed: "We could not change your password. Request a new reset link.",
  passwordResetDone: "Your password was changed. Log in with your new password.",
  haveAccount: "Already have an account?",
  noAccount: "New here?",
  onboardingHeading: "Set up your family",
  logoutLabel: "Log out",
} as const;

export const NAV_COPY = {
  mainLabel: "Main",
  home: "Home",
  calendar: "Calendar",
  family: "Family",
  settings: "Settings",
} as const;

export const SHELL_COPY = {
  comingSoonTitle: "Coming soon",
  homeEmptyBody: "Today's schedule and upcoming events will appear here.",
  calendarEmptyBody: "Your family's calendar will appear here.",
  settingsEmptyBody: "Account, profile and calendar preferences will appear here.",
} as const;

export const FAMILY_COPY = {
  onboardingIntro: "Name your family and choose how you appear on the calendar.",
  familyNameLabel: "Family name",
  displayNameLabel: "Your name",
  colorLabel: "Your color",
  submit: "Create family",
  pending: "Creating family…",
  familyNameRequired: "Enter a family name.",
  familyNameTooLong: "Use 80 characters or fewer.",
  displayNameRequired: "Enter your name.",
  displayNameTooLong: "Use 80 characters or fewer.",
  colorRequired: "Pick a color.",
  createFailed: "We could not create the family. Try again.",
  familyHeading: NAV_COPY.family,
  adultsHeading: "Adults",
  ownerLabel: "Owner",
} as const;

/** Invitations (T08). Error keys match the messages the invitation RPCs raise. */
export const INVITE_COPY = {
  // The /invite/<token> page
  landingHeading: "You're invited",
  landingBody:
    "Someone invited you to share their family calendar. Create an account or log in with the email address the invitation was sent to.",
  createAccount: "Create an account",
  logIn: "Log in",
  invalidLink: "This invitation link isn't valid.",
  alreadyInFamilyHeading: "You already belong to a family",
  alreadyInFamilyBody: "An account can belong to only one family.",
  goToCalendar: "Go to your calendar",
  acceptHeading: "Join the family",
  acceptIntro: "Choose how you appear on the family calendar.",
  signedInAs: "Signed in as",
  useDifferentAccount: "Use a different account",
  acceptSubmit: "Accept invitation",
  acceptPending: "Joining…",
  acceptedToast: "Invitation accepted",
  // The Family screen
  inviteHeading: "Invite your spouse",
  inviteIntro: "Create a link for the other adult in your family. It works once and expires in 7 days.",
  emailLabel: "Their email",
  inviteSubmit: "Create invite link",
  invitePending: "Creating link…",
  sentToast: "Invitation sent",
  linkLabel: "Invite link",
  linkNote: "We don't send emails. Copy this link and send it yourself.",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  familyFull: "Your family has two adults, the most allowed.",
  pendingHeading: "Pending invitations",
  revoke: "Revoke",
  confirmRevoke: "Confirm revoke",
  cancel: "Cancel",
  revokedToast: "Invitation revoked",
  revokeFailed: "We could not revoke the invitation. Try again.",
  genericError: "Something went wrong with the invitation. Try again.",
  errors: {
    invitation_not_found: "This invitation link isn't valid. Ask for a new one.",
    invitation_wrong_email:
      "This invitation was sent to a different email address. Log in with that address to accept it.",
    invitation_used: "This invitation has already been used.",
    invitation_revoked: "This invitation was cancelled. Ask for a new one.",
    invitation_expired: "This invitation has expired. Ask for a new one.",
    already_in_family: "You already belong to a family.",
    family_full: "This family already has two adults.",
    already_member: "That person is already in your family.",
    invalid_email: "Enter a valid email address.",
    not_family_adult: "Only an adult in a family can invite.",
  },
} as const;

export type InvitationErrorKey = keyof typeof INVITE_COPY.errors;

export const COLOR_NAMES: Record<MemberColorId, string> = {
  blue: "Blue",
  green: "Green",
  orange: "Orange",
  purple: "Purple",
  red: "Red",
  teal: "Teal",
  pink: "Pink",
  amber: "Amber",
};

export const EVENT_COPY = {
  titleRequired: "Enter a title.",
  titleTooLong: "Use 200 characters or fewer.",
  descriptionTooLong: "Use 5000 characters or fewer.",
  locationTooLong: "Use 300 characters or fewer.",
  timeInvalid: "Enter a valid date and time.",
  endBeforeStart: "End must be after start.",
  allDayInvalid: "All-day events must start and end at midnight.",
  visibilityInvalid: "Choose who can see this event.",
  invalidMember: "Choose members of your family.",
  notSignedIn: "Log in again to continue.",
  noFamily: "Set up your family first.",
  notFound: "This event no longer exists.",
  forbidden: "You can only change your own events and family events.",
  visibilityLocked: "Only the person who created this event can change who sees it.",
  saveFailed: "We could not save the event. Try again.",
  assignmentsFailed: "The event was saved, but its members could not be updated. Try again.",
  deleteFailed: "We could not delete the event. Try again.",
} as const;
