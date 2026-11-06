/**
 * The new tutor is the one learners get: `/tutor` and the docked mini form, in place of
 * `TutorChatView` and `SmartTutor`. `FRENCHPREP_TUTOR_V2=0` brings the old ones back, until T.3f
 * removes them and this with them.
 */
export const newTutorLive = () => process.env.FRENCHPREP_TUTOR_V2 !== "0";
