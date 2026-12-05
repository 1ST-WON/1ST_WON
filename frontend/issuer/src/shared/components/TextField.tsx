import { useId, useState, type ComponentProps } from "react";

type TextFieldProps = ComponentProps<"input"> & {
  label: string;
  error?: string;
};

export function TextField({
  label,
  error,
  type,
  ...inputProps
}: TextFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-[0.92rem] font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          {...inputProps}
          id={id}
          type={isPassword && visible ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`h-[52px] w-full rounded-[10px] border border-[#ccc] bg-white px-4 text-[0.95rem] text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 aria-invalid:border-danger aria-invalid:bg-danger-soft ${isPassword ? "pr-[72px]" : ""}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((shown) => !shown)}
            className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer p-2 text-[0.8rem] font-bold text-ink"
          >
            {visible ? "숨기기" : "보기"}
          </button>
        )}
      </div>
      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-1 text-[0.82rem] text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}
