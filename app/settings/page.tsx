import { cookies } from "next/headers";
import type { Unseen } from "@/lib/exam";
import { parseSettings, SETTINGS_COOKIE } from "@/lib/settings";
import { requireUser, throwDbError } from "@/lib/supabase";
import { ResetButton } from "./reset-button";
import { SettingsForm } from "./settings-form";
import { ThemeChoice } from "./theme-choice";

export default async function Settings() {
  const supabase = await requireUser("/settings");
  const { data, error } = await supabase.rpc("wifu_parts");
  throwDbError(error);
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="mt-1 muted">Saved on this device as you change them.</p>
      </div>
      <SettingsForm
        unseen={(data ?? {}) as Unseen}
        initial={parseSettings((await cookies()).get(SETTINGS_COOKIE)?.value)}
      />
      <ThemeChoice />
      <ResetButton />
      <form method="post" action="/auth/signout" className="border-t border-neutral-200 pt-8">
        <button className="btn-light">Sign out</button>
      </form>
    </div>
  );
}
