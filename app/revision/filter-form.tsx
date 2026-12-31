"use client";

import { useRouter } from "next/navigation";
import { PaperSelects } from "@/components/paper-selects";
import type { Paper, PaperChoice } from "@/lib/exam";

export function FilterForm(props: { papers: Paper[]; value: PaperChoice; result: string }) {
  const router = useRouter();
  return (
    <PaperSelects
      papers={props.papers}
      value={props.value}
      onChange={(value) =>
        router.push(`/revision?${new URLSearchParams({ show: props.result, ...value })}`)
      }
    />
  );
}
