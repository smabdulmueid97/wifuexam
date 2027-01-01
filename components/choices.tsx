"use client";

/** A row of buttons where one is picked. */
export function Choices<T extends string | number>(props: {
  legend: string;
  name: string;
  options: readonly T[];
  value: T | null;
  onChange: (value: T) => void;
  label?: (value: T) => string;
  disabled?: (value: T) => boolean;
  columns: string;
}) {
  return (
    <fieldset>
      <legend className="mb-3 font-medium">{props.legend}</legend>
      <div className={`grid gap-2 ${props.columns}`}>
        {props.options.map((option) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-neutral-300 px-3 py-2 text-center hover:border-neutral-900 has-checked:border-neutral-900 has-checked:bg-neutral-900 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-disabled:pointer-events-none has-disabled:opacity-30"
          >
            <input
              type="radio"
              name={props.name}
              value={option}
              checked={props.value === option}
              disabled={props.disabled?.(option)}
              onChange={() => props.onChange(option)}
              className="sr-only"
            />
            {props.label?.(option) ?? option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
