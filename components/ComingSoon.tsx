import Link from "next/link";

export function ComingSoon({
  title,
  milestone,
  items,
  standalone = true,
}: {
  title: string;
  milestone: number;
  items: string[];
  /** False inside a portal, which already shows the logo. */
  standalone?: boolean;
}) {
  const Root = standalone ? "main" : "section";
  return (
    <Root className={standalone ? "mx-auto max-w-2xl px-6 py-16" : "max-w-2xl"}>
      {standalone && (
        <Link href="/" className="text-sm text-teal-700 hover:underline">
          ScanBridge
        </Link>
      )}
      <h1 className="mt-4 text-3xl font-bold">{title}</h1>
      <p className="mt-2 opacity-80">Arrives in milestone {milestone}. It will let you:</p>
      <ul className="mt-6 list-disc space-y-2 pl-6">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </Root>
  );
}
