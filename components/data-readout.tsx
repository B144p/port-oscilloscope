import { cn } from "@/lib/utils";

export interface ReadoutField {
  label: string;
  value: React.ReactNode;
  /** On phones the value takes the full width, under its label. */
  wide?: boolean;
}

/**
 * §7 — "labeled field list + description", shared by projects, education,
 * and experience. The fixed-width label column is what makes it read as an
 * instrument readout instead of a card.
 */
export function DataReadout({
  title,
  fields,
  children,
  className,
}: {
  title?: string;
  fields: ReadoutField[];
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {title ? (
        <h2 className="text-2xl font-medium text-green-bright">{title}</h2>
      ) : null}
      <dl className="grid grid-cols-[12ch_minmax(0,1fr)] gap-x-4 gap-y-2">
        {fields.map((field) => (
          <div key={field.label} className="contents">
            <dt
              className={cn(
                "text-[11px] uppercase tracking-[0.05em] leading-6 text-text-muted",
                field.wide && "max-md:col-span-2",
              )}
            >
              {field.label}
            </dt>
            <dd
              className={cn(
                "min-w-0 text-[13px] leading-6 text-green-mid",
                field.wide && "max-md:col-span-2",
              )}
            >
              {field.value}
            </dd>
          </div>
        ))}
      </dl>
      {children ? (
        <div className="max-w-[70ch] text-[13px] leading-[1.6] text-green-mid">
          {children}
        </div>
      ) : null}
    </div>
  );
}
