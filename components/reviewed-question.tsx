import { ExplainButton } from "@/components/explain-button";
import { SpeakButton } from "@/components/speak-button";
import { hasBangla, optionLetter } from "@/lib/exam";

/** A question with the right answer and, if it was wrong, the user's own answer marked. */
export function ReviewedQuestion(props: {
  id: string;
  number: number;
  stem: string;
  options: string[];
  correct: number | null;
  mine: number | null | undefined;
  source: string;
  alsoIn: string[];
  reviewNote: string;
  explanation: string | null;
  note?: string;
}) {
  const { correct, mine } = props;
  const german = props.source.startsWith("German ");
  const bangla = hasBangla(props.stem);
  return (
    <li>
      <div className="flex items-start gap-3">
        <p className="flex-1 font-medium whitespace-pre-line">
          {props.number}. {props.stem}
        </p>
        <SpeakButton text={props.stem} german={german} label="Read the question aloud" />
      </div>
      <ul className="mt-3 space-y-1">
        {props.options.map((option, o) => {
          const right = o === correct;
          const wrong = o === mine && !right;
          return (
            <li
              key={o}
              className={`flex items-center gap-3 rounded-lg px-4 py-2 ${
                right ? "bg-green-50 text-green-900" : wrong ? "bg-red-50 text-red-900" : ""
              }`}
            >
              <span className="opacity-60">{optionLetter(o, bangla)}</span>
              <span className="flex-1">{option}</span>
              {(right || wrong) && (
                <span className="shrink-0 text-sm">
                  {wrong ? "Your answer" : mine === o ? "Correct" : "Right answer"}
                </span>
              )}
              <SpeakButton text={option} label={`Read option ${optionLetter(o, bangla)} aloud`} />
            </li>
          );
        })}
      </ul>
      <p className="mt-2 px-4 text-xs muted">{props.source}</p>
      {props.alsoIn.length > 0 && (
        <p className="mt-1 px-4 text-xs muted">Also asked in: {props.alsoIn.join("; ")}</p>
      )}
      {props.reviewNote && (
        <p className="mt-1 px-4 text-xs text-red-700">Note: {props.reviewNote}</p>
      )}
      {props.note && <p className="mt-1 px-4 text-xs muted">{props.note}</p>}
      <ExplainButton questionId={props.id} saved={props.explanation} />
    </li>
  );
}
