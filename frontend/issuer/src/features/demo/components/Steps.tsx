export type StepItem = { title: string; sub: string; done: boolean };

export function Steps({ steps }: { steps: StepItem[] }) {
  const now = steps.findIndex((step) => !step.done);
  return (
    <ol className="pf-steps">
      {steps.map((step, index) => (
        <li
          key={step.title}
          className={step.done ? "done" : index === now ? "now" : ""}
        >
          <i>{step.done ? "✓" : index + 1}</i>
          <div>
            <b>{step.title}</b>
            <span>{step.sub}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}
