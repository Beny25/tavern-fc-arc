/** Lightweight optional commentary: browser TTS + synthesized crowd, no audio files. */
let ctx: AudioContext | undefined
export function speakCommentary(text: string, goal: boolean) {
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text)
      u.lang = 'en-GB'; u.rate = goal ? 1.08 : 1.02; u.pitch = goal ? 1.15 : 0.95; u.volume = 0.9
      const voice = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('en'))
      if (voice) u.voice = voice
      window.speechSynthesis.speak(u)
    }
    if (goal) crowdShout()
  } catch { /* audio is optional */ }
}
export function stopCommentary() {
  try { window.speechSynthesis?.cancel() } catch { /* noop */ }
}
function crowdShout() {
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
    const t = ctx.currentTime
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
    const src = ctx.createBufferSource(); src.buffer = buffer
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 0.7
    const gain = ctx.createGain(); gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.08)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.95)
    src.connect(filter).connect(gain).connect(ctx.destination); src.start(t); src.stop(t + 1)
  } catch { /* audio is optional */ }
}
