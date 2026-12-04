"use client";

import { ErrorNotice } from "@/components/ui";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return <ErrorNotice message="Something went wrong while loading this page." onRetry={retry} />;
}
