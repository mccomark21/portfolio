/**
 * The look of one pill. Each variant keeps the exact class string that the
 * pages used before this component existed.
 */
export type PillVariant = "bordered" | "filled" | "filled-bordered";

const PILL_CLASS: Record<PillVariant, string> = {
  /** Muted text and a border. No fill. */
  bordered:
    "text-xs text-[var(--color-text-dark)]/65 border border-[var(--color-card-border)] px-2 py-0.5 rounded-full",
  /** Teal fill and nav-colored text. No border. */
  filled: "text-xs bg-[var(--color-bg-teal)] text-[var(--color-nav)] px-2 py-0.5 rounded-full",
  /** Teal fill, nav-colored text and a border. */
  "filled-bordered":
    "text-xs bg-[var(--color-bg-teal)] text-[var(--color-nav)] px-2 py-0.5 rounded-full border border-[var(--color-card-border)]",
};

interface Props {
  items: readonly string[];
  variant: PillVariant;
  /** Gap and margin classes for the wrapper, for example "gap-2 mt-3". */
  className: string;
}

/** A wrapping row of pills, one for each item. The caller decides when to render it. */
export default function PillList({ items, variant, className }: Props) {
  return (
    <div className={`flex flex-wrap ${className}`}>
      {items.map((item) => (
        <span key={item} className={PILL_CLASS[variant]}>
          {item}
        </span>
      ))}
    </div>
  );
}
