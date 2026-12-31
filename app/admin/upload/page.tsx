import { requireAdmin } from "@/lib/supabase";
import { UploadForm } from "./upload-form";

export default async function Upload() {
  await requireAdmin();
  return <UploadForm />;
}
