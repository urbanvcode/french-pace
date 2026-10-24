# Listening ambience loops

Put your finished files in `public/audio/ambience` inside your own checkout.

The 1.7.1 release packages these supplied loops as 128 kbps stereo MP3 files, reducing the asset download from roughly 311 MB to 26 MB. Source WAV masters stay local and are ignored by Git. The filename stems below apply to either format; playback preserves the calibrated gain for MP3 and OGG as well as WAV. Local WAV files take precedence when both formats are available. These are supplied environmental sound effects, separate from private learner recordings in `data/`.

Preferred delivery: **WAV, 48 kHz, 16-bit, stereo**, 30–60 seconds. MP3 and OGG also work. Use the exact lowercase filename below. If ElevenLabs produces a shorter clip, choose its loop option where available; a shorter clean seamless loop is better than a longer recording with an obvious join. These are environmental sound effects, not speech-generation prompts.

Every prompt below includes a common production brief. Generate a subtle, believable background bed. No intelligible speech, music, dramatic effects, abrupt foreground events, crackles, synthetic tones or artificial volume pumping. Keep the beginning and end compatible for seamless looping, without baked-in fades. Listen through at least three repeats before saving. Avoid clipping and excessive compression; the app provides a separate background-volume control and keeps its volume steady through speech and pauses.

Only supplied files play. There is no synthesized fallback. Recorded background is on by default when the selected scene has a supplied file. The activity generator chooses the scene from the actual listening location and favours relevant settings not used recently. You can mute it or change its level and scene in listening settings. A new generation starts with its own recommended scene; resuming keeps your saved choices. Open settings again to detect newly added files. For a deployed build, add the assets before building/deploying. Voice telephone/voicemail effects are separate from these environmental loops.

## 1. Neutral room — `studio.wav` (optional)

**Use:** quiet conversation, interview or unspecified indoor setting. Leaving this scene silent is also a good choice.

**ElevenLabs prompt:** A subtle stereo room-tone ambience in a quiet furnished room, soft natural indoor air and an almost imperceptible distant building hum. Calm, dry and intimate, with no audible people or identifiable machines. Background sound only for a French conversation. Seamless loop, steady gentle level, no speech, music, sudden events, artificial oscillation, fade-in or fade-out.

## 2. Café — `cafe.wav`

**Use:** friends arranging plans, ordering a drink, informal meeting.

**ElevenLabs prompt:** A small relaxed French café heard from a seated customer's table, soft distant indistinct human murmur, occasional very quiet crockery movement far away, gentle indoor room tone. No foreground coffee grinder or loud cup clinks. Spacious but unobtrusive behind a two-person conversation. Seamless loop, consistent quiet level, no understandable words, music, abrupt events, pumping, fade-in or fade-out.

## 3. Office — `office.wav`

**Use:** colleagues discussing a project, arranging an appointment, workplace decisions.

**ElevenLabs prompt:** A calm modern office room with gentle ventilation, very faint distant keyboard activity and subtle distant paper movement. A small workplace, not a busy call centre. Close conversation will be added separately. Seamless stereo ambience loop, steady low level, no speech, ringing phones, notifications, music, sudden noises, pumping, fade-in or fade-out.

## 4. Home — `home.wav`

**Use:** family plans, housemates, everyday domestic conversations.

**ElevenLabs prompt:** Quiet comfortable living room ambience in a French home during the daytime, soft indoor air, faint distant outdoor life through a closed window, warm natural room tone. No television, appliances clicking or foreground household actions. Seamless stereo loop behind dialogue, steady quiet level, no speech, music, sudden events, artificial modulation, fade-in or fade-out.

## 5. City street — `street.wav`

**Use:** directions, meeting outside, discussing transport or local places.

**ElevenLabs prompt:** A peaceful urban side street in France, heard from the pavement, gentle distant road traffic and soft diffuse city atmosphere. Traffic stays far away, with no close pass-bys, horns or sirens. Leave plenty of sonic space for nearby speakers. Seamless stereo loop, consistent subdued level, no intelligible speech, music, sharp events, pumping, fade-in or fade-out.

## 6. Railway station — `station.wav`

**Use:** tickets, travel arrangements, meeting at a station.

**ElevenLabs prompt:** Inside a medium-sized railway station concourse, a gentle diffuse crowd murmur with no discernible words, distant ventilation and a low faraway train rumble. Soft spacious station acoustics, not a loud platform. No announcements, whistles, chimes, brakes or close trains. Seamless quiet stereo loop behind dialogue, stable level, no music, abrupt events, pumping, fade-in or fade-out.

## 7. Park / countryside — `nature.wav`

**Use:** walk, picnic, outdoor plans, a calm conversation in a park.

**ElevenLabs prompt:** A quiet leafy park on a mild day, gentle breeze softly rustling trees and occasional faint distant birds. Peaceful natural outdoor ambience without close bird calls, insects buzzing near the microphone or strong wind. Seamless stereo background loop, steady delicate level, no people, speech, music, sudden events, pulsing, fade-in or fade-out.

## 8. Restaurant — `restaurant.wav`

**Use:** booking a table, discussing a menu, dining together.

**ElevenLabs prompt:** A relaxed small restaurant dining room, diffuse distant dining murmur with no understandable words, a few very soft faraway cutlery and plate movements, warm intimate indoor acoustics. No kitchen machinery, loud clatter or background music. Seamless stereo ambience behind foreground dialogue, stable low volume, no abrupt foreground sounds, pumping, fade-in or fade-out.

## 9. Museum — `museum.wav`

**Use:** planning or discussing exhibits, asking staff for information.

**ElevenLabs prompt:** A quiet museum gallery with soft spacious room tone, barely audible distant slow footsteps and a gentle ventilation bed. Restrained natural gallery reverberation, never a dramatic echo. No tour guides, voices, beeps or squeaky footsteps. Seamless stereo background loop at a consistent very low level, no speech, music, sudden events, pumping, fade-in or fade-out.

## 10. Shop — `shop.wav`

**Use:** buying an item, asking about availability, comparing products.

**ElevenLabs prompt:** A calm small neighbourhood shop interior, soft ventilation, faint diffuse customer movement in the distance and gentle room tone. Not a supermarket checkout. No register beeps, door bells, shopping music or clear voices. Seamless stereo ambience underneath a shopkeeper and customer conversation, steady quiet level, no abrupt events, artificial modulation, fade-in or fade-out.

## 11. School — `school.wav`

**Use:** classmates making plans, speaking to a teacher, school arrangements.

**ElevenLabs prompt:** A calm school corridor between lessons, subtle spacious indoor room tone and a very distant soft student murmur without understandable words. No shouting, running, school bells, scraping chairs or classroom instruction. Seamless subdued stereo background loop for nearby dialogue, stable level, no music, abrupt events, pumping, fade-in or fade-out.

## 12. Airport — `airport.wav`

**Use:** check-in, travel information, discussing an itinerary.

**ElevenLabs prompt:** A quiet area of an airport terminal, gentle continuous ventilation, low diffuse distant passenger activity and faint distant luggage movement. Broad spacious acoustics, suitable behind a nearby conversation. No public announcements, electronic chimes, security alarms, jets or loud suitcase wheels. Seamless stereo background loop, steady low volume, no intelligible speech, music, sudden events, pumping, fade-in or fade-out.

## 13. Rain — `rain.wav`

**Use:** sheltered conversation during rain, weather changing plans.

**ElevenLabs prompt:** Gentle steady rain heard from a sheltered spot beside an open doorway, soft fine raindrops on leaves and pavement in the distance. Natural and smooth, with no close drips, metallic roof impacts, thunder, gusts or dramatic swells. Seamless stereo ambience behind dialogue, consistent low level, no speech, music, sharp events, pumping, fade-in or fade-out.

## 14. Seaside — `beach.wav`

**Use:** beach plans, holiday conversation, meeting by the sea.

**ElevenLabs prompt:** A calm sandy seaside heard from well above the waterline, soft distant small waves washing onto sand and a light coastal breeze. A gentle continuous natural texture, no loud crashing surf, close gull cries, wind buffeting or beach crowds. Seamless stereo background loop for clear nearby dialogue, steady subdued level, no speech, music, sudden events, artificial pumping, fade-in or fade-out.

## Start with these five

`cafe.wav`, `home.wav`, `office.wav`, `street.wav`, and `nature.wav` cover many everyday activities. Add the others as needed; all fourteen are supported independently.


## Installed recordings — 2026-10-22

All 27 supplied WAV files are supported without renaming. Quiet/busy versions are separate choices; the generator uses them for the actual activity level of the location, never to signal a speaker’s emotion.

| Supplied file | Scene key | Listening location |
| --- | --- | --- |
| studio.wav | studio | Quiet room |
| cafe.wav | cafe | Quiet café |
| busycafe.wav | busycafe | Busy café |
| restaurant.wav | restaurant | Quiet restaurant |
| busyrestaurant.wav | busyrestaurant | Busy restaurant |
| office.wav | office | Office |
| home.wav | home | Home |
| street.wav | street | Quiet street |
| busystreet.wav | busystreet | Busy street |
| station.wav | station | Station concourse |
| busystation.wav | busystation | Busy station concourse |
| park.wav | nature | Park / outdoors |
| museum.wav | museum | Museum |
| shop.wav | shop | Small shop |
| school.wav | school | School |
| airport.wav | airport | Airport terminal |
| rain.wav | rain | Sheltered from gentle rain |
| heavyrain.wav | heavyrain | Sheltered from heavier rain |
| beach.wav | beach | Beach |
| seaside.wav | seaside | Seaside with fuller surf |
| insidebus.wav | bus | Inside a moving bus |
| insidetrain.wav | train | Inside a moving train / metro |
| outdoormarket.wav | market | Outdoor market |
| supermarket.wav | supermarket | Supermarket |
| reception_waitingroom.wav | reception | Reception / waiting room |
| insidecar.wav | car | Inside a moving car |
| cinemahall.wav | cinema | Cinema foyer, not the auditorium during a film |

Talking about a train from home uses home ambience. Buying a ticket in the station uses station ambience. Speaking aboard a train uses train ambience. For a phone call, ambience belongs to the local listening location; only remote voices receive the telephone effect. Voicemail and public announcements use their own voice effects. The same activity can have one to four speakers, with each person’s role and emotional progression planned before speech is prepared.
