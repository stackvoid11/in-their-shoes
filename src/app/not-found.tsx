import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-3 text-center">
      <h1 className="text-2xl font-semibold">Story not found</h1>
      <p className="text-stone-600">
        It may have been deleted, or it was started on another browser. Stories are tied to the
        browser they were played on.
      </p>
      <Link href="/" className="inline-block text-sm font-medium underline">
        Back to your stories
      </Link>
    </div>
  );
}
