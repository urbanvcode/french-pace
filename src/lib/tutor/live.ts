/**
 * Whether the new tutor is the one learners get: `/tutor` and the docked mini form, in place of
 * `TutorChatView` and `SmartTutor`. Off until the reply cards (T.3c) are merged, as replies without
 * them shouldn't go live. The switch is this one line; T.3f removes it with the old tutor.
 */
export const newTutorLive = () => process.env.FRENCHPREP_TUTOR_V2 === "1";
