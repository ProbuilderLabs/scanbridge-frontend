import Link from "next/link";

export function ComingSoon({
  title,
  milestone,
  items,
}: {
  title: string;
  milestone: number;
  items: string[];
}) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <Link href="/" className="text-sm text-teal-700 hover:underline">
        ScanBridge
      </Link>
      <h1 className="mt-4 text-3xl font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-slate-600">Arrives in milestone {milestone}. It will let you:</p>
      <ul className="mt-6 list-disc space-y-2 pl-6 text-slate-700">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </main>
  );
}
