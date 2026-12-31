import { requireAdmin, throwDbError } from "@/lib/supabase";
import { EditForm, type Question } from "./edit-form";

export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const supabase = await requireAdmin();
  const { data, error } = await supabase
    .from("wifu_questions")
    .select("*")
    .eq("id", (await params).id)
    .single();
  throwDbError(error);
  return <EditForm question={data as Question} />;
}
