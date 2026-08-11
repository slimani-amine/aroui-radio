const RTL_CHAR = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/

const isRtlWord = (w: string) => RTL_CHAR.test(w)
const isNeutral = (w: string) => w.trim() === ''

/**
 * Lay Arabic out in visual order for Satori (`next/og`).
 *
 * Satori shapes Arabic glyphs correctly — letters join — but it does not run the
 * bidi algorithm, so it places words left-to-right in source order and
 * "الجازية الهلالية" comes out backwards. Verified by rendering: setting
 * `direction: rtl` on the container changes nothing.
 *
 * So we reverse word order ourselves, then un-reverse each embedded run of
 * Latin/numeric words so "Radio Tunis 1938" stays readable inside an Arabic
 * line. This is a word-level approximation of UAX #9, which is enough for the
 * short titles that go on a share card — it is NOT a general bidi implementation
 * and should not be used for body text.
 */
export function toVisualRtl(text: string): string {
  const words = text.split(' ')
  if (words.length < 2) return text

  const visual = words.reverse()

  for (let i = 0; i < visual.length; ) {
    if (isRtlWord(visual[i]) || isNeutral(visual[i])) {
      i++
      continue
    }
    let j = i
    while (j < visual.length && !isRtlWord(visual[j]) && !isNeutral(visual[j])) j++
    // A run of one is its own reverse; only multi-word Latin runs need flipping.
    if (j - i > 1) visual.splice(i, j - i, ...visual.slice(i, j).reverse())
    i = j
  }

  return visual.join(' ')
}
