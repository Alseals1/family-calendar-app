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
  currentPasswordLabel: "Current password",
  currentPasswordRequired: "Enter your current password.",
  currentPasswordWrong: "That is not your current password.",
  changePasswordFailed: "We could not change your password. Try again.",
} as const;

export const NAV_COPY = {
  mainLabel: "Main",
  home: "Home",
  calendar: "Calendar",
  family: "Family",
  settings: "Settings",
} as const;

export const HOME_COPY = {
  membersHeading: "Family",
  todayHeading: "Today",
  upcomingHeading: "Next 7 days",
  noEventsToday: "Nothing on today.",
  noEventsUpcoming: "Nothing in the next 7 days.",
  emptyTitle: "Nothing planned this week",
  emptyBody: "Events for today and the next 7 days will show here.",
  // The Family Pulse bar and the now line (shared components, first used by the wall display)
  pulseLabel: "Today by person",
  pulseFamily: "Family",
  pulseYou: "You",
  pulseColumn: (name: string, count: number) => `${name}, ${count} ${count === 1 ? "event" : "events"} today`,
  nowLine: (time: string) => `Now, ${time}`,
} as const;

export const SHELL_COPY = {
  calendarEmptyBody: "Your family's calendar will appear here.",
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
  cancel: "Cancel",
  // Children (T09)
  childrenHeading: "Children",
  childrenEmpty: "No children yet. Add your children to give them their own color on the calendar.",
  addChild: "Add a child",
  addChildSubmit: "Add child",
  saveChild: "Save",
  savingChild: "Saving…",
  editChild: "Edit",
  deleteChild: "Delete",
  confirmDelete: "Confirm delete",
  deleteChildPrompt: "Delete this child? Their profile and photo are removed.",
  childNameLabel: "Child's name",
  childNameRequired: "Enter the child's name.",
  childNameTooLong: "Use 80 characters or fewer.",
  childColorLabel: "Color",
  photoLabel: "Photo (optional)",
  photoHint: "JPEG, PNG or WebP, up to 1 MB.",
  photoTooBig: "Use a photo of 1 MB or less.",
  photoWrongType: "Use a JPEG, PNG or WebP photo.",
  photoUploadFailed: "We could not upload the photo. Try again.",
  childSaveFailed: "We could not save the child. Try again.",
  childDeleteFailed: "We could not delete the child. Try again.",
  childAddedToast: "Child added",
  childSavedToast: "Child saved",
  childDeletedToast: "Child deleted",
  // Adults (T09)
  changeColor: "Change color",
  saveColor: "Save color",
  colorSavedToast: "Color saved",
  colorSaveFailed: "We could not save your color. Try again.",
  profileSaveFailed: "We could not save your profile. Try again.",
  renameFailed: "We could not rename the family. Try again.",
  removeAdult: "Remove",
  confirmRemove: "Confirm remove",
  removeAdultPrompt:
    "Remove this person from the family? Their private and shared events are deleted. Family events stay.",
  adultRemovedToast: "Removed from the family",
  leaveFamily: "Leave family",
  confirmLeave: "Confirm leave",
  leavingFamily: "Leaving…",
  /** What the leave confirm says, by case (D-15). Chosen by `leaveCase`. */
  leaveConfirm: {
    member:
      "You will leave this family. Your private and shared events in it are deleted. Family events stay.",
    handover: (otherAdultName: string) =>
      `You will leave this family. Your private and shared events in it are deleted. Family events stay. ${otherAdultName} becomes the family owner.`,
    last: "You are the only adult. If you leave, the family is deleted for good, including the children's profiles and photos and all family events. This cannot be undone.",
  },
} as const;

/** Messages for the remove and leave RPC errors. Keys are the messages the RPCs raise. */
export const MEMBER_ERRORS = {
  not_family_owner: "Only the family owner can remove someone.",
  not_family_adult: "You are not an adult in a family.",
  member_not_found: "That person is no longer in your family.",
  member_not_adult: "Children are deleted from the Children list.",
  cannot_remove_self: "To leave the family, use Leave family.",
  leave_case_changed: "Your family changed while this page was open. Look at the updated page, then try again.",
  generic: "Something went wrong. Try again.",
} as const;

/** The keys the remove/leave RPCs raise. `leave_case_changed` comes from the action, not an RPC. */
export type MemberErrorKey = Exclude<keyof typeof MEMBER_ERRORS, "generic" | "leave_case_changed">;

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
  titleLabel: "Title",
  startDateLabel: "Start date",
  startTimeLabel: "Start time",
  endDateLabel: "End date",
  endTimeLabel: "End time",
  allDayLabel: "All day",
  locationLabel: "Location",
  descriptionLabel: "Description",
  membersLabel: "Assigned to",
  visibilityLabel: "Who can see this",
  newEventButton: "New event",
  save: "Save",
  saving: "Saving…",
  cancel: "Cancel",
  close: "Close",
  edit: "Edit",
  delete: "Delete",
  createTitle: "New event",
  editTitle: "Edit event",
  detailsTitle: "Event details",
  deleteConfirmTitle: "Delete this event?",
  deleteConfirmBody: "This can't be undone.",
  deleteConfirm: "Delete event",
  deleting: "Deleting…",
  created: "Event created",
  updated: "Event updated",
  deleted: "Event deleted",
  allDay: "All day",
  noMembers: "No one assigned",
  seriesNeedsScope: "This event repeats. Choose which events to change.",
} as const;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st, 22nd … 31st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const suffix = ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix}`;
}

/** Recurring events (T21, #76; D-20, D-24, D-27). */
export const REPEAT_COPY = {
  fieldLabel: "Repeat",
  none: "Does not repeat",
  weeklyOn: (weekday: number) => `Weekly on ${WEEKDAYS[weekday]}`,
  monthlyOn: (day: number) => `Monthly on day ${day}`,
  untilLabel: "Ends on",
  untilHint: "Optional. The last day it can happen.",
  skipHint: (day: number) => `Months without a ${ordinal(day)} are skipped.`,
  scopes: { this: "This event", following: "This and following events", all: "All events" },
  editScopeTitle: "Edit recurring event",
  deleteScopeTitle: "Delete recurring event",
  cancelled: "Cancelled",
  cancelledToast: "Event cancelled",
  /** The end of an occurrence's accessible name, after its time. */
  repeatsLabel: { weekly: "repeats weekly", monthly: "repeats monthly" },
  weekdayName: (weekday: number) => WEEKDAYS[weekday],
  summary: (rule: "weekly" | "monthly", weekday: number, day: number, until: string | null) =>
    `${rule === "weekly" ? `Repeats weekly on ${WEEKDAYS[weekday]}` : `Repeats monthly on day ${day}`}${
      until ? ` until ${until}` : ""
    }`,
  timeZoneInvalid: "We could not tell your time zone. Reload the page and try again.",
  untilInvalid: "Enter a valid end date.",
  untilBeforeStart: "The end date must be on or after the start date.",
  weeklyTooLong: "An event that repeats weekly can last up to 7 days.",
  monthlyTooLong: "An event that repeats monthly can last up to 28 days.",
  occurrenceTooLong: "This event is too long for how often it repeats.",
  notAnOccurrence: "This event changed. Close it and try again.",
  scopeThisSeriesFields: "Who can see it and how it repeats can only change for this and following events or all events.",
  occurrenceCancelled: "This event was cancelled and can't be changed.",
  seriesEnded: "This series has ended. Edit a single event instead.",
} as const;

export const SETTINGS_COPY = {
  accountTitle: "Account",
  profileTitle: "Profile",
  preferencesTitle: "Calendar preferences",
  familyTitle: "Family",
  emailLabel: "Email",
  changePasswordTitle: "Change password",
  changePasswordSubmit: "Change password",
  changePasswordPending: "Changing…",
  passwordChangedToast: "Password changed",
  profileSubmit: "Save profile",
  profilePending: "Saving…",
  profileSavedToast: "Profile saved",
  weekStartsOnLabel: "Week starts on",
  sunday: "Sunday",
  monday: "Monday",
  defaultViewLabel: "Default view",
  preferencesSubmit: "Save preferences",
  preferencesPending: "Saving…",
  preferencesSavedToast: "Preferences saved",
  preferencesSaveFailed: "We could not save your preferences. Try again.",
  weekStartsOnInvalid: "Choose Sunday or Monday.",
  defaultViewInvalid: "Choose Month, Week or Agenda.",
  familyNameSubmit: "Rename family",
  familyNamePending: "Saving…",
  familyRenamedToast: "Family renamed",
  renameOwnerOnly: "Only the owner can rename the family.",
} as const;

/** Calendar subscriptions (T23, #78; D-26, D-31..D-34). */
export const FEED_COPY = {
  sectionTitle: "Calendar subscriptions",
  sectionDescription:
    "Add a school or activity calendar by its link. Its events show on the family calendar for every adult, and can't be edited here.",
  nameLabel: "Name",
  urlLabel: "Calendar link",
  urlHint: "Starts with https://, http:// or webcal://. Only you can see it.",
  duplicateHint: "Check that your family doesn't already have this calendar. Adding it again shows every event twice.",
  addSubmit: "Add calendar",
  addPending: "Adding…",
  addedToast: "Calendar added",
  addedNoEventsToast:
    "Calendar added, but no events came in. We look for events from the past 60 days to about a year ahead.",
  /** The calendar is saved, but its first refresh failed. `reason` is a full sentence. */
  addedUnread: (reason: string) =>
    `The calendar was saved, but we could not read it. ${reason} If the link is wrong, remove the calendar and add the right link.`,
  nameRequired: "Enter a name.",
  nameTooLong: "Use 80 characters or fewer.",
  urlInvalid: "Enter a calendar link that starts with https://, http:// or webcal://.",
  addFailed: "We could not add this calendar. Try again.",
  tooManyFeeds: "Your family has 10 calendars. Remove one to add another.",
  alreadyAdded: (name: string) => `You already added this link. It is in your list as ${name}.`,
  notSignedIn: "Log in again to continue.",
  noFamily: "Set up your family first.",
  notFound: "This calendar no longer exists.",
  notYours: "Only the person who added this calendar can change it.",
  refreshNow: "Refresh now",
  refreshing: "Refreshing…",
  refreshedToast: "Calendar refreshed",
  refreshFailed: "We could not refresh this calendar. Try again.",
  tooSoon: (minutes: number) =>
    `You can refresh this calendar again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
  rename: "Rename",
  renameLabel: (name: string) => `Rename ${name}`,
  renameSubmit: "Save name",
  renamePending: "Saving…",
  renamedToast: "Calendar renamed",
  renameFailed: "We could not rename this calendar. Try again.",
  cancel: "Cancel",
  remove: "Remove",
  removeLabel: (name: string) => `Remove ${name}`,
  removeConfirmTitle: "Remove this calendar?",
  removeConfirmBody: (name: string) =>
    `${name} and all of its events will be removed from the family calendar for everyone.`,
  removeConfirm: "Remove calendar",
  removing: "Removing…",
  removedToast: "Calendar removed",
  removeFailed: "We could not remove this calendar. Try again.",
  emptyTitle: "No calendar subscriptions yet",
  emptyBody: "Add a school or club calendar link to bring its events in.",
  addedBy: (name: string) => `Added by ${name}`,
  lastRefreshedLabel: "Last refreshed",
  neverRefreshed: "Not refreshed yet",
  /** One plain sentence per stable error key (calendar_feeds.last_error). Keys are literals so this file has no imports. */
  errors: {
    unreachable: "We could not reach this calendar. Check the link, or try again later.",
    blocked_address: "This link points to a private network address, so it can't be used.",
    too_large: "This calendar is too large to import (over 5 MB).",
    not_a_calendar: "This link did not return a calendar file.",
    timeout: "The calendar took too long to respond. Try again later.",
    too_many_events: "This calendar has too many events to import (more than 2,000).",
    http_error: "The calendar's website returned an error. Check the link, or try again later.",
    invalid_url: "This link can't be used. Use one that starts with https://, http:// or webcal://.",
  } satisfies Record<
    | "unreachable"
    | "blocked_address"
    | "too_large"
    | "not_a_calendar"
    | "timeout"
    | "too_many_events"
    | "http_error"
    | "invalid_url",
    string
  >,
  sourceLabel: "Source",
  importedFrom: (name: string) => `Imported from ${name}`,
  /** The end of an imported event's accessible name (spec criterion 4). */
  importedFromLabel: (name: string) => `imported from ${name}`,
  importedReadOnly: "This event comes from a subscribed calendar and can't be changed here.",
  assignHint: "Applies to every date of this event.",
  assignSave: "Save",
  assignPending: "Saving…",
  assignedToast: "Assignments saved",
} as const;

/** Wall display links in Settings, and the display itself (T34). */
export const DISPLAY_COPY = {
  // Settings
  title: "Wall display",
  intro:
    "Show your family calendar on a kitchen tablet, without anyone logging in on it. A display shows Family events only, never Private or Shared ones.",
  labelLabel: "Display name",
  labelRequired: "Enter a name for the display.",
  labelTooLong: "Use 40 characters or fewer.",
  create: "Create display link",
  creating: "Creating link…",
  limitHint: "Your family has 3 display links, the most allowed. Revoke one to create another.",
  createdTitle: "Your display link",
  createdIntro: "Open this link on the tablet. We show it only once, so copy it now.",
  linkLabel: "Display link",
  linkWarning: "Anyone with this link can see your Family events. Revoke it if a device is lost.",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  done: "Done",
  createdBy: (name: string, date: string) => `Created by ${name} · ${date}`,
  lastSeen: (when: string) => `Last seen: ${when}`,
  never: "Never",
  formerMember: "A former member",
  revoke: "Revoke",
  revoking: "Revoking…",
  revokeNamed: (label: string) => `Revoke ${label}`,
  revokeTitle: (label: string) => `Revoke ${label}?`,
  revokeBody: "The display stops showing your calendar. To use it again, create a new link.",
  cancel: "Cancel",
  revokedToast: "Display link revoked",
  genericError: "Something went wrong with the display link. Try again.",
  errors: {
    no_family: "Only an adult in a family can create a display link.",
    display_label_invalid: "Enter a name of 1 to 40 characters.",
    display_link_limit: "Your family already has 3 display links. Revoke one first.",
    display_link_not_found: "This display link was already revoked.",
  },
  // The display
  loading: "Loading the calendar…",
  loadFailed: "We can't load the calendar. Check the Wi-Fi and the tablet's date and time. Trying again soon.",
  unavailable: "This display link no longer works. Ask an adult to create a new one in Settings.",
  nothingElseToday: "Nothing else today",
  showAll: "Show all",
  moreBelow: "More below",
  moreAllDay: (n: number) => `+${n} more all day`,
  familyOnly: "Family events only",
  updated: (time: string) => `Updated ${time}`,
  offline: (time: string) => `Offline, showing ${time}`,
} as const;

// T24 (#79): reminders. An event and its time, nothing else: no nagging and no guilt wording (D-43).
export const REMINDER_COPY = {
  // Notifications. The first line is also a literal in public/sw.js; a test compares the two.
  fallback: "You have an event coming up",
  privateEvent: "Private event",
  allDay: "all day",
  eventLine: (title: string, when: string) => `${title}, ${when}`,
  digestTitle: (count: number) => `Today: ${count} ${count === 1 ? "event" : "events"}`,
  digestMore: (count: number) => `${count} more`,
  // Settings
  title: "Reminders",
  intro: "Choose how you hear about events. This setting is only yours.",
  notSetUp: "Reminders are not set up yet.",
  modeLabel: "How to remind you",
  modes: {
    off: { label: "Off", hint: "No reminders." },
    each: { label: "Before each event", hint: "One alert per event." },
    digest: { label: "Morning digest", hint: "One summary a day. Nothing on days without events." },
  },
  leadLabel: "Remind me",
  leadTimes: { 10: "10 minutes before", 30: "30 minutes before", 60: "1 hour before", 1440: "1 day before" },
  allDayHourLabel: "All-day events alert at",
  digestHourLabel: "Send it at",
  morningHour: (hour: number) => `${hour} AM`,
  submit: "Save reminders",
  pending: "Saving…",
  savedToast: "Reminders saved",
  saveFailed: "We could not save your reminders. Try again.",
  device: {
    title: "This device",
    checking: "Checking this device…",
    // Log out ends every session of the adult (logOut in lib/auth/actions.ts), so it is not only "here".
    on: "Reminders are on for this device. Logging out on any device pauses them on all your devices until you log in there again.",
    off: "Reminders are off for this device.",
    blocked: "Notifications are blocked. Allow them for this site in your browser settings.",
    install: "On iPhone, add this app to your Home Screen, open it from there, sign in, then turn on reminders.",
    unsupported: "This browser can't show reminders.",
    turnOn: "Turn on for this device",
    turningOn: "Turning on…",
    turnOff: "Turn off on this device",
    turningOff: "Turning off…",
  },
  modeInvalid: "Choose Off, Before each event or Morning digest.",
  leadInvalid: "Choose one of the listed times.",
  morningInvalid: "Choose 6, 7, 8 or 9 AM.",
  timeZoneInvalid: "We could not read this device's time zone.",
  deviceFailed: "We could not change reminders on this device. Try again.",
} as const;

export type DisplayLinkErrorKey = keyof typeof DISPLAY_COPY.errors;

export const CALENDAR_COPY = {
  previousMonth: "Previous month",
  nextMonth: "Next month",
  today: "Today",
  newEventOn: (day: string) => `New event on ${day}`,
  moreEvents: (n: number) => `+${n} more`,
  moreEventsLabel: (n: number, day: string) => `${n} more events on ${day}`,
  /**
   * "Cancelled Practice, Tue, Dec 8 · 5:00 PM, repeats weekly, Private — Only you": it starts with the
   * visible text (WCAG 2.5.3). The private part reuses the PRD §4 label, so it is not new copy (D-28).
   */
  eventLabel: (
    title: string,
    when: string,
    parts: { cancelled?: boolean; repeats?: string; private?: boolean; imported?: string } = {},
  ) =>
    `${parts.cancelled ? "Cancelled " : ""}${title}, ${when}${parts.repeats ? `, ${parts.repeats}` : ""}${
      parts.private ? `, ${VISIBILITY_LABELS.private}` : ""
    }${parts.imported ? `, ${parts.imported}` : ""}`,
  viewSwitcherLabel: "Calendar view",
  scopeSwitcherLabel: "Calendar",
  scopes: { my: "My Calendar", family: "Family Calendar", all: "All visible" },
  memberFilterLabel: "Show events for",
  showEveryone: "Show everyone",
  views: { month: "Month", week: "Week", agenda: "Agenda" },
  previousWeek: "Previous week",
  nextWeek: "Next week",
  previous30Days: "Previous 30 days",
  next30Days: "Next 30 days",
  noEventsDay: "No events",
  noEventsAgenda: "Nothing in the next 30 days.",
  todayBadge: "Today",
} as const;

/** The overlap warning (T22, D-25): two events the viewer can see that share a time and a person. */
export const OVERLAP_COPY = {
  regionLabel: "Overlapping events",
  heading: (n: number) => (n === 1 ? "1 overlap" : `${n} overlaps`),
  and: "and",
  overlap: "overlap",
  /** "For Mia", "For Mia and Sam", "For Mia, Leo and Sam". */
  people: (names: string[]) =>
    `For ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names.join("")}`,
  dismiss: "Dismiss",
  /** Starts with the visible word (WCAG 2.5.3). `when`, as the row shows it, tells the repeats of a clash apart. */
  dismissLabel: (a: string, b: string, when: string) => `Dismiss overlap of ${a} and ${b}, ${when}`,
  // The toggle of a collapsed notice. Each label starts with the visible words (WCAG 2.5.3).
  showAll: "Show all",
  showAllLabel: (n: number) => `Show all ${n} overlaps`,
  showFewer: "Show fewer",
  showFewerLabel: "Show fewer overlaps",
} as const;

// Keys are literals, not an import from the events schema, so this file stays free of cycles.
export const VISIBILITY_LABELS: Record<"private" | "shared" | "family", string> = {
  private: "Private — Only you",
  shared: "Shared — You and your spouse",
  family: "Family — Visible to the family",
};
