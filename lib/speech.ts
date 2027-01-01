export interface SpeechPart {
  text: string;
  lang: "bn-BD" | "zh-CN" | "de-DE" | "en-US";
}

/** Splits a text by language, so that each piece is read by the right voice. */
export function speechParts(text: string, german = false): SpeechPart[] {
  const parts: SpeechPart[] = [];
  // Pinyin after a Chinese word only repeats its sound.
  const clean = /\p{Script=Han}/u.test(text) ? text.replace(/”\s*\([^)]*\)/u, "”") : text;
  // German words are written in “quotes” in the question.
  for (const piece of german ? clean.split(/(“[^”]*”)/) : [clean]) {
    const word = german && piece.startsWith("“");
    // Short sentences: some browsers stop in the middle of a long one.
    for (const sentence of piece.split(/(?<=[।?!。？！\n]|\.\s)/)) {
      const runs = sentence.match(
        /\p{Script=Bengali}[^\p{Script=Latin}\p{Script=Han}]*|\p{Script=Han}[^\p{Script=Latin}\p{Script=Bengali}]*|[^\p{Script=Bengali}\p{Script=Han}]+/gu,
      );
      for (const run of runs ?? []) {
        if (!/[\p{L}\p{N}]/u.test(run)) continue;
        const lang = /\p{Script=Bengali}/u.test(run)
          ? "bn-BD"
          : /\p{Script=Han}/u.test(run)
            ? "zh-CN"
            : word
              ? "de-DE"
              : "en-US";
        parts.push({ text: run.replace(/_{2,}/g, ", ").trim(), lang });
      }
    }
  }
  return parts;
}
