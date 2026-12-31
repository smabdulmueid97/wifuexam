import type { Exam } from "@/lib/exam";
import { requireUser, throwDbError } from "@/lib/supabase";
import { Result } from "./result";
import { TakeExam } from "./take-exam";

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await requireUser(`/exam/${id}`);
  const { data, error } = await supabase.rpc("wifu_get_exam", { p_id: id });
  throwDbError(error);
  const exam = data as Exam;
  return exam.submitted_at ? <Result exam={exam} /> : <TakeExam key={exam.id} exam={exam} />;
}
