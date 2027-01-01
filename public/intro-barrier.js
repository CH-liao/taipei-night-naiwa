// First import in the bundled game. Keep city construction out of video playback.
// Skip, media failure and timeout all release the same promise in intro.js.
if(globalThis.tnIntro?.active)await globalThis.tnIntro.playbackDone
